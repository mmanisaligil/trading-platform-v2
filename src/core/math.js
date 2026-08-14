// ══════════════════════════════════════════════════════════════════
// CORE · MATH
// Pure indicator math. No market opinions, no config, no state.
// Everything here is a deterministic function of numeric arrays.
//
// Extracted verbatim from engine.js v8.1 (v0.8/v8.2.0).
// Behaviour is byte-identical — verified by test/golden/baseline.json.
// ══════════════════════════════════════════════════════════════════

export function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }

// ── EMA ────────────────────────────────────────────────────────────
export function emaArr(data, p) {
  const k = 2/(p+1), a = new Array(data.length);
  a[0] = data[0];
  for (let i=1; i<data.length; i++) a[i] = data[i]*k + a[i-1]*(1-k);
  return a;
}
export function ema(data, p) { return emaArr(data, p).slice(-1)[0]; }

// ── RSI ────────────────────────────────────────────────────────────
export function rsiArr(closes, p=14) {
  const n=closes.length, r=new Array(n).fill(50);
  if (n<=p) return r;
  let sg=0, sl=0;
  for (let i=1; i<=p; i++) {
    const d=closes[i]-closes[i-1];
    d>0 ? sg+=d : sl-=d;
  }
  let ag=sg/p, al=sl/p;
  r[p] = al===0 ? 100 : 100-100/(1+ag/al);
  for (let i=p+1; i<n; i++) {
    const d=closes[i]-closes[i-1];
    const g=d>0?d:0, l=d<0?-d:0;
    ag=(ag*(p-1)+g)/p; al=(al*(p-1)+l)/p;
    r[i] = al===0 ? 100 : 100-100/(1+ag/al);
  }
  return r;
}
export function rsi(closes, p=14) { return rsiArr(closes, p).slice(-1)[0]; }

// ── MACD ───────────────────────────────────────────────────────────
export function macdFull(closes) {
  const e12=emaArr(closes,12), e26=emaArr(closes,26);
  const ml=e12.map((v,i)=>v-e26[i]);
  const sig=emaArr(ml,9);
  return { macdArr:ml, sigArr:sig, histArr:ml.map((v,i)=>v-sig[i]) };
}
export function macd(closes) {
  const f=macdFull(closes);
  const n=f.macdArr.length;
  return {
    macd:f.macdArr[n-1], signal:f.sigArr[n-1], hist:f.histArr[n-1],
    histArr:f.histArr
  };
}

// ── MACD HISTOGRAM SLOPE (3-bar) ───────────────────────────────────
export function macdHistSlope(histArr) {
  const n = histArr.length;
  if (n < 3) return { slope: 0, dir: 'flat', turningUp: false, turningDown: false };
  const h0=histArr[n-1], h1=histArr[n-2], h2=histArr[n-3];
  const slope = ((h0-h1) + (h1-h2)) / 2;
  const dir = slope > 0 ? 'up' : slope < 0 ? 'down' : 'flat';
  const turningUp   = h2 < h1 ? false : h1 < h0 && h2 >= h1;
  const turningDown = h2 > h1 ? false : h1 > h0 && h2 <= h1;
  return { slope, dir, turningUp, turningDown };
}

// ── StochRSI ───────────────────────────────────────────────────────
// [v5.1 BUG FIX] preBullCross/preBearCross: `!kp<dp` is always false
// (JS negates kp to boolean, then compares to dp — nonsense).
// Corrected to kp >= dp (not yet crossed) for preBull, kp <= dp for preBear.
export function stochRSI(closes, p=14) {
  const ra=rsiArr(closes,p), n=ra.length;
  const ka=new Array(n).fill(50), da=new Array(n).fill(50);
  for (let i=p; i<n; i++) {
    const sl=ra.slice(i-p+1,i+1);
    const mn=Math.min(...sl), mx=Math.max(...sl);
    ka[i] = mx===mn ? 50 : (ra[i]-mn)/(mx-mn)*100;
  }
  for (let i=2; i<n; i++) da[i]=(ka[i]+ka[i-1]+ka[i-2])/3;
  const k=ka[n-1], d=da[n-1], kp=ka[n-2], dp=da[n-2];
  return {
    k, d,
    bullCross: kp<dp && k>d && k<25,
    bearCross: kp>dp && k<d && k>75,
    preBullCross: kp>=dp && Math.abs(k-d)<3 && k<25,
    preBearCross: kp<=dp && Math.abs(k-d)<3 && k>75
  };
}

// ── BOLLINGER BANDS ────────────────────────────────────────────────
export function bb(closes, p=20) {
  const s=closes.slice(-p);
  const m=s.reduce((a,b)=>a+b,0)/p;
  const std=Math.sqrt(s.map(v=>(v-m)**2).reduce((a,b)=>a+b,0)/p);
  return { upper:m+2*std, lower:m-2*std, mid:m, std };
}

// ── ATR ────────────────────────────────────────────────────────────
// [v8.1 A2-FIX] Wilder-smoothed — matches computeRegime() and the industry
// standard. The prior SMA-based ATR was noisier and inconsistent with the
// regime detector. Wilder: ATR_t = (ATR_{t-1} × (p-1) + TR_t) / p
// Seed: SMA of the first p true-range values.
export function atr(h, l, c, p=14) {
  const n = h.length;
  if (n < p + 1) {
    // Fallback: simple average of available TR values
    const tr = [];
    for (let i = 1; i < n; i++)
      tr.push(Math.max(h[i] - l[i], Math.abs(h[i] - c[i-1]), Math.abs(l[i] - c[i-1])));
    return tr.length > 0 ? tr.reduce((a, b) => a + b, 0) / tr.length : 0;
  }

  const tr = [];
  for (let i = 1; i < n; i++)
    tr.push(Math.max(h[i] - l[i], Math.abs(h[i] - c[i-1]), Math.abs(l[i] - c[i-1])));

  let atrVal = tr.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < tr.length; i++) {
    atrVal = (atrVal * (p - 1) + tr[i]) / p;
  }
  return atrVal;
}

// ── KELTNER CHANNEL ────────────────────────────────────────────────
export function calcKC(closes, highs, lows, p=20, mult=1.5) {
  const mid = ema(closes, p);
  const atrV = atr(highs, lows, closes, 10);
  return { upper: mid + mult*atrV, lower: mid - mult*atrV, mid };
}

// ── ADX ────────────────────────────────────────────────────────────
// [v8.1 A3-FIX] Proper Wilder-smoothed ADX — matches TradingView.
// The prior single-pass SMA produced significantly different (more volatile)
// values, so the thresholds calibrated against it were not portable.
//   1. +DM, -DM, TR per bar
//   2. Seed smoothed +DM14/-DM14/TR14 with the SMA of the first p bars
//   3. Wilder smooth: val = val - (val/p) + current
//   4. ±DI = (±DM14 / TR14) × 100
//   5. DX = |+DI − -DI| / (+DI + -DI) × 100
//   6. ADX = Wilder-smoothed DX over p bars
// Requires highs.length >= 2p+1; returns 25 (neutral) otherwise.
export function calcADX(highs, lows, closes, p=14) {
  const n = highs.length;
  if (n < 2 * p + 1) return 25;

  const plusDM = [], minusDM = [], trArr = [];
  for (let i = 1; i < n; i++) {
    const upMove   = highs[i] - highs[i-1];
    const downMove = lows[i-1] - lows[i];
    plusDM.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDM.push(downMove > upMove && downMove > 0 ? downMove : 0);
    trArr.push(Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i-1]),
      Math.abs(lows[i] - closes[i-1])
    ));
  }

  let smoothPlusDM  = plusDM.slice(0, p).reduce((a, b) => a + b, 0);
  let smoothMinusDM = minusDM.slice(0, p).reduce((a, b) => a + b, 0);
  let smoothTR      = trArr.slice(0, p).reduce((a, b) => a + b, 0);

  const dxArr = [];
  for (let i = p; i < trArr.length; i++) {
    smoothPlusDM  = smoothPlusDM  - (smoothPlusDM  / p) + plusDM[i];
    smoothMinusDM = smoothMinusDM - (smoothMinusDM / p) + minusDM[i];
    smoothTR      = smoothTR      - (smoothTR      / p) + trArr[i];

    if (smoothTR === 0) { dxArr.push(0); continue; }

    const plusDI  = (smoothPlusDM  / smoothTR) * 100;
    const minusDI = (smoothMinusDM / smoothTR) * 100;
    const diSum   = plusDI + minusDI;

    dxArr.push(diSum === 0 ? 0 : (Math.abs(plusDI - minusDI) / diSum) * 100);
  }

  if (dxArr.length < p) return 25;

  let adxVal = dxArr.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < dxArr.length; i++) {
    adxVal = (adxVal * (p - 1) + dxArr[i]) / p;
  }
  return adxVal;
}

// ── MOMENTUM (Rate of Change) ──────────────────────────────────────
export function calcMomentum(closes, p=10) {
  const n = closes.length;
  if (n < p+2) return { roc:0, rocDir:'flat' };
  const roc = ((closes[n-1] - closes[n-1-p]) / closes[n-1-p]) * 100;
  const rocPrev = ((closes[n-2] - closes[n-2-p]) / closes[n-2-p]) * 100;
  const rocDir = roc > rocPrev ? 'up' : roc < rocPrev ? 'down' : 'flat';
  return { roc, rocDir };
}

// ── EMA VELOCITY (slope) ───────────────────────────────────────────
export function calcEMAVelocity(closes, lookback=3) {
  const n = closes.length;
  if (n < 50 + lookback) return { e9slope:0, e21slope:0, accelerating:false };
  const e9now  = ema(closes, 9);
  const e9prev = ema(closes.slice(0,-lookback), 9);
  const e21now = ema(closes, 21);
  const e21prev= ema(closes.slice(0,-lookback), 21);
  const e9slope  = (e9now  - e9prev)  / lookback;
  const e21slope = (e21now - e21prev) / lookback;
  const e9slope2  = (e9prev  - ema(closes.slice(0,-lookback*2), 9))  / lookback;
  const accelerating = Math.abs(e9slope) > Math.abs(e9slope2);
  return { e9slope, e21slope, accelerating };
}

// ── VWAP + σ bands ─────────────────────────────────────────────────
// anchor: bar count for a rolling window (null = all available bars)
export function calcVWAP(closes, highs, lows, volumes, anchor = null) {
  const n = closes.length;
  const start = anchor ? Math.max(0, n - anchor) : 0;
  let cumTPV = 0, cumV = 0;
  const tpArr = [];

  for (let i = start; i < n; i++) {
    const tp = (highs[i] + lows[i] + closes[i]) / 3;
    cumTPV += tp * volumes[i];
    cumV   += volumes[i];
    tpArr.push(tp);
  }

  if (cumV === 0) {
    const p = closes[n - 1];
    return { value: p, upper1: p, lower1: p, upper2: p, lower2: p };
  }

  const vwap = cumTPV / cumV;
  const variance = tpArr.reduce((sum, tp) => sum + (tp - vwap) ** 2, 0) / tpArr.length;
  const std = Math.sqrt(variance);

  return {
    value:  vwap,
    upper1: vwap + std,
    lower1: vwap - std,
    upper2: vwap + 2 * std,
    lower2: vwap - 2 * std,
  };
}

// ── FIBONACCI RETRACEMENT ──────────────────────────────────────────
// NOTE: zero consumers as of the extraction. S1 (trend continuation) is
// its intended home — pullback depth + the 1.618 TP2 extension.
export function calcFibLevels(swingH, swingL) {
  const range = swingH - swingL;
  return {
    lvl236: swingH - range * 0.236,
    lvl382: swingH - range * 0.382,
    lvl500: swingH - range * 0.500,
    lvl618: swingH - range * 0.618,
    lvl786: swingH - range * 0.786,
    range,
  };
}
