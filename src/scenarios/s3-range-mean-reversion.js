// ══════════════════════════════════════════════════════════════════
// SCENARIO · S3 — RANGE MEAN REVERSION
//
//   "Inside a balanced range, price at the boundary reverts to value."
//
// The counterpart to S2: S2 trades the boundary BREAKING, S3 trades it
// HOLDING. Highest win rate in the set, smallest R, and — the research
// doc's warning, in bold — the most dangerous failure mode: a 65% WR at
// 0.7R is destroyed by a single un-stopped range break. So S3's whole
// discipline lives in its stop (just beyond the boundary, structural and
// tight) and in the vetoes that refuse to fade a range that is actually
// a trend.
//
// ── Direction comes from the boundary being tested ────────────────
// S1 read its side from a trend, S2 from the squeeze release. S3 reads it
// from WHICH boundary price is pressing: at the lower band it fades UP
// (LONG), at the upper band it fades DOWN (SHORT). bollingerPctB is the
// trigger — 0 = lower band, 1 = upper. Mid-range resolves no direction.
//
// ── Signal model — veto-only, from the outset ─────────────────────
// The third scenario under the precondition S1 established and S2 kept
// (AGENTS.md rule 1): ships veto-only until a decide-*-score run proves a
// gate beats taking every eligible signal. The buckets are telemetry —
// they describe the fade, they do not gate it.
//
// ── Two declared gaps, not faked ──────────────────────────────────
// 1 · "BoS within last N bars" (the doc's range-invalidation veto) needs a
//     bar index detectBoS does not carry — it returns bare booleans (P7,
//     the same limitation that makes S6 unbuildable). So V3 vetoes on the
//     CURRENT-bar directional BoS against the fade instead of an N-bar
//     window: a documented narrowing, not a silent one.
// 2 · The evidence-backed "top-decile quoteVolume" veto (fade illiquid
//     alts, never liquid majors — liquid majors show intraday MOMENTUM) is
//     cross-sectional: it ranks every pair in the live universe against
//     each other. A single-symbol replay cannot compute a universe decile,
//     so it is NOT implemented as a veto here. Instead the pooled run's
//     per-symbol split is the honest stand-in — it surfaces the
//     majors-vs-alts contrast directly, symbol by symbol, for a human to
//     read. See docs/S3-FINDINGS.md when it lands.
// ══════════════════════════════════════════════════════════════════

import { buildScenario } from './contract.js';

// ── Structural parameters ─────────────────────────────────────────
// Veto and trigger geometry, not fitted values. rangeLookback matches the
// BB period (20): the envelope whose boundary pctB measures is the range
// the fade is taken against.
export const S3_PARAMS = Object.freeze({
  rangeLookback:   20,     // bars of consolidation that define the boundary
  pctBLow:         0.05,   // price in the bottom 5% of the BB envelope → fade up
  pctBHigh:        0.95,   // top 5% → fade down
  adxMax:          25,     // V1 — above this the "range" is a trend, don't fade
  minRangeAtr:     1.0,    // V5 — a range shorter than this has no reversion worth taking
  srConfluenceAtr: 0.5,    // bucket — boundary within this ATR of an S/R level is confluent
});

const isLong = (c) => c.dir === 'LONG';

export const S3 = buildScenario({
  id: 's3-range-mean-reversion',
  label: 'Range Mean Reversion',

  // 15m/1h/4h. The research doc's ideal is 5m·15m·1h (intraday reversion);
  // 4h is included in place of 5m for one methodological reason — it is the
  // only timeframe cached across all nine symbols, and the decisive test in
  // this project (S1 → S2) is nine-symbol pooling, not a three-major sample.
  // 4h reversion is a slower object than the doc's intraday one; the run
  // reports per-symbol so that distinction, and the majors-vs-alts split,
  // stay visible.
  timeframes:   ['15m', '1h', '4h'],
  assetClasses: ['crypto_perp', 'us_equity'],

  // HTF muted (a range is a local structure, not an HTF one); only the base
  // series is required.
  requires: ['klines'],
  optional: [],

  tierConfig: {
    // Reversion leans on the oscillator/participation tier, not structure —
    // the structural tier here is boundary quality, weighted below T2.
    structureThreshold: 0.50,
    weights: { high: [0.35, 0.40, 0.25], low: [0.45, 0.35, 0.20] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  },

  gates: null,
  shortDelta: null,
  signalModel: 'veto-only',
  // ── RETIRED — proven a negative edge ──────────────────────────────
  // S3 was built, then measured across a 2×2 of liquidity × timeframe and,
  // finally, put through decide-s3-score.js. Every veto-only baseline is a
  // significant ANTI-edge (best cell illiquid·1h = −0.116), and no gate lifts
  // any population across zero: the reversalCandle score genuinely RANKS
  // (lift CIs exclude zero on the 15m sample) but the fade is too deep in the
  // hole for ranking to rescue it. So S3 ships NOT tradeable — measurable in
  // a backtest, never a live signal. See docs/S3-SCORING-DECISION.md.
  tradeable: false,
  // Both sides fail symmetrically, so no directions allowlist is declared —
  // there is no good side to keep.

  // Direction from the boundary being pressed, via bollingerPctB.
  resolveDirection: (base) => {
    const pctB = base.d?.bollingerPctB;
    if (typeof pctB !== 'number' || !Number.isFinite(pctB)) return null;
    if (pctB <= S3_PARAMS.pctBLow)  return 'LONG';   // lower band → fade up
    if (pctB >= S3_PARAMS.pctBHigh) return 'SHORT';  // upper band → fade down
    return null;                                     // mid-range → no edge
  },

  /**
   * The range whose boundary is being faded is measured over the bars
   * BEFORE the current one, so the testing bar does not widen the range it
   * is supposed to be reverting inside. The reversion TARGET (value) is the
   * volume POC, falling back to the BB mid when the POC is not on the
   * reversion side. Everything a veto or bucket reads is derived here once.
   */
  prepare: (base, dir) => {
    const { d, cfg, tf, regime } = base;
    const long = dir === 'LONG';
    const n = d.highs.length;
    const L = S3_PARAMS.rangeLookback;

    // [n-1-L, n-1) — L bars ending on the bar before the current one.
    let rangeHigh = -Infinity, rangeLow = Infinity;
    const start = Math.max(0, n - 1 - L);
    for (let i = start; i < n - 1; i++) {
      if (d.highs[i] > rangeHigh) rangeHigh = d.highs[i];
      if (d.lows[i]  < rangeLow)  rangeLow  = d.lows[i];
    }
    const haveRange = rangeHigh > -Infinity && rangeLow < Infinity && rangeHigh > rangeLow;
    const rangeHeight = haveRange ? rangeHigh - rangeLow : 0;

    // The boundary being faded, and the target = value.
    const boundary = long ? rangeLow : rangeHigh;
    const pocVal = d.poc?.value;
    const mid = d.bb?.mid;
    const onReversionSide = (t) =>
      Number.isFinite(t) && (long ? t > d.price : t < d.price);
    let target = pocVal;
    if (!onReversionSide(target)) target = onReversionSide(mid) ? mid : null;

    // S/R confluence at the boundary: nearest level on the fade side and its
    // strength (telemetry — a boundary backed by a clustered level is a
    // better fade than one in open space).
    const srSide = long ? (d.sr?.sup ?? []) : (d.sr?.res ?? []);
    let srDist = Infinity, srStrength = 0;
    for (const lvl of srSide) {
      const dd = Math.abs(lvl.price - boundary);
      if (dd < srDist) { srDist = dd; srStrength = lvl.strength ?? 0; }
    }
    const srConfluent = d.atr > 0 && srDist <= S3_PARAMS.srConfluenceAtr * d.atr;

    return {
      d, cfg, tf, dir, regime,
      pctB: d.bollingerPctB, adx: d.adx, atr: d.atr,
      squeeze: d.squeeze, bos: d.bos, stoch: d.stoch, rsi: d.rsi,
      pat: d.pat, vwap: d.vwap,
      rangeHigh, rangeLow, rangeHeight, boundary, target, haveRange,
      srConfluent, srStrength,
    };
  },

  // ── VETOES ───────────────────────────────────────────────────────
  vetoes: [
    // V1 — the market is trending, not ranging. Fading a trend is the
    // dangerous failure mode this scenario exists to avoid.
    { id: 'V1', label: 'trending (adx too high to fade)',
      test: (c) => !(typeof c.adx === 'number' && c.adx <= S3_PARAMS.adxMax) },

    // V2 — a squeeze released this bar: that is a breakout setup (S2's
    // domain), the opposite thesis. Never fade a fresh release.
    { id: 'V2', label: 'squeeze released (breakout, not reversion)',
      test: (c) => !!c.squeeze?.fired },

    // V3 — structure just broke in the direction of the fade's risk: the
    // range floor gave way under a long (or the ceiling under a short).
    // (Current-bar BoS; detectBoS carries no index — see the header gap 1.)
    { id: 'V3', label: 'structure broke against the fade',
      test: (c) => isLong(c) ? !!c.bos?.bosBear : !!c.bos?.bosBull },

    // V4 — volatile regime: range boundaries do not hold in ELEVATED/CHAOS.
    { id: 'V4', label: 'volatile regime (boundaries unreliable)',
      test: (c) => c.regime === 'ELEVATED' || c.regime === 'CHAOS' },

    // V5 — the range is too shallow to revert across: value sits inside the
    // noise the ATR already describes, so there is no move to capture.
    { id: 'V5', label: 'range too shallow to revert',
      test: (c) => !c.haveRange || !(c.rangeHeight >= S3_PARAMS.minRangeAtr * c.atr) },
  ],

  // ── BUCKETS — telemetry only (veto-only scenario) ────────────────
  buckets: [
    // ── T1 · boundary quality (denominator 35) ────────────────────
    // How deep into the band's tail price is trading. pctB has already
    // cleared the trigger threshold to be here; this grades the depth.
    { id: 'boundaryDepth', tier: 1, max: 25, sign: 'positive-only',
      score: (c) => {
        const p = c.pctB;
        if (typeof p !== 'number') return 0;
        const tail = isLong(c) ? p : 1 - p;   // distance into the fade-side tail
        if (tail <= 0.0)  return 25;           // beyond the band entirely
        if (tail <= 0.02) return 18;
        return 10;                             // within [threshold, 0.02]
      } },

    { id: 'srConfluence', tier: 1, max: 10, sign: 'positive-only',
      score: (c) => {
        if (!c.srConfluent) return 0;
        return c.srStrength >= 2 ? 10 : 5;
      } },

    // ── T2 · oscillator turn (denominator 30) ─────────────────────
    { id: 'stochTurn', tier: 2, max: 20, sign: 'positive-only',
      score: (c) => {
        const s = c.stoch;
        if (!s) return 0;
        if (isLong(c)) return s.bullCross ? 20 : s.preBullCross ? 10 : 0;
        return s.bearCross ? 20 : s.preBearCross ? 10 : 0;
      } },

    { id: 'rsiExtreme', tier: 2, max: 10, sign: 'positive-only',
      score: (c) => {
        const r = c.rsi;
        if (typeof r !== 'number') return 0;
        if (isLong(c)) return r <= 25 ? 10 : r <= 35 ? 5 : 0;
        return r >= 75 ? 10 : r >= 65 ? 5 : 0;
      } },

    // ── T3 · setup quality (denominator 20) ───────────────────────
    // A reversal candle printing at the boundary — a pin/engulf into the
    // fade — is the classic confirmation the level is holding.
    { id: 'reversalCandle', tier: 3, max: 12, sign: 'positive-only',
      score: (c) => {
        const pt = c.pat;
        if (!pt) return 0;
        const sideMatches = isLong(c) ? pt.dir === 'bull' : pt.dir === 'bear';
        if (!sideMatches) return 0;
        const w = pt.w ?? 0;
        if (w >= 15) return 12;   // engulf
        if (w >= 10) return 9;    // hammer / shooting star
        return 6;                 // pin bar
      } },

    // Price stretched beyond the VWAP σ-bands is an over-extension the mean
    // is more likely to pull back — the reversion's textbook trigger.
    { id: 'vwapStretch', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        const v = c.vwap;
        if (!v) return 0;
        const price = c.d.price;
        if (isLong(c)) {
          if (price <= v.lower2) return 8;
          if (price <= v.lower1) return 4;
          return 0;
        }
        if (price >= v.upper2) return 8;
        if (price >= v.upper1) return 4;
        return 0;
      } },
  ],
});

export default S3;
