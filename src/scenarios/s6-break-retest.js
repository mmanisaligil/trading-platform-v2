// ══════════════════════════════════════════════════════════════════
// SCENARIO · S6 — STRUCTURE BREAK & RETEST
//
//   "A level that breaks with conviction flips polarity. The retest of the
//    flipped level is a low-risk entry — invalidation is one level away."
//
// Best risk geometry in the set: you enter AT the reclaimed level, so the
// stop is a fraction of an ATR beyond it and the target is the next structure.
//
// ── The doc said this was unbuildable — it is not ─────────────────
// The research doc flags S6 as blocked on a new engine primitive: detectBoS
// / detectCHoCH return bare booleans with no bar-age, so you cannot tell a
// break two bars old from one eighty bars old. TRUE — of the ENGINE's BoS.
// But S6 does not need the engine's BoS: like S4's detectSweepReclaim, it
// computes its OWN bar-indexed structure from d's OHLC arrays, entirely in
// the scenario layer. No engine change, golden master untouched. The
// "required new engine work" turns out to be a scenario-layer primitive —
// the same move S2/S3/S4 already made.
//
// ── Direction is the break, retested ──────────────────────────────
// A swing HIGH broken up, then retested from above and held → LONG (flipped
// resistance is now support). A swing LOW broken down and retested → SHORT.
//
// ── Signal model — veto-only, from the outset ─────────────────────
// Sixth scenario under the precondition (AGENTS.md rule 1). Buckets telemetry.
// ══════════════════════════════════════════════════════════════════

import { buildScenario } from './contract.js';

export const S6_PARAMS = Object.freeze({
  pivotK:         2,      // a pivot high/low is the extreme of ±this many bars
  lookback:       40,     // bars searched for the broken swing
  maxBreakBars:   12,     // V1 — a break older than this is stale, its retest weak
  retestTolAtr:   0.25,   // the retest must come within this ATR of the flipped level
  minBreakAtr:    0.10,   // the break must clear the level by at least this (conviction)
  minVolRatio:    1.5,    // V3 — a break on no volume is not conviction
});

const isLong = (c) => c.dir === 'LONG';

/**
 * detectBreakRetest(d, P) → { dir, level, breakBar, ageBars, brokenAtr,
 *                             failedOnce } | null
 *
 * Scenario-layer structure primitive (the engine's BoS carries no bar-age).
 * Finds the most recent swing that a later bar CLOSED through (the break) and
 * whose flipped level the CURRENT bar is retesting. `failedOnce` is reported,
 * not gated (a veto reads it), so a spent retest is a distinct outcome.
 */
export function detectBreakRetest(d, P = S6_PARAMS) {
  const n = d.closes?.length ?? 0;
  const atr = d.atr;
  if (!(atr > 0) || n < P.pivotK * 2 + 4) return null;

  const K = P.pivotK;
  const start = Math.max(K, n - 1 - P.lookback);

  const isPivotHigh = (i) => {
    for (let j = i - K; j <= i + K; j++) if (j !== i && d.highs[j] >= d.highs[i]) return false;
    return true;
  };
  const isPivotLow = (i) => {
    for (let j = i - K; j <= i + K; j++) if (j !== i && d.lows[j] <= d.lows[i]) return false;
    return true;
  };

  const price = d.price;
  const tol = P.retestTolAtr * atr;

  // Search recent pivots, most recent first, for a break-then-retest.
  for (let p = n - 1 - K - 1; p >= start; p--) {
    // ── BULL: a pivot high broken UP, retested from above, holding ──
    if (isPivotHigh(p)) {
      const level = d.highs[p];
      // first bar after the pivot that closed above the level by conviction
      let breakBar = -1;
      for (let b = p + K + 1; b < n; b++) {
        if (d.closes[b] > level + P.minBreakAtr * atr) { breakBar = b; break; }
      }
      if (breakBar !== -1 && (n - 1 - breakBar) <= P.maxBreakBars) {
        // retest: current bar dipped to within tol of the level and held above it
        const retesting = d.lows[n - 1] <= level + tol && price > level;
        if (retesting) {
          // failed once: any bar between the break and now closed back below
          let failedOnce = false;
          for (let b = breakBar + 1; b < n - 1; b++) if (d.closes[b] < level) { failedOnce = true; break; }
          return { dir: 'LONG', level, breakBar, ageBars: n - 1 - breakBar,
                   brokenAtr: (d.closes[breakBar] - level) / atr, failedOnce };
        }
      }
    }
    // ── BEAR: a pivot low broken DOWN, retested from below, holding ──
    if (isPivotLow(p)) {
      const level = d.lows[p];
      let breakBar = -1;
      for (let b = p + K + 1; b < n; b++) {
        if (d.closes[b] < level - P.minBreakAtr * atr) { breakBar = b; break; }
      }
      if (breakBar !== -1 && (n - 1 - breakBar) <= P.maxBreakBars) {
        const retesting = d.highs[n - 1] >= level - tol && price < level;
        if (retesting) {
          let failedOnce = false;
          for (let b = breakBar + 1; b < n - 1; b++) if (d.closes[b] > level) { failedOnce = true; break; }
          return { dir: 'SHORT', level, breakBar, ageBars: n - 1 - breakBar,
                   brokenAtr: (level - d.closes[breakBar]) / atr, failedOnce };
        }
      }
    }
  }
  return null;
}

export const S6 = buildScenario({
  id: 's6-break-retest',
  label: 'Structure Break & Retest',

  timeframes:   ['15m', '1h', '4h'],
  assetClasses: ['crypto_perp', 'us_equity'],

  requires: ['klines'],
  optional: [],

  tierConfig: {
    structureThreshold: 0.50,
    weights: { high: [0.45, 0.30, 0.25], low: [0.50, 0.30, 0.20] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  },

  gates: null,
  shortDelta: null,
  signalModel: 'veto-only',
  // ── PARKED — a real lead, not a confirmed edge ────────────────────
  // The closest any new scenario has come: 4h nine-major +0.074 [−0.001,
  // 0.152] — positive, two-sided, outlier-free — but the CI's lower bound is
  // AT zero (it does not exclude zero, the bar S1/S2 clear), and 1h reverses
  // to a significant anti-edge (−0.097 [−0.132, −0.059]). A veto-only S6 across
  // its declared timeframes would be net negative, so tradeable:false. Distinct
  // from S3/S7 (proven losers): S6-4h is positive-leaning and robust — an
  // out-of-sample test on 4h would settle it. See docs/S6-FINDINGS.md.
  tradeable: false,

  resolveDirection: (base) => detectBreakRetest(base.d, S6_PARAMS)?.dir ?? null,

  prepare: (base, dir) => {
    const { d, cfg, tf, regime } = base;
    const br = detectBreakRetest(d, S6_PARAMS) ?? {};
    const long = dir === 'LONG';
    const n = d.highs.length;
    const L = S6_PARAMS.lookback;
    const start = Math.max(0, n - 1 - L);

    // Target = the measured move: the pre-break consolidation range projected
    // from the flipped level (the classic break-retest objective). The recent
    // swing extreme sits just beyond the break and is too close to be a
    // target; the range height is the move the structure implies.
    let target = null;
    if (Number.isFinite(br.level)) {
      let hi = -Infinity, lo = Infinity;
      for (let i = start; i < n - 1; i++) {
        if (d.highs[i] > hi) hi = d.highs[i];
        if (d.lows[i]  < lo) lo = d.lows[i];
      }
      // Measured move = the consolidation DEPTH (level to the far side of the
      // pre-break range) projected from the flipped level. For a long, that
      // is level → range floor; for a short, range ceiling → level.
      const depth = long ? br.level - lo : hi - br.level;
      if (depth > 0) {
        target = long ? br.level + depth : br.level - depth;
        if (long ? !(target > d.price) : !(target < d.price)) target = null;
      }
    }

    return {
      d, cfg, tf, dir, regime, atr: d.atr,
      level: br.level, ageBars: br.ageBars, brokenAtr: br.brokenAtr, failedOnce: br.failedOnce,
      volRatio: d.volRatio, fvg: d.fvg, premDisc: d.premDisc, absorption: d.absorption,
      target,
    };
  },

  // ── VETOES ───────────────────────────────────────────────────────
  vetoes: [
    // V1 — the break is stale: an old break's retest has lost its edge.
    { id: 'V1', label: 'break too old',
      test: (c) => !(typeof c.ageBars === 'number' && c.ageBars <= S6_PARAMS.maxBreakBars) },

    // V2 — the retest already failed once (price closed back through the
    // level after the break): the flip did not hold, so this is not a clean
    // retest but a level in contention.
    { id: 'V2', label: 'retest already failed once',
      test: (c) => c.failedOnce === true },

    // V3 — a break on no volume is not conviction, and a conviction break is
    // the whole premise.
    { id: 'V3', label: 'break on no volume',
      test: (c) => !(c.volRatio >= S6_PARAMS.minVolRatio) },
  ],

  // ── BUCKETS — telemetry only (veto-only scenario) ────────────────
  buckets: [
    // ── T1 · break quality (denominator 30) ───────────────────────
    { id: 'breakConviction', tier: 1, max: 20, sign: 'positive-only',
      score: (c) => {
        const b = c.brokenAtr;
        if (!(b >= 0)) return 0;
        if (b >= 1.0) return 20;
        if (b >= 0.5) return 14;
        return 8;
      } },

    // A fresh break retests cleaner than one that has drifted.
    { id: 'freshness', tier: 1, max: 10, sign: 'positive-only',
      score: (c) => {
        const a = c.ageBars;
        if (!(a >= 0)) return 0;
        if (a <= 3) return 10;
        if (a <= 6) return 6;
        return 3;
      } },

    // ── T2 · confluence at the retest (denominator 25) ────────────
    // An FVG left by the break, sitting at the retest, is the imbalance the
    // retest fills — a textbook confluence.
    { id: 'fvgConfluence', tier: 2, max: 15, sign: 'positive-only',
      score: (c) => {
        const f = c.fvg;
        if (!f) return 0;
        const side = isLong(c) ? (f.bullFVGs ?? []) : (f.bearFVGs ?? []);
        return side.length ? 15 : 0;
      } },

    { id: 'absorptionAtRetest', tier: 2, max: 10, sign: 'positive-only',
      score: (c) => {
        const a = c.absorption;
        if (!a) return 0;
        return (isLong(c) ? a.absorptionBull : a.absorptionBear) ? 10 : 0;
      } },

    // ── T3 · location (denominator 18) ────────────────────────────
    { id: 'premDiscLocation', tier: 3, max: 10, sign: 'positive-only',
      score: (c) => {
        const pd = c.premDisc;
        if (!pd) return 0;
        // buy the retest in discount, sell it in premium
        return (isLong(c) ? pd.inDiscount : pd.inPremium) ? 10 : 0;
      } },

    { id: 'volumeConviction', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        const v = c.volRatio;
        if (!(v >= S6_PARAMS.minVolRatio)) return 0;
        if (v >= 2.5) return 8;
        if (v >= 2.0) return 5;
        return 2;
      } },
  ],
});

export default S6;
