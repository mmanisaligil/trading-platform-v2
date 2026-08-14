// ══════════════════════════════════════════════════════════════════
// CORE · ANALYZE
// Orchestrates the detector suite into a single market-state object `d`.
// This is the expensive call — one per (pair, timeframe, bar). Scenario
// eligibility and scoring both read `d` and cost effectively nothing
// next to it, which is why all 7 scenarios can be evaluated per bar.
//
// Extracted verbatim from engine.js v8.1. Behaviour byte-identical.
// ══════════════════════════════════════════════════════════════════

import {
  ema, macd, bb, atr, stochRSI, calcADX, rsi,
  macdHistSlope, calcEMAVelocity, calcMomentum, calcVWAP,
} from './math.js';

import {
  calcPoCFull, detectPattern, findSR, detectBoS,
  detectSwingStructure, detectCHoCH, detectFVG, calcPremiumDiscount,
  detectRSIDiv, detectBBKCSqueeze, detectCrossEvents, detectWyckoff,
  calcCVD, detectAbsorption, detectMACDDiv,
} from './detectors.js';

export const ENGINE_VERSION = '0.9.0';

// ── ANALYZE OPTION DEFAULTS ───────────────────────────────────────
// ⚠️ With every flag false AND no htfData, T1's ceiling is 35/78 = 0.449,
// below the 0.50 structure gate — so the gate can never pass. Any consumer
// running on defaults is silently degraded (audit H-05).
export const ANALYZE_DEFAULTS = {
  useEMA200:     false,
  useStructure:  false,
  useDivergence: false,
  useSqueeze:    false,
  useCrossEvents:false,
  useWyckoff:    false,
  useCVD:        false,
  useAbsorption: false,
  useVWAP:       false,
};

/**
 * analyze(klines, optsOrBool) → market state object `d`
 *
 * Kline field indexes are the Binance layout: [0]=openTime [1]=open
 * [2]=high [3]=low [4]=close [7]=quoteVolume. Any adapter must normalise
 * to this shape before calling.
 *
 * Legacy call form analyze(klines, true) is still honoured (useEMA200=true).
 */
export function analyze(klines, optsOrBool={}) {
  const opts = typeof optsOrBool === 'boolean'
    ? { ...ANALYZE_DEFAULTS, useEMA200: optsOrBool }
    : { ...ANALYZE_DEFAULTS, ...optsOrBool };

  const closes = klines.map(k=>parseFloat(k[4]));
  const opens  = klines.map(k=>parseFloat(k[1]));
  const highs  = klines.map(k=>parseFloat(k[2]));
  const lows   = klines.map(k=>parseFloat(k[3]));
  const qvols  = klines.map(k=>parseFloat(k[7]));
  const price  = closes[closes.length-1];

  const e9  = ema(closes, 9);
  const e21 = ema(closes, 21);
  const e50 = ema(closes, 50);
  const e200= opts.useEMA200 && closes.length>=200 ? ema(closes,200) : null;
  const aboveE200 = e200!==null ? price>e200 : null;

  const macdData = macd(closes);
  const b   = bb(closes);
  const a   = atr(highs, lows, closes);
  const st  = stochRSI(closes);
  const adx = calcADX(highs, lows, closes);
  const poc = calcPoCFull(closes, qvols);
  const r   = rsi(closes);

  const lqv      = qvols[qvols.length-1];
  const aqv      = qvols.slice(-20).reduce((a,b)=>a+b,0)/20;
  const volRatio = lqv/aqv;
  const lastClose= closes[closes.length-1];
  const lastOpen = opens[opens.length-1];
  const volConfL = volRatio>1.5 && lastClose>lastOpen;
  const volConfS = volRatio>1.5 && lastClose<lastOpen;
  const pctChg   = ((price-closes[closes.length-2])/closes[closes.length-2])*100;

  const distFromE21 = Math.abs((price-e21)/e21*100);
  const bullEMA = e9>e21 && e21>e50;
  const bearEMA = e9<e21 && e21<e50;

  const pat = detectPattern(opens, highs, lows, closes, a);
  const sr  = findSR(highs, lows, closes, 60, a);  // [v8.1 A6-FIX] ATR-normalised clustering
  const bos = detectBoS(highs, lows, closes);

  const macdSlope    = macdHistSlope(macdData.histArr);
  const emaVelocity  = calcEMAVelocity(closes);
  const momentum     = calcMomentum(closes);

  let swingStruct=null, choch=null, fvg=null, premDisc=null;
  if (opts.useStructure) {
    swingStruct = detectSwingStructure(highs, lows, closes);
    choch       = detectCHoCH(swingStruct, closes);
    fvg         = detectFVG(highs, lows, closes);
    premDisc    = calcPremiumDiscount(swingStruct, price);
  }

  let rsiDiv = null;
  if (opts.useDivergence) rsiDiv = detectRSIDiv(highs, lows, closes);

  let squeeze = null;
  if (opts.useSqueeze) squeeze = detectBBKCSqueeze(closes, highs, lows);

  let crossEvents = null;
  if (opts.useCrossEvents) crossEvents = detectCrossEvents(closes, e9, e21, e50, e200);

  let wyckoff = null;
  if (opts.useWyckoff && swingStruct) {
    wyckoff = detectWyckoff(highs, lows, closes, qvols, swingStruct, poc);
  } else if (opts.useWyckoff) {
    const sw = detectSwingStructure(highs, lows, closes);
    wyckoff  = detectWyckoff(highs, lows, closes, qvols, sw, poc);
  }

  let cvd = null;
  if (opts.useCVD) cvd = calcCVD(opens, highs, lows, closes, qvols);

  let absorption = null;
  if (opts.useAbsorption) absorption = detectAbsorption(opens, highs, lows, closes, qvols, a, sr);

  let vwap = null;
  if (opts.useVWAP) vwap = calcVWAP(closes, highs, lows, qvols);

  let macdDiv = null;
  if (opts.useDivergence) macdDiv = detectMACDDiv(highs, lows, closes);

  // Position of price within the BB envelope. 0 = lower band, 1 = upper.
  const bollingerPctB = (b.upper - b.lower) > 0
    ? (price - b.lower) / (b.upper - b.lower)
    : 0.5;

  return {
    // ── Core ──
    price, closes, opens, highs, lows,
    e9, e21, e50, e200, aboveE200,
    rsi:r, macd:macdData, bb:b, atr:a, stoch:st, adx, poc,
    volRatio, volConfL, volConfS, pctChg,
    distFromE21,
    bullEMA, bearEMA,
    pat, sr, bos,

    // ── Always present ──
    macdSlope,
    emaVelocity,
    momentum,

    // ── Conditional (null when the flag is off) ──
    swingStruct,
    choch,
    fvg,
    premDisc,
    rsiDiv,
    squeeze,
    crossEvents,
    wyckoff,
    cvd,
    absorption,
    vwap,
    macdDiv,

    // ── Always computed ──
    bollingerPctB,
  };
}
