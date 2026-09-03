// ══════════════════════════════════════════════════════════════════
// SCENARIO · S5 — POSITIONING UNWIND
//
//   "When one side is crowded — paying to hold its position — the crowd
//    becomes the fuel. Fade the crowded side into the unwind."
//
// The doc's most differentiated edge and its most honest one: the DOCUMENTED
// funding edge is delta-neutral carry (a different trade); directional fading
// of crowded positioning is a mechanism argument, not a replicated result.
// So this ships to let the backtest speak, sized as a hypothesis.
//
// ── Direction is the crowd, inverted ──────────────────────────────
// Positive funding = longs pay shorts = longs crowded → fade SHORT. Negative
// funding = shorts crowded → fade LONG. Funding is the ONE positioning input
// with multi-year history (fapi/v1/fundingRate); it settles every 8h.
//
// ── Signal model — veto-only, from the outset ─────────────────────
// Fifth scenario under the precondition (AGENTS.md rule 1). Funding is
// promoted from post-blend modifier to a PRIMARY scored tier input (the
// doc's architectural note #1), but the buckets remain telemetry until a
// decide-*-score run earns a gate.
//
// ── Null must DISABLE, not degrade (the doc's note #2) ─────────────
// A positioning scenario without positioning data is not a weaker signal —
// it is NO signal. So funding === null hard-fails at direction resolution
// (⇒ NO_DIRECTION, no trade), and the runner skips any symbol with no
// funding cache. This is the one scenario that must not "best-effort" a null.
//
// ── Declared data gaps (no multi-year history / live-only) ────────
// Open interest, long/short ratio, liquidityPressure (needs OI+LS+funding),
// and live liquidation prints all retain ≤ ~30 days or are WS-only, so they
// cannot enter a historical backtest. S5 here tests the FUNDING-DRIVEN
// SUBSET of the thesis — a real limitation, declared, not faked. See
// docs/S5-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import { buildScenario } from './contract.js';

export const S5_PARAMS = Object.freeze({
  minFundingAbs:     0.0004,  // V1 — |funding| below 0.04%/8h is not crowded (baseline ≈ 0.01%)
  extremeFundingAbs: 0.0010,  // 0.10%/8h — strongly crowded (bucket tiering)
  rangeLookback:     20,      // the crowd's extreme (stop) and the mean target
  trendAdx:          25,      // V2 — do not fade into a strong trend in the crowd's favour
});

const isLong = (c) => c.dir === 'LONG';

export const S5 = buildScenario({
  id: 's5-positioning-unwind',
  label: 'Positioning Unwind',

  // 1h·4h per the doc — a low-frequency, positioning-driven trade. Funding
  // settles every 8h, so it is roughly static across a handful of bars; a
  // sub-hourly S5 would just re-fire the same funding regime.
  timeframes:   ['1h', '4h'],
  assetClasses: ['crypto_perp'],   // perps only — funding is a perp construct

  requires: ['klines'],
  optional: [],

  tierConfig: {
    // Funding is the driver (T1); order-flow confirmation and over-extension
    // are T2/T3. This is the doc's note #1 — funding INSIDE the scored tiers,
    // not a flat post-blend modifier.
    structureThreshold: 0.50,
    weights: { high: [0.45, 0.35, 0.20], low: [0.50, 0.30, 0.20] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  },

  gates: null,
  shortDelta: null,
  signalModel: 'veto-only',
  // ── PARKED — untestable in its real form, and the testable subset fails ──
  // S5's real signal is the funding+OI+LS+liquidation confluence, but OI/LS
  // retain ≤~30 days and liquidations are WS-only, so only the FUNDING subset
  // is backtestable — and it shows no edge (1h nine-major −0.146 [−0.269,
  // −0.011], a significant anti-edge; WR ~21% vs a predicted 50–60%; the 4h
  // LONG +0.32 was n=41 noise that inverted to −0.241 on 1h). Shipping live
  // off funding alone would trade a demonstrated negative, so tradeable:false.
  // Distinct from S3 (proven loser) and S4 (strong lead, n-limited): S5 is
  // UNTESTABLE in full — its real evaluation is a live/forward test with the
  // PE's positioning feeds. See docs/S5-FINDINGS.md.
  tradeable: false,

  // Direction = the crowd, inverted. Funding null ⇒ no positioning data ⇒ no
  // signal (the doc's note #2 — null disables, it does not degrade).
  resolveDirection: (base) => {
    const f = base.funding;
    if (f === null || f === undefined || !Number.isFinite(f)) return null;
    return f > 0 ? 'SHORT' : f < 0 ? 'LONG' : null;   // longs crowded → SHORT
  },

  prepare: (base, dir) => {
    const { d, cfg, tf, regime, funding } = base;
    const long = dir === 'LONG';
    const n = d.highs.length;
    const L = S5_PARAMS.rangeLookback;
    const start = Math.max(0, n - 1 - L);

    // The crowd's extreme (for the stop) and the mean (for the target).
    let recentHigh = -Infinity, recentLow = Infinity;
    for (let i = start; i < n; i++) {
      if (d.highs[i] > recentHigh) recentHigh = d.highs[i];
      if (d.lows[i]  < recentLow)  recentLow  = d.lows[i];
    }

    // Mean target = value the unwind reverts toward: POC, else BB mid, else
    // e50 — whichever is on the reversion side of price.
    const onReversionSide = (t) => Number.isFinite(t) && (long ? t > d.price : t < d.price);
    let target = null;
    for (const cand of [d.poc?.value, d.bb?.mid, d.e50]) {
      if (onReversionSide(cand)) { target = cand; break; }
    }

    return {
      d, cfg, tf, dir, regime,
      funding, absFunding: Math.abs(funding ?? 0),
      atr: d.atr, adx: d.adx, rsi: d.rsi,
      bullEMA: d.bullEMA, bearEMA: d.bearEMA,
      cvd: d.cvd, bollingerPctB: d.bollingerPctB,
      recentHigh, recentLow, target,
    };
  },

  // ── VETOES ───────────────────────────────────────────────────────
  vetoes: [
    // V1 — funding is not extreme: no crowd, no fuel. (The doc's core veto.)
    { id: 'V1', label: 'funding not extreme',
      test: (c) => !(c.absFunding >= S5_PARAMS.minFundingAbs) },

    // V2 — a strong trend in the CROWD's favour: the crowd is winning, and
    // fading into that strength is how a positioning trade gets run over.
    // (Backtestable stand-in for the doc's "OI falling" veto, which needs OI
    // history that does not exist — see the header.)
    { id: 'V2', label: 'strong trend in the crowd’s favour',
      test: (c) => {
        const trending = typeof c.adx === 'number' && c.adx > S5_PARAMS.trendAdx;
        if (!trending) return false;
        // crowded longs (we're SHORT) + price trending UP = fade into strength
        return isLong(c) ? c.bearEMA : c.bullEMA;
      } },
  ],

  // ── BUCKETS — telemetry only (veto-only scenario) ────────────────
  buckets: [
    // ── T1 · the driver: funding magnitude (denominator 30) ───────
    // Funding promoted to a primary scored input (doc note #1).
    { id: 'fundingMagnitude', tier: 1, max: 30, sign: 'positive-only',
      score: (c) => {
        const a = c.absFunding;
        if (!(a >= S5_PARAMS.minFundingAbs)) return 0;   // V1 already vetoed; defensive
        if (a >= S5_PARAMS.extremeFundingAbs * 2) return 30;   // ≥0.20%
        if (a >= S5_PARAMS.extremeFundingAbs)     return 22;   // ≥0.10%
        return 12;                                             // 0.04–0.10%
      } },

    // ── T2 · order-flow confirmation (denominator 25) ─────────────
    // Aggregated delta already pushing AGAINST the crowd = the unwind
    // starting. For a SHORT (crowded longs) that is a bearish CVD tilt.
    { id: 'cvdConfirm', tier: 2, max: 15, sign: 'positive-only',
      score: (c) => {
        const cv = c.cvd;
        if (!cv) return 0;
        if (isLong(c)) return cv.cvdDivBull ? 15 : cv.cvdDir === 'up' ? 8 : 0;
        return cv.cvdDivBear ? 15 : cv.cvdDir === 'down' ? 8 : 0;
      } },

    // Over-extension: the crowd has pushed price to a band edge, so the
    // reversion has room. pctB high = stretched up (good for a SHORT fade).
    { id: 'overExtension', tier: 2, max: 10, sign: 'positive-only',
      score: (c) => {
        const p = c.bollingerPctB;
        if (typeof p !== 'number') return 0;
        const stretch = isLong(c) ? (1 - p) : p;   // into the fade-side band
        if (stretch >= 0.95) return 10;
        if (stretch >= 0.85) return 6;
        return 0;
      } },

    // ── T3 · reversion setup (denominator 18) ─────────────────────
    { id: 'rsiExtreme', tier: 3, max: 10, sign: 'positive-only',
      score: (c) => {
        const r = c.rsi;
        if (typeof r !== 'number') return 0;
        if (isLong(c)) return r <= 25 ? 10 : r <= 35 ? 5 : 0;
        return r >= 75 ? 10 : r >= 65 ? 5 : 0;
      } },

    // A stall against the crowd: the reversion side of the BB with momentum
    // fading. Uses cvdDir opposing the crowd as a light confirmation.
    { id: 'stallConfirm', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        const cv = c.cvd;
        if (!cv) return 0;
        return (isLong(c) ? cv.cvdDir !== 'down' : cv.cvdDir !== 'up') ? 8 : 0;
      } },
  ],
});

export default S5;
