// ══════════════════════════════════════════════════════════════════
// SCENARIO · S10 — TREND BREAKOUT  (Donchian / time-series momentum)
//
//   "A new N-bar high in an uptrend is the trend announcing itself. Go with
//    it, and ride until it breaks."
//
// The plainest member of the winning family. S1–S7 proved the one thing that
// pays on crypto-perp majors is trading WITH momentum (S1 continuation, S2
// breakout); everything that faded it lost. S10 is that finding in its most
// direct form: time-series momentum (Moskowitz–Ooi–Pedersen) implemented as a
// Donchian channel breakout, held on a trailing stop.
//
// ── The A/B against S2, and what it taught ────────────────────────
// S2 breaks a VOLATILITY squeeze; S10 breaks a TREND channel. Same breakout
// family, different trigger. The result is the point: S2 pays (+0.241), S10 is
// only marginal (4h fixed +0.055 [−0.058, 0.166], negative on 1h). A PLAIN
// channel break is not enough — S2's compression PRECONDITION is what makes
// its breakout pay. The edge is in the eligibility FILTER, not "breakout"
// itself, which is the whole S1–S7 lesson restated. Also: the a-priori TRAIL
// exit LOST to a fixed measured-move target here (see run-s10.js).
//
// ── Signal model — veto-only, PARKED ──────────────────────────────
// Contract-native (single instrument, per bar), like S1–S7. Marginal-positive
// on 4h only, not confirmed → tradeable:false (parked, like S6). Buckets
// telemetry. See docs/S10-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import { buildScenario } from './contract.js';

export const S10_PARAMS = Object.freeze({
  channelLookback: 20,     // the Donchian channel: a close beyond the prior N bars' extreme
  minAdx:          20,     // V1 — a breakout inside chop (weak ADX) is noise, not a trend
  maxBeyondAtr:    1.0,     // V2 — already this far past the channel = you missed the break
});

const isLong = (c) => c.dir === 'LONG';

export const S10 = buildScenario({
  id: 's10-trend-breakout',
  label: 'Trend Breakout',

  timeframes:   ['1h', '4h', '1d'],
  assetClasses: ['crypto_perp', 'us_equity'],

  requires: ['klines'],
  optional: [],

  tierConfig: {
    structureThreshold: 0.50,
    weights: { high: [0.45, 0.35, 0.20], low: [0.50, 0.30, 0.20] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  },

  gates: null,
  shortDelta: null,
  signalModel: 'veto-only',
  // PARKED — marginal on 4h (fixed +0.055, CI spans zero; LONG-leaning, SHORT
  // ~0), significant anti-edge on 1h (−0.164). A plain channel breakout does
  // not clear the bar; S2's squeeze-gated breakout is the one that pays. Not a
  // proven loser (S3/S7) — a real momentum lead limited by the naive trigger.
  // Revisit by adding an S2-style precondition filter, not by tuning. See
  // docs/S10-FINDINGS.md.
  tradeable: false,

  // A close beyond the prior-N-bar channel is the break; direction is the
  // side it broke. The trend requirement is a veto, not part of the trigger.
  resolveDirection: (base) => {
    const d = base.d;
    const n = d.highs.length;
    const N = S10_PARAMS.channelLookback;
    if (n < N + 2) return null;
    let hi = -Infinity, lo = Infinity;
    for (let i = n - 1 - N; i < n - 1; i++) {   // prior N bars, excluding the current
      if (d.highs[i] > hi) hi = d.highs[i];
      if (d.lows[i]  < lo) lo = d.lows[i];
    }
    if (d.price > hi) return 'LONG';
    if (d.price < lo) return 'SHORT';
    return null;
  },

  prepare: (base, dir) => {
    const { d, cfg, tf, regime } = base;
    const long = dir === 'LONG';
    const n = d.highs.length;
    const N = S10_PARAMS.channelLookback;

    let hi = -Infinity, lo = Infinity;
    for (let i = n - 1 - N; i < n - 1; i++) {
      if (d.highs[i] > hi) hi = d.highs[i];
      if (d.lows[i]  < lo) lo = d.lows[i];
    }
    const channelHigh = hi, channelLow = lo;
    const channelHeight = hi > lo ? hi - lo : 0;
    const brokenLevel = long ? channelHigh : channelLow;
    const beyondAtr = d.atr > 0
      ? (long ? d.price - channelHigh : channelLow - d.price) / d.atr
      : Infinity;
    const barRange = d.highs[n - 1] - d.lows[n - 1];

    return {
      d, cfg, tf, dir, regime, atr: d.atr,
      adx: d.adx, bullEMA: d.bullEMA, bearEMA: d.bearEMA, aboveE200: d.aboveE200,
      volRatio: d.volRatio, emaVelocity: d.emaVelocity,
      channelHigh, channelLow, channelHeight, brokenLevel, beyondAtr, barRange,
    };
  },

  // ── VETOES ───────────────────────────────────────────────────────
  vetoes: [
    // V1 — no trend behind the break: the EMA stack must align with the break
    // and ADX must show the trend has strength. A channel break in chop is the
    // fade-bait S3/S7 punished.
    { id: 'V1', label: 'breakout without a trend',
      test: (c) => {
        const strong = typeof c.adx === 'number' && c.adx >= S10_PARAMS.minAdx;
        const aligned = isLong(c) ? c.bullEMA : c.bearEMA;
        return !(strong && aligned);
      } },

    // V2 — already extended past the channel: the break happened without us
    // and entering here is chasing (the S2 lesson).
    { id: 'V2', label: 'already extended past the channel',
      test: (c) => !(c.beyondAtr <= S10_PARAMS.maxBeyondAtr) },
  ],

  // ── BUCKETS — telemetry only (veto-only scenario) ────────────────
  buckets: [
    // ── T1 · trend strength (denominator 30) ──────────────────────
    { id: 'trendStrength', tier: 1, max: 20, sign: 'positive-only',
      score: (c) => {
        const a = c.adx;
        if (typeof a !== 'number') return 0;
        if (a >= 40) return 20;
        if (a >= 30) return 14;
        if (a >= S10_PARAMS.minAdx) return 8;
        return 0;
      } },

    // Higher-timeframe agreement: the break sits on the right side of e200.
    { id: 'htfAlign', tier: 1, max: 10, sign: 'positive-only',
      score: (c) => {
        if (c.aboveE200 === null || c.aboveE200 === undefined) return 0;
        return (isLong(c) ? c.aboveE200 : !c.aboveE200) ? 10 : 0;
      } },

    // ── T2 · breakout quality (denominator 25) ────────────────────
    { id: 'expansionBar', tier: 2, max: 15, sign: 'positive-only',
      score: (c) => (c.atr > 0 && c.barRange >= 1.2 * c.atr) ? 15 : 0 },

    { id: 'volSurge', tier: 2, max: 10, sign: 'positive-only',
      score: (c) => {
        const v = c.volRatio;
        if (!(v >= 1.5)) return 0;
        if (v >= 2.5) return 10;
        if (v >= 2.0) return 6;
        return 3;
      } },

    // ── T3 · entry location (denominator 20) ──────────────────────
    // Entering close to the channel is a better break than chasing one that
    // has already travelled.
    { id: 'entryProximity', tier: 3, max: 12, sign: 'positive-only',
      score: (c) => {
        const x = c.beyondAtr;
        if (!(x >= 0)) return 0;
        if (x <= 0.25) return 12;
        if (x <= 0.5)  return 8;
        if (x <= 1.0)  return 4;
        return 0;
      } },

    { id: 'momentum', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        const s = c.emaVelocity?.e21slope;
        if (typeof s !== 'number') return 0;
        return (isLong(c) ? s > 0 : s < 0) ? 8 : 0;
      } },
  ],
});

export default S10;
