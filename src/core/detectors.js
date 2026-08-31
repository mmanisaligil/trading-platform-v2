// ══════════════════════════════════════════════════════════════════
// CORE · DETECTORS
// Market-structure detection. Reads OHLCV, emits structural claims.
// No config, no scoring, no state.
//
// Extracted verbatim from engine.js v8.1. Behaviour byte-identical —
// verified by test/golden/baseline.json.
//
// ⚠️ PORTABILITY DEBT (deliberately preserved by this extraction):
// several detectors carry hard-coded PERCENTAGE thresholds that do not
// survive a change of asset class — 0.3% is ~0.4 ATR on BTC 1h but
// ~1.0+ ATR on a mega-cap equity 1h. Marked [ATR-NORM] below.
// findSR was already converted in v8.1 (A6-FIX) — copy that pattern.
// ══════════════════════════════════════════════════════════════════

import { bb, calcKC, ema, macdFull, rsiArr, clamp } from './math.js';

// ── BB + KC SQUEEZE (TTM-style) ────────────────────────────────────
// ⚠️ PERF: recomputes bb()+calcKC() over growing slices, up to 50 iterations,
// and each calcKC recomputes ATR from scratch. This — not cross-event
// detection — is the dominant cost in batch runs.
export function detectBBKCSqueeze(closes, highs, lows) {
  const p=20;
  if (closes.length < p+10) return { squeeze:false, bars:0, momentumDir:'flat', fired:false };

  const bbCur  = bb(closes, p);
  const kcCur  = calcKC(closes, highs, lows, p);
  const curSq  = bbCur.upper < kcCur.upper && bbCur.lower > kcCur.lower;

  const bbPrev = bb(closes.slice(0,-1), p);
  const kcPrev = calcKC(closes.slice(0,-1), highs.slice(0,-1), lows.slice(0,-1), p);
  const prevSq = bbPrev.upper < kcPrev.upper && bbPrev.lower > kcPrev.lower;
  const fired  = prevSq && !curSq;

  let bars = 0;
  if (curSq) {
    for (let i=closes.length-1; i>=p; i--) {
      const bbI = bb(closes.slice(0,i+1), p);
      const kcI = calcKC(closes.slice(0,i+1), highs.slice(0,i+1), lows.slice(0,i+1), p);
      if (bbI.upper < kcI.upper && bbI.lower > kcI.lower) bars++;
      else break;
      if (bars >= 50) break;
    }
  }

  const n = closes.length;
  const vals = closes.slice(-5).map((c,i) => {
    const bI = bb(closes.slice(0, n-4+i+1), p);
    return c - (bI.upper + bI.lower) / 2;
  });
  const slope = (vals[4]-vals[0]) / 4;
  const momentumDir = slope > 0.0001 ? 'up' : slope < -0.0001 ? 'down' : 'flat';

  return { squeeze: curSq, bars, momentumDir, fired };
}

// ── CVD PROXY (proportional volume delta) ──────────────────────────
// [v8.0] Replaces binary close>=open → ±volume with proportional estimation.
// buyPct = (close − low) / range; delta = volume × (2·buyPct − 1), range −1…+1.
//
// ⚠️ KNOWN DEFECT (audit M-01, preserved by this extraction):
// cvdCur and cvdPrev are offset by ONE bar, but priceHigh/Low windows are
// offset by FIVE. Divergence therefore tests a 1-bar CVD delta against a
// 5-bar price delta. Fix AFTER the golden verify passes, as its own commit.
export function calcCVD(opens, highs, lows, closes, volumes, lb=20) {
  const n = closes.length;
  if (n < lb+5) return { cvd:0, cvdDir:'flat', cvdDivBull:false, cvdDivBear:false };

  let cvdCur = 0;
  for (let i = n - lb; i < n; i++) {
    const range = highs[i] - lows[i] || 0.001;
    const buyPct = (closes[i] - lows[i]) / range;
    cvdCur += volumes[i] * (2 * buyPct - 1);
  }

  let cvdPrev = 0;
  for (let i = n - lb - 1; i < n - 1; i++) {
    const range = highs[i] - lows[i] || 0.001;
    const buyPct = (closes[i] - lows[i]) / range;
    cvdPrev += volumes[i] * (2 * buyPct - 1);
  }

  const cvdDir = cvdCur > cvdPrev ? 'up' : cvdCur < cvdPrev ? 'down' : 'flat';

  const priceHighCur  = Math.max(...closes.slice(-lb));
  const priceHighPrev = Math.max(...closes.slice(-lb-5, -5));
  const priceLowCur   = Math.min(...closes.slice(-lb));
  const priceLowPrev  = Math.min(...closes.slice(-lb-5, -5));

  const cvdDivBear = priceHighCur > priceHighPrev && cvdCur < cvdPrev;
  const cvdDivBull = priceLowCur < priceLowPrev && cvdCur > cvdPrev;

  return { cvd:cvdCur, cvdDir, cvdDivBull, cvdDivBear };
}

// ── MACD DIVERGENCE ────────────────────────────────────────────────
// Same pivot comparison as detectRSIDiv, against the MACD histogram.
export function detectMACDDiv(highs, lows, closes, lb = 40) {
  const n = closes.length;
  if (n < lb + 26) return { regBull: false, regBear: false, hidBull: false, hidBear: false };

  const { histArr } = macdFull(closes);

  const pHighs = [], pLows = [];
  for (let i = n - lb; i < n - 2; i++) {
    if (highs[i] > highs[i - 1] && highs[i] > highs[i + 1])
      pHighs.push({ p: highs[i], h: histArr[i] });
    if (lows[i] < lows[i - 1] && lows[i] < lows[i + 1])
      pLows.push({ p: lows[i], h: histArr[i] });
  }

  let regBull = false, regBear = false, hidBull = false, hidBear = false;

  if (pHighs.length >= 2) {
    const [h1, h2] = pHighs.slice(-2);
    if (h2.p > h1.p && h2.h < h1.h) regBear = true;
    if (h2.p < h1.p && h2.h > h1.h) hidBear = true;
  }

  if (pLows.length >= 2) {
    const [l1, l2] = pLows.slice(-2);
    if (l2.p < l1.p && l2.h > l1.h) regBull = true;
    if (l2.p > l1.p && l2.h < l1.h) hidBull = true;
  }

  return { regBull, regBear, hidBull, hidBear };
}

// ── POINT OF CONTROL + migration ───────────────────────────────────
// Returns { value, poc50, migrating, velocity, pocBull, pocBear }.
// [ATR-NORM] velocity gates 0.05 / 0.15 are percentages of price.
export function calcPoCFull(closes, volumes, n=100) {
  function pocPrice(c, v, len) {
    const mn=Math.min(...c), mx=Math.max(...c);
    const bins=30, step=(mx-mn)/bins||1;
    const prof=new Array(bins).fill(0);
    for (let i=0; i<c.length; i++) {
      const b=Math.min(Math.floor((c[i]-mn)/step), bins-1);
      prof[b]+=v[i];
    }
    let maxIdx=0;
    for (let i=1; i<bins; i++) if (prof[i]>prof[maxIdx]) maxIdx=i;
    return mn + (maxIdx*step) + (step/2);
  }

  const c100 = closes.slice(-n);
  const v100 = volumes.slice(-n);
  const c50  = closes.slice(-50);
  const v50  = volumes.slice(-50);

  const value = pocPrice(c100, v100, n);
  const poc50 = pocPrice(c50,  v50,  50);

  const diff     = poc50 - value;
  const velocity = Math.abs(diff / (value || 1)) * 100;
  const migrating = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';

  const pocBull = migrating === 'up'   && velocity > 0.05;
  const pocBear = migrating === 'down' && velocity > 0.05;

  return { value, poc50, migrating, velocity, pocBull, pocBear };
}

// ── ABSORPTION CANDLE ──────────────────────────────────────────────
// High volume + small body = the opposing side absorbed the aggression.
// [v8.0] Gated on S/R proximity — absorption in open space is noise.
// [ATR-NORM] S/R proximity threshold 0.005 is a raw percentage.
export function detectAbsorption(opens, highs, lows, closes, volumes, atrVal, sr = null) {
  const n = closes.length;
  if (n < 25 || atrVal <= 0) {
    return { absorptionBull:false, absorptionBear:false, ratio:1, bars:0 };
  }

  const avgVol = volumes.slice(-20).reduce((a,b)=>a+b,0) / 20;
  if (avgVol <= 0) return { absorptionBull:false, absorptionBear:false, ratio:1, bars:0 };

  const lastBody = Math.abs(closes[n-1] - opens[n-1]);
  const volRatio = volumes[n-1] / avgVol;
  const bodyToATR = lastBody / atrVal;

  const volumeSpike = volRatio >= 2.5;
  const smallBody   = bodyToATR < 0.35;

  let bars = 0;
  for (let i = n-1; i >= Math.max(0, n-3); i--) {
    const b   = Math.abs(closes[i] - opens[i]);
    const vr  = volumes[i] / avgVol;
    if (vr >= 2.0 && b / atrVal < 0.45) bars++;
    else break;
  }

  const recentCloses = closes.slice(-11);
  const netMove = recentCloses[recentCloses.length-1] - recentCloses[0];
  const priorDown = netMove < -atrVal * 0.5;
  const priorUp   = netMove >  atrVal * 0.5;

  const absorptionBull = volumeSpike && smallBody && priorDown;
  const absorptionBear = volumeSpike && smallBody && priorUp;

  let nearStructure = true; // default true when sr is absent (backward compat)
  if (sr) {
    const closePrice = closes[n-1];
    const nearSup = sr.sup.some(s => Math.abs(closePrice - s.price) / closePrice < 0.005);
    const nearRes = sr.res.some(r => Math.abs(closePrice - r.price) / closePrice < 0.005);
    nearStructure = nearSup || nearRes;
  }

  const absorptionWeak = (absorptionBull || absorptionBear) && !nearStructure;

  return {
    absorptionBull: absorptionBull && nearStructure,
    absorptionBear: absorptionBear && nearStructure,
    absorptionWeak,
    ratio: bodyToATR, bars
  };
}

// ── LIQUIDITY PRESSURE ─────────────────────────────────────────────
// Combines OI + funding + L/S into a squeeze diagnosis.
// squeezable = trading INTO the crowd that will capitulate.
// NOTE: crypto-perp specific — no equity analogue at this cadence.
export function computeLiquidityPressure(oiData, funding, lsData, dir) {
  if (!oiData || funding === null || !lsData) {
    return { longSqueeze:false, shortSqueeze:false, pressure:0, squeezable:false };
  }

  const f       = funding * 100;
  const lsPct   = lsData.longRatio * 100;
  const oiRising = oiData.current > oiData.prev;

  const longSqueeze  = ( f >  0.05 && lsPct > 65 && oiRising );
  const shortSqueeze = ( f < -0.05 && lsPct < 35 && oiRising );

  let pressure = 0;
  if (longSqueeze) {
    pressure += 40;
    if (f > 0.10)   pressure += 20;
    if (lsPct > 75) pressure += 20;
    if (oiRising)   pressure += 20;
  } else if (shortSqueeze) {
    pressure += 40;
    if (f < -0.10)   pressure += 20;
    if (lsPct < 25)  pressure += 20;
    if (oiRising)    pressure += 20;
  }
  pressure = Math.min(100, pressure);

  const squeezable = (longSqueeze && dir === 'LONG') || (shortSqueeze && dir === 'SHORT');

  return { longSqueeze, shortSqueeze, pressure, squeezable };
}

// ══════════════════════════════════════════════════════════════════
// STRUCTURAL DETECTORS
// ══════════════════════════════════════════════════════════════════

// ⚠️ Returns lastSwingH and lastSwingL INDEPENDENTLY — they are not
// guaranteed to form an ordered impulse leg. S1 needs an ordering check
// on .idx before treating them as one (spec primitive P1).
export function detectSwingStructure(highs, lows, closes, lb=60) {
  const n = highs.length;
  const start = Math.max(2, n-lb);
  const pivotH=[], pivotL=[];

  for (let i=start; i<n-2; i++) {
    if (highs[i]>highs[i-1]&&highs[i]>highs[i-2]&&highs[i]>highs[i+1]&&highs[i]>highs[i+2])
      pivotH.push({ price:highs[i], idx:i });
    if (lows[i]<lows[i-1]&&lows[i]<lows[i-2]&&lows[i]<lows[i+1]&&lows[i]<lows[i+2])
      pivotL.push({ price:lows[i], idx:i });
  }

  const swings = [];
  for (let i=1; i<pivotH.length; i++) {
    const type = pivotH[i].price > pivotH[i-1].price ? 'HH' : 'LH';
    swings.push({ type, price:pivotH[i].price, idx:pivotH[i].idx });
  }
  for (let i=1; i<pivotL.length; i++) {
    const type = pivotL[i].price > pivotL[i-1].price ? 'HL' : 'LL';
    swings.push({ type, price:pivotL[i].price, idx:pivotL[i].idx });
  }
  swings.sort((a,b)=>a.idx-b.idx);

  const recent = swings.slice(-4);
  const bullSwings = recent.filter(s=>s.type==='HH'||s.type==='HL').length;
  const bearSwings = recent.filter(s=>s.type==='LL'||s.type==='LH').length;
  const trend = bullSwings > bearSwings ? 'bull' : bearSwings > bullSwings ? 'bear' : 'neutral';

  const lastSwingH = pivotH.length ? pivotH[pivotH.length-1].price : null;
  const lastSwingL = pivotL.length ? pivotL[pivotL.length-1].price : null;

  return { swings, trend, lastSwingH, lastSwingL, pivotH, pivotL };
}

// ⚠️ Returns no bar index — S1 (V4 staleness) and S6 (break age) both
// require one. Shared spec primitive P7.
export function detectCHoCH(swingStruct, closes) {
  const { swings, trend } = swingStruct;
  const n = closes.length;
  const price = closes[n-1];

  if (swings.length < 4) return { chochBull:false, chochBear:false, chochPrice:null };

  const lastLH = swings.filter(s=>s.type==='LH').slice(-1)[0];
  const lastHL = swings.filter(s=>s.type==='HL').slice(-1)[0];

  const chochBull = trend === 'bear' && lastLH && price > lastLH.price;
  const chochBear = trend === 'bull' && lastHL && price < lastHL.price;
  const chochPrice = chochBull ? lastLH?.price : chochBear ? lastHL?.price : null;

  return { chochBull, chochBear, chochPrice };
}

// ⚠️ EQUITY PORT: will flag every overnight session gap as an FVG.
// Needs an explicit gap-vs-FVG distinction before us_equity is enabled.
// ⚠️ [v0.9 FIX-01] `priceInFVG` was unsatisfiable in v0.8.
//
// Mitigation scanned `closes.slice(i+1)`, which INCLUDES the current bar,
// so a gap that price is sitting inside was marked mitigated by that very
// fact — and `priceInFVG` only tests unmitigated gaps. The flag could
// therefore never be true. [measured] 2,719 sampled BTCUSDT bars across
// 1h, 4h and 1d: zero firings, on every timeframe, as the logic requires.
//
// The scan now stops before the current bar: a gap filled EARLIER stays
// mitigated, but price being in the gap right now is the event, not the
// disqualification. This is the first deliberate behaviour change from
// the v8.1 engine — see docs/ENGINE-FIXES-v09.md.
export function detectFVG(highs, lows, closes, lb=50) {
  const n = highs.length;
  const price = closes[n-1];
  const fvgs = [];

  for (let i=Math.max(2, n-lb); i<n-1; i++) {
    if (lows[i] > highs[i-2]) {
      const top    = lows[i];
      const bottom = highs[i-2];
      const mid    = (top+bottom)/2;
      const mitigated = closes.slice(i+1, n-1).some(c => c <= top && c >= bottom);
      fvgs.push({ dir:'bull', top, bottom, midpoint:mid, age:n-1-i, mitigated });
    }
    if (highs[i] < lows[i-2]) {
      const top    = lows[i-2];
      const bottom = highs[i];
      const mid    = (top+bottom)/2;
      const mitigated = closes.slice(i+1, n-1).some(c => c >= bottom && c <= top);
      fvgs.push({ dir:'bear', top, bottom, midpoint:mid, age:n-1-i, mitigated });
    }
  }

  const unmitigated = fvgs.filter(f=>!f.mitigated);
  const bullFVGs = unmitigated.filter(f=>f.dir==='bull' && f.top < price)
                              .sort((a,b)=>b.top - a.top).slice(0,2);
  const bearFVGs = unmitigated.filter(f=>f.dir==='bear' && f.bottom > price)
                              .sort((a,b)=>a.bottom - b.bottom).slice(0,2);

  const nearest = [...bullFVGs, ...bearFVGs].sort((a,b) =>
    Math.abs(a.midpoint-price) - Math.abs(b.midpoint-price)
  )[0] || null;

  const priceInFVG = unmitigated.some(f => price >= f.bottom && price <= f.top);

  return { bullFVGs, bearFVGs, nearest, priceInFVG, all: unmitigated };
}

export function calcPremiumDiscount(swingStruct, price) {
  const { lastSwingH, lastSwingL } = swingStruct;
  if (!lastSwingH || !lastSwingL) return { equilibrium:null, inDiscount:false, inPremium:false, distFromEQ:0 };

  const equilibrium = (lastSwingH + lastSwingL) / 2;
  const range = lastSwingH - lastSwingL;
  const inDiscount = price < equilibrium;
  const inPremium  = price > equilibrium;
  const distFromEQ = range > 0 ? ((price - equilibrium) / range) * 100 : 0;

  return { equilibrium, inDiscount, inPremium, distFromEQ };
}

export function detectRSIDiv(highs, lows, closes, lb=40) {
  const n = closes.length;
  if (n < lb+14) return { regBull:false, regBear:false, hidBull:false, hidBear:false };

  const rsiVals = rsiArr(closes, 14);

  const pHighs=[], pLows=[];
  for (let i=n-lb; i<n-2; i++) {
    if (highs[i]>highs[i-1]&&highs[i]>highs[i+1]) pHighs.push({ p:highs[i], r:rsiVals[i], i });
    if (lows[i]<lows[i-1]&&lows[i]<lows[i+1])     pLows.push({ p:lows[i],  r:rsiVals[i], i });
  }

  let regBull=false, regBear=false, hidBull=false, hidBear=false;

  if (pHighs.length >= 2) {
    const [h1, h2] = pHighs.slice(-2);
    if (h2.p > h1.p && h2.r < h1.r) regBear = true;
    if (h2.p < h1.p && h2.r > h1.r) hidBear = true;
  }

  if (pLows.length >= 2) {
    const [l1, l2] = pLows.slice(-2);
    if (l2.p < l1.p && l2.r > l1.r) regBull = true;
    if (l2.p > l1.p && l2.r < l1.r) hidBull = true;
  }

  return { regBull, regBear, hidBull, hidBear };
}

// [ATR-NORM] PROX is a fixed 0.3% — the single worst portability offender.
export function detectCrossEvents(closes, e9v, e21v, e50v, e200v) {
  const n = closes.length;
  if (n < 60) return { events:[], goldenCross:false, deathCross:false };

  const events = [];
  const PROX = 0.003;

  const e9p  = ema(closes.slice(0,-1), 9);
  const e21p = ema(closes.slice(0,-1), 21);
  const e50p = ema(closes.slice(0,-1), 50);
  const e200p = e200v !== null ? ema(closes.slice(0,-1), 200) : null;

  if (e200v !== null) {
    const confirmed = e50v > e200v && e50p <= e200p;
    const forming   = !confirmed && Math.abs(e50v-e200v)/e200v < PROX && e50v > e50p;
    if (confirmed) events.push({ name:'Golden Cross',  status:'confirmed', dir:'bull' });
    if (forming)   events.push({ name:'Golden Cross',  status:'forming',   dir:'bull' });

    const dcConf = e50v < e200v && e50p >= e200p;
    const dcForm = !dcConf && Math.abs(e50v-e200v)/e200v < PROX && e50v < e50p;
    if (dcConf) events.push({ name:'Death Cross',   status:'confirmed', dir:'bear' });
    if (dcForm) events.push({ name:'Death Cross',   status:'forming',   dir:'bear' });
  }

  const scBullConf = e21v > e50v && e21p <= e50p;
  const scBullForm = !scBullConf && Math.abs(e21v-e50v)/e50v < PROX && e21v > e21p;
  if (scBullConf) events.push({ name:'Silver Cross', status:'confirmed', dir:'bull' });
  if (scBullForm) events.push({ name:'Silver Cross', status:'forming',   dir:'bull' });

  const scBearConf = e21v < e50v && e21p >= e50p;
  const scBearForm = !scBearConf && Math.abs(e21v-e50v)/e50v < PROX && e21v < e21p;
  if (scBearConf) events.push({ name:'Dark Cross',   status:'confirmed', dir:'bear' });
  if (scBearForm) events.push({ name:'Dark Cross',   status:'forming',   dir:'bear' });

  const e9BullConf = e9v > e21v && e9p <= e21p;
  const e9BullForm = !e9BullConf && Math.abs(e9v-e21v)/e21v < PROX && e9v > e9p;
  if (e9BullConf) events.push({ name:'EMA9×21 Bull', status:'confirmed', dir:'bull' });
  if (e9BullForm) events.push({ name:'EMA9×21 Bull', status:'forming',   dir:'bull' });

  const e9BearConf = e9v < e21v && e9p >= e21p;
  const e9BearForm = !e9BearConf && Math.abs(e9v-e21v)/e21v < PROX && e9v < e9p;
  if (e9BearConf) events.push({ name:'EMA9×21 Bear', status:'confirmed', dir:'bear' });
  if (e9BearForm) events.push({ name:'EMA9×21 Bear', status:'forming',   dir:'bear' });

  const mFull = macdFull(closes);
  const mLen  = mFull.macdArr.length;
  const macdNow  = mFull.macdArr[mLen-1], sigNow  = mFull.sigArr[mLen-1];
  const macdPrev = mFull.macdArr[mLen-2], sigPrev = mFull.sigArr[mLen-2];
  const histNow  = macdNow - sigNow, histPrev = macdPrev - sigPrev;

  const macdBullConf = histNow > 0 && histPrev <= 0;
  const macdBullForm = !macdBullConf && histNow < 0 && histNow > histPrev && Math.abs(histNow) < Math.abs(histPrev)*0.3;
  if (macdBullConf) events.push({ name:'MACD Bull X', status:'confirmed', dir:'bull' });
  if (macdBullForm) events.push({ name:'MACD Bull X', status:'forming',   dir:'bull' });

  const macdBearConf = histNow < 0 && histPrev >= 0;
  const macdBearForm = !macdBearConf && histNow > 0 && histNow < histPrev && Math.abs(histNow) < Math.abs(histPrev)*0.3;
  if (macdBearConf) events.push({ name:'MACD Bear X', status:'confirmed', dir:'bear' });
  if (macdBearForm) events.push({ name:'MACD Bear X', status:'forming',   dir:'bear' });

  const goldenCross = events.some(e=>e.name==='Golden Cross'&&e.status==='confirmed');
  const deathCross  = events.some(e=>e.name==='Death Cross' &&e.status==='confirmed');

  return { events, goldenCross, deathCross };
}

export function detectWyckoff(highs, lows, closes, volumes, swingStruct, poc = null) {
  const n = closes.length;
  if (n < 60) return { phase:'unknown', spring:false, confidence:0 };

  const { trend, lastSwingH, lastSwingL } = swingStruct;

  const volRecent = volumes.slice(-20).reduce((a,b)=>a+b,0)/20;
  const volPrior  = volumes.slice(-40,-20).reduce((a,b)=>a+b,0)/20;
  const volRising = volRecent > volPrior * 1.1;
  const volFalling= volRecent < volPrior * 0.9;

  const rangeRecent = Math.max(...highs.slice(-20)) - Math.min(...lows.slice(-20));
  const rangePrior  = Math.max(...highs.slice(-40,-20)) - Math.min(...lows.slice(-40,-20));
  const compressed  = rangeRecent < rangePrior * 0.7;

  let phase = 'unknown', confidence = 0;

  if (trend==='bull' && volRising && !compressed) { phase='markup'; confidence=70; }
  else if (trend==='bear' && volRising && !compressed) { phase='markdown'; confidence=70; }
  else if (compressed && volFalling && (trend==='bear'||trend==='neutral')) { phase='accumulation'; confidence=55; }
  else if (compressed && volFalling && (trend==='bull'||trend==='neutral')) { phase='distribution'; confidence=55; }
  else if (compressed && volRising) {
    phase = trend==='bear' ? 'accumulation' : 'distribution';
    confidence = 45;
  }

  let spring = false;
  if (lastSwingL !== null) {
    const lastCandle   = closes[n-1], prevLow = lows[n-1];
    const volSpike     = volumes[n-1] > volRecent * 1.8;
    const dipBelowSup  = prevLow < lastSwingL;
    const closeAboveSup= lastCandle > lastSwingL;
    spring = dipBelowSup && closeAboveSup && volSpike;
  }

  if (spring) { phase='accumulation'; confidence=Math.max(confidence, 75); }

  // [v8.0] POC migration confirms the Wyckoff phase.
  // NOTE: measured over 400 BTC 1H bars this suppression rule fired 0 times
  // (1 spring detected, 0 suppressed) — effectively inert, not harmful.
  if (poc && poc.migrating !== 'flat' && poc.velocity > 0.05) {
    if (phase === 'accumulation' && poc.migrating === 'up')   confidence += 15;
    if (phase === 'distribution' && poc.migrating === 'down') confidence += 15;
    if (spring && poc.poc50 < closes[n-1]) {
      spring = false;
      confidence = Math.max(confidence - 10, 0);
    }
  }
  confidence = Math.min(confidence, 100);

  return { phase, spring, confidence };
}

// ══════════════════════════════════════════════════════════════════
// PATTERN + S/R
// ══════════════════════════════════════════════════════════════════

export function detectPattern(opens, highs, lows, closes, atrVal) {
  const i=closes.length-1;
  const o=opens[i], h=highs[i], l=lows[i], c=closes[i];
  const po=opens[i-1], pc=closes[i-1];
  const body=Math.abs(c-o), pbody=Math.abs(pc-po);
  const uw=h-Math.max(o,c), lw=Math.min(o,c)-l, range=h-l||atrVal*0.01;

  if (c>po&&o<pc&&body>pbody*0.85&&body>atrVal*0.35&&c>o)
    return { p:'BULL ENGULF', dir:'bull', w:15, detail:'Bullish engulfing' };
  if (c<po&&o>pc&&body>pbody*0.85&&body>atrVal*0.35&&c<o)
    return { p:'BEAR ENGULF', dir:'bear', w:15, detail:'Bearish engulfing' };
  if (lw>body*2&&uw<body*0.5&&lw>atrVal*0.25&&c>o)
    return { p:'HAMMER',      dir:'bull', w:10, detail:'Hammer' };
  if (uw>body*2&&lw<body*0.5&&uw>atrVal*0.25&&c<o)
    return { p:'SHOOT STAR',  dir:'bear', w:10, detail:'Shooting star' };
  if (lw/range>0.6&&body/range<0.25)
    return { p:'PIN BAR ↑',  dir:'bull', w:8,  detail:'Pin bar bull' };
  if (uw/range>0.6&&body/range<0.25)
    return { p:'PIN BAR ↓',  dir:'bear', w:8,  detail:'Pin bar bear' };
  if (body<atrVal*0.08)
    return { p:'DOJI',        dir:'neutral', w:-5, detail:'Doji — indecision' };
  if (h<highs[i-1]&&l>lows[i-1])
    return { p:'INSIDE BAR',  dir:'neutral', w:0,  detail:'Inside bar' };
  return   { p:'NONE',        dir:'neutral', w:0,  detail:'—' };
}

// [v8.1 A6-FIX] ATR-normalised clustering tolerance — THE PATTERN TO COPY
// for every other percentage threshold flagged [ATR-NORM] in this file.
// Tolerance = 0.5 × ATR / reference price, clamped to 0.1%–0.8%.
// Falls back to a flat 0.4% when no ATR is supplied.
export function findSR(highs, lows, closes, lb=60, atrVal=null) {
  const n=highs.length, start=Math.max(0,n-lb), price=closes[n-1];
  const sh=[], sl=[];
  for (let i=start+2; i<n-2; i++) {
    if (highs[i]>highs[i-1]&&highs[i]>highs[i-2]&&highs[i]>highs[i+1]&&highs[i]>highs[i+2])
      sh.push(highs[i]);
    if (lows[i]<lows[i-1]&&lows[i]<lows[i-2]&&lows[i]<lows[i+1]&&lows[i]<lows[i+2])
      sl.push(lows[i]);
  }

  const refPrice = closes[closes.length - 1] || 1;
  const tolerance = atrVal
    ? clamp(0.5 * atrVal / refPrice, 0.001, 0.008)
    : 0.004;

  function cluster(lvls) {
    const s = lvls.slice().sort((a, b) => a - b), out = [];
    for (let i = 0; i < s.length;) {
      let g = [s[i]], j = i + 1;
      while (j < s.length && (s[j] - g[0]) / g[0] < tolerance) { g.push(s[j]); j++; }
      out.push({ price: g.reduce((a, b) => a + b, 0) / g.length, strength: g.length });
      i = j;
    }
    return out;
  }
  const res=cluster(sh).filter(l=>l.price>price).sort((a,b)=>a.price-b.price).slice(0,3);
  const sup=cluster(sl).filter(l=>l.price<price).sort((a,b)=>b.price-a.price).slice(0,3);
  return { res, sup };
}

// Returns { sl, invalidationZone, source: 'structure' | 'atr_fallback' }.
// NOTE: searches sr.sup/sr.res generically. S1 needs its own anchor
// (the pullback extreme) — see the S1 spec §7.
export function pickSL(dir, entry, sr, atrV, cfg) {
  const isLong   = dir === 'LONG';
  const maxDist  = atrV * cfg.atrMult * 2;
  if (isLong) {
    const candidate = sr.sup.find(s => s.price < entry && (entry - s.price) <= maxDist);
    if (candidate) {
      const sl = +(candidate.price * 0.999).toFixed(6);
      return { sl, invalidationZone: candidate.price, source: 'structure' };
    }
  } else {
    const candidate = sr.res.find(r => r.price > entry && (r.price - entry) <= maxDist);
    if (candidate) {
      const sl = +(candidate.price * 1.001).toFixed(6);
      return { sl, invalidationZone: candidate.price, source: 'structure' };
    }
  }
  const sl = isLong
    ? +(entry - atrV * cfg.atrMult).toFixed(6)
    : +(entry + atrV * cfg.atrMult).toFixed(6);
  return { sl, invalidationZone: sl, source: 'atr_fallback' };
}

// ⚠️ Returns bare booleans with no bar index — cannot distinguish a break
// 2 bars ago from one 80 bars ago. S6 (break & retest) is unbuildable
// until this carries an index. Shared spec primitive P7.
export function detectBoS(highs, lows, closes) {
  const n=highs.length;
  let lastSwingH=null, lastSwingL=null;
  for (let i=2; i<n-2; i++) {
    if (highs[i]>highs[i-1]&&highs[i]>highs[i+1]) lastSwingH=highs[i];
    if (lows[i]<lows[i-1]&&lows[i]<lows[i+1])     lastSwingL=lows[i];
  }
  const p=closes[n-1];
  return {
    bosBull: lastSwingH!==null && p>lastSwingH,
    bosBear: lastSwingL!==null && p<lastSwingL
  };
}
