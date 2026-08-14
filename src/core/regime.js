// ══════════════════════════════════════════════════════════════════
// CORE · REGIME
// Asset-agnostic volatility classification + parameter resolution.
// Pure input transforms — upstream of all scoring.
//
// Extracted verbatim from engine.js v8.1. Behaviour byte-identical.
// ══════════════════════════════════════════════════════════════════

// ── REGIME MULTIPLIER TABLE ───────────────────────────────────────
// Each regime scales base TF config. 1.0 = identity (NORMAL).
export const REGIME_MULTIPLIERS = {
  LOW: {
    atrMult:        0.85,  // tighter SL — less noise in calm markets
    minConfDelta:  -3,     // pts — lower gate, more signals acceptable
    minConfShortDelta: -3, // pts
    beActivationR:  0.90,  // activate BE slightly sooner
    tpMultiplier:   0.95,  // modest TP — range-bound moves
    orderTTLMult:   1.00,
  },
  NORMAL: {
    atrMult:        1.00,
    minConfDelta:   0,
    minConfShortDelta: 0,
    beActivationR:  1.00,
    tpMultiplier:   1.00,
    orderTTLMult:   1.00,
  },
  ELEVATED: {
    atrMult:        1.30,  // wider SL — absorb elevated volatility
    minConfDelta:  +5,
    minConfShortDelta: +7,
    beActivationR:  1.20,
    tpMultiplier:   1.15,
    orderTTLMult:   0.85,
  },
  CHAOS: {
    atrMult:        1.65,  // survive liquidation-level noise
    minConfDelta:  +10,
    minConfShortDelta: +15,
    beActivationR:  1.50,
    tpMultiplier:   1.30,
    orderTTLMult:   0.70,
  },
};

export const REGIME_THRESHOLDS = {
  atrPct: { LOW: 0.25, ELEVATED: 0.65, CHAOS: 0.85 },  // ATR percentile bounds (0–1)
  zScore: { LOW: -0.5, ELEVATED: 1.0,  CHAOS: 2.0  },  // Z-score bounds
  pctLookback: 100,
  zLookback:    50,
};

/**
 * computeRegime(klines) → 'LOW' | 'NORMAL' | 'ELEVATED' | 'CHAOS'
 *
 * Dual-metric classification:
 *   A) ATR percentile — rank of current ATR vs the last 100 bars
 *   B) Volatility Z-score — stddev units from the 50-bar ATR mean
 *
 * Upgrades require BOTH metrics to agree; downgrades require only one
 * (deliberately conservative). Returns 'NORMAL' on insufficient data.
 */
export function computeRegime(klines) {
  const th = REGIME_THRESHOLDS;
  const minRequired = th.zLookback + 5;
  if (!klines || klines.length < minRequired) return 'NORMAL';

  const len       = klines.length;
  const pctWindow = Math.min(th.pctLookback, len - 1);
  const zWindow   = Math.min(th.zLookback, len - 1);

  function trueRange(i) {
    const h  = parseFloat(klines[i][2]);
    const l  = parseFloat(klines[i][3]);
    const pc = i > 0 ? parseFloat(klines[i-1][4]) : parseFloat(klines[i][1]);
    return Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  }

  // [v8.0] Single-pass running ATR — O(n) vs the prior O(n×14) nested loop.
  // Wilder smoothing (the standard ATR definition), not SMA-per-bar.
  const trValues = [];
  for (let i = 1; i < len; i++) trValues.push(trueRange(i));

  if (trValues.length < 14) return 'NORMAL';

  let runningATR = trValues.slice(0, 14).reduce((a, b) => a + b, 0) / 14;

  const atrStartIdx = Math.max(0, trValues.length - pctWindow);
  const atrValues = [];
  for (let i = 14; i < trValues.length; i++) {
    runningATR = (runningATR * 13 + trValues[i]) / 14;
    if (i >= atrStartIdx) atrValues.push(runningATR);
  }

  if (atrValues.length < 10) return 'NORMAL';

  const currentATR = atrValues[atrValues.length - 1];

  const below = atrValues.filter(v => v <= currentATR).length;
  const atrPct = below / atrValues.length;

  const zSlice = atrValues.slice(-zWindow);
  const zMean  = zSlice.reduce((a, b) => a + b, 0) / zSlice.length;
  const zVar   = zSlice.reduce((a, b) => a + (b - zMean) ** 2, 0) / zSlice.length;
  const zStd   = Math.sqrt(zVar);
  const zScore = zStd > 0 ? (currentATR - zMean) / zStd : 0;

  if (atrPct >= th.atrPct.CHAOS    && zScore >= th.zScore.CHAOS)    return 'CHAOS';
  if (atrPct >= th.atrPct.ELEVATED && zScore >= th.zScore.ELEVATED) return 'ELEVATED';
  if (atrPct <  th.atrPct.LOW      && zScore <  th.zScore.LOW)      return 'LOW';
  return 'NORMAL';
}

/**
 * resolveParams(baseCfg, regime) → new resolved config object.
 * baseCfg is never mutated.
 */
export function resolveParams(baseCfg, regime) {
  const mults = REGIME_MULTIPLIERS[regime] || REGIME_MULTIPLIERS.NORMAL;

  const resolved = { ...baseCfg };

  resolved.atrMult      = +(baseCfg.atrMult * mults.atrMult).toFixed(4);
  resolved.tp1          = +(baseCfg.tp1     * mults.tpMultiplier).toFixed(4);
  resolved.tp2          = +(baseCfg.tp2     * mults.tpMultiplier).toFixed(4);
  resolved.beMult       = +(baseCfg.beMult  * mults.beActivationR).toFixed(4);

  resolved.minConf      = Math.min(95, Math.max(30,
    baseCfg.minConf + mults.minConfDelta));

  // [v8.1 B1-FIX] Direction-aware regime adaptation for the SHORT gate.
  // In ELEVATED/CHAOS, elevated volatility is typically panic/liquidation
  // driven — SHORT-favouring — so the delta is INVERTED to lower the gate
  // instead of raising it. LOW/NORMAL keep the original (additive) direction.
  const shortDeltaInverted = (regime === 'ELEVATED' || regime === 'CHAOS');
  const effectiveShortDelta = shortDeltaInverted
    ? -mults.minConfShortDelta
    :  mults.minConfShortDelta;
  resolved.minConfShort = Math.min(98, Math.max(35,
    baseCfg.minConfShort + effectiveShortDelta));

  resolved.watchThresh  = Math.min(90, Math.max(20,
    baseCfg.watchThresh + Math.round(mults.minConfDelta * 0.5)));

  resolved.orderTTLMult = mults.orderTTLMult;
  resolved.regime       = regime;

  return resolved;
}
