// ══════════════════════════════════════════════════════════════════
// SCENARIO · S2 — COMPRESSION BREAKOUT
//
//   "Volatility contracts, storing energy; the release is directional
//    and fast."
//
// Edge source: volatility clustering — a Tier-1 stylised fact (vol is
// autocorrelated) carrying a Tier-3 tradeable rule (the breakout itself
// is where the evidence thins). So S2 is built with the strictest
// execution discipline in the set and the lowest a-priori trust: the
// research doc's own grading is "real physics, weak rule."
//
// ── Direction comes from the release, not a trend ─────────────────
// Unlike S1, S2 has no established trend to read a side from. The side IS
// the break: detectBBKCSqueeze's momentumDir at the moment the squeeze
// fires. `flat` resolves no direction and the bar is ineligible.
//
// ── Signal model — veto-only, from the outset ─────────────────────
// S1 earned veto-only by experiment (docs/S1-SCORING-DECISION.md). S2
// starts there by the precondition that experiment established (AGENTS.md
// rule 1): a scenario ships veto-only until a decide-*-score run proves a
// gate beats taking every eligible signal. S2's buckets are therefore
// telemetry — they describe the break, they do not gate it — and exist so
// that proof can be attempted later on a real trade population.
//
// ── A known engine gap, declared not faked ────────────────────────
// The thesis wants "stored energy" = squeeze DURATION at the moment of
// release. detectBBKCSqueeze reports `bars` only while the squeeze is
// still on; on the fire bar it is already 0. Capturing duration-at-release
// is engine work that would change the golden record shape, so it is NOT
// done here. S2 ships without an energy bucket rather than with a dead one
// that always scores 0 and only deflates its tier (audit C-03's costume).
// ══════════════════════════════════════════════════════════════════

import { buildScenario } from './contract.js';

// ── Structural parameters ─────────────────────────────────────────
// Veto geometry, not fitted values. RANGE_LOOKBACK matches the squeeze's
// own Bollinger period (20): the range whose boundary just broke is the
// one the squeeze was measured over, so the same window defines both.
export const S2_PARAMS = Object.freeze({
  rangeLookback:    20,     // bars of consolidation that define the boundary
  minVolRatio:      1.5,    // V2 — a break on no participation is a fake
  maxBeyondAtr:     1.5,    // V3 — already this far past the level = you missed it
  minRangeAtr:      0.5,    // V4 — a range this shallow has no measured move worth trading
});

const dirOfRelease = (sq) =>
  sq?.fired ? (sq.momentumDir === 'up' ? 'LONG' : sq.momentumDir === 'down' ? 'SHORT' : null) : null;

const isLong = (c) => c.dir === 'LONG';

export const S2 = buildScenario({
  id: 's2-compression-breakout',
  label: 'Compression Breakout',

  // 15m/1h/4h per the research doc. No 1d: a daily squeeze release is a
  // different, slower object and the sample would be too thin to ever
  // clear the veto-only baseline test.
  timeframes:   ['15m', '1h', '4h'],
  assetClasses: ['crypto_perp', 'us_equity'],

  // HTF is deliberately MUTED, not required: a breakout frequently starts
  // the higher-timeframe move, so demanding HTF confirmation makes S2
  // systematically late. It asks for nothing but the base series.
  requires: ['klines'],
  optional: [],

  tierConfig: {
    structureThreshold: 0.50,
    weights: { high: [0.30, 0.45, 0.25], low: [0.45, 0.35, 0.20] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  },

  gates: null,
  shortDelta: null,
  signalModel: 'veto-only',
  // Both sides trade: a compression releases either way and there is no
  // directional-drift argument against the short here as there was in S1.
  // If a run later shows one side dead, THAT is when a directions allowlist
  // gets declared — from evidence, like S1's.

  resolveDirection: (base) => dirOfRelease(base.d.squeeze),

  /**
   * The range whose boundary broke is measured over the bars BEFORE the
   * break bar, so the expansion candle itself does not widen the range it
   * is supposed to be escaping. Everything a veto or bucket reads is
   * derived here once.
   */
  prepare: (base, dir) => {
    const { d, cfg, tf, regime } = base;
    const n = d.highs.length;
    const L = S2_PARAMS.rangeLookback;

    // [n-1-L, n-1) — L bars ending on the bar before the current one.
    let rangeHigh = -Infinity, rangeLow = Infinity;
    const start = Math.max(0, n - 1 - L);
    for (let i = start; i < n - 1; i++) {
      if (d.highs[i] > rangeHigh) rangeHigh = d.highs[i];
      if (d.lows[i]  < rangeLow)  rangeLow  = d.lows[i];
    }
    const haveRange = rangeHigh > -Infinity && rangeLow < Infinity && rangeHigh > rangeLow;
    const rangeHeight = haveRange ? rangeHigh - rangeLow : 0;

    const brokenLevel = dir === 'LONG' ? rangeHigh : rangeLow;
    // How far the break bar's close already sits past the boundary, in ATR.
    const beyondAtr = haveRange && d.atr > 0
      ? (dir === 'LONG' ? d.price - rangeHigh : rangeLow - d.price) / d.atr
      : Infinity;

    // The break bar's own true-range vs ATR — a release should expand.
    const barRange = d.highs[n - 1] - d.lows[n - 1];

    return {
      d, cfg, tf, dir, regime,
      squeeze: d.squeeze, volRatio: d.volRatio, bos: d.bos, atr: d.atr,
      rangeHigh, rangeLow, rangeHeight, brokenLevel, beyondAtr, barRange,
      haveRange,
    };
  },

  // ── VETOES ───────────────────────────────────────────────────────
  vetoes: [
    // V1 is the trigger in veto form: no release this bar, no signal.
    { id: 'V1', label: 'no squeeze release',
      test: (c) => !c.squeeze?.fired },

    { id: 'V2', label: 'break on no participation',
      test: (c) => !(c.volRatio >= S2_PARAMS.minVolRatio) },

    { id: 'V3', label: 'already extended past the level',
      test: (c) => !(c.beyondAtr <= S2_PARAMS.maxBeyondAtr) },

    // A range too shallow to project: its measured move is inside the noise
    // the ATR already describes, so "target = range height" means nothing.
    { id: 'V4', label: 'range too shallow to project',
      test: (c) => !c.haveRange || !(c.rangeHeight >= S2_PARAMS.minRangeAtr * c.atr) },
  ],

  // ── BUCKETS — telemetry only (veto-only scenario) ────────────────
  buckets: [
    // ── T1 · structural confirmation (denominator 35) ─────────────
    { id: 'bosAlign', tier: 1, max: 25, sign: 'positive-only',
      score: (c) => {
        const b = c.bos;
        if (!b) return 0;
        return (isLong(c) ? b.bosBull : b.bosBear) ? 25 : 0;
      } },

    // The release bar expanded rather than drifted out — a real break tends
    // to be a wide bar, not a quiet one.
    { id: 'expansionBar', tier: 1, max: 10, sign: 'positive-only',
      score: (c) => (c.atr > 0 && c.barRange >= 1.2 * c.atr) ? 10 : 0 },

    // ── T2 · participation (denominator 30) ───────────────────────
    { id: 'volSurge', tier: 2, max: 20, sign: 'positive-only',
      score: (c) => {
        const v = c.volRatio;
        if (!(v >= S2_PARAMS.minVolRatio)) return 0;   // V2 already vetoed; defensive
        if (v >= 3.0) return 20;
        if (v >= 2.0) return 14;
        return 8;                                       // 1.5–2.0
      } },

    { id: 'momentumClean', tier: 2, max: 10, sign: 'positive-only',
      score: (c) => {
        const m = c.squeeze?.momentumDir;
        return m === (isLong(c) ? 'up' : 'down') ? 10 : 0;
      } },

    // ── T3 · setup quality (denominator 20) ───────────────────────
    // Entering close to the boundary is a better break than entering after
    // it has already travelled — small beyondAtr is good.
    { id: 'entryProximity', tier: 3, max: 12, sign: 'positive-only',
      score: (c) => {
        const x = c.beyondAtr;
        if (!(x >= 0)) return 0;
        if (x <= 0.25) return 12;
        if (x <= 0.5)  return 8;
        if (x <= 1.0)  return 4;
        return 0;                                       // approaching V3
      } },

    // A tighter coil relative to volatility stores a cleaner release. This
    // is the honest stand-in for the missing duration signal: not how LONG
    // it coiled, but how TIGHT the range is against current ATR.
    { id: 'coilTightness', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        if (!(c.atr > 0) || !(c.rangeHeight > 0)) return 0;
        const ratio = c.rangeHeight / c.atr;
        if (ratio <= 2.0) return 8;
        if (ratio <= 4.0) return 4;
        return 0;
      } },
  ],
});

export default S2;
