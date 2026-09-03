// ══════════════════════════════════════════════════════════════════
// SCENARIO · S4 — LIQUIDITY SWEEP REVERSAL
//
//   "Resting stops at equal highs/lows get taken. If price immediately
//    reclaims the level, the sweep was liquidity collection — not a break."
//
// This is the scenario the research doc built the whole engine toward: it
// finally puts `absorption` to work. At 18 raw points absorption is the
// single highest-weighted detector, and in the old universal blend it was
// drowned by 19 other inputs. Absorption AT a swept level is exactly the
// institutional-footprint signal it was written to catch.
//
// ── Direction comes from which side was swept ─────────────────────
// A sweep of the LOW (stops below equal lows taken) that reclaims → the
// grab was of sellers' liquidity, the reversal is UP → LONG. A sweep of the
// HIGH that reclaims → SHORT. No sweep-and-reclaim this bar → no direction.
//
// ── Signal model — veto-only, from the outset ─────────────────────
// The fourth scenario under the precondition (AGENTS.md rule 1): ships
// veto-only until a decide-*-score run proves a gate. Buckets are telemetry.
//
// ── Two declared gaps, not faked ──────────────────────────────────
// 1 · The doc's live `forceOrder` (WebSocket liquidation-cluster) signal is
//     live-only — there is no liquidation feed in a kline backtest. It is
//     NOT implemented; the volume-spike veto (V1) is the backtestable proxy
//     for "stops were actually run here."
// 2 · "Equal-level clusters (PE Family 2)" are read from `sr` (findSR),
//     whose clusters already carry a `strength` = touch count. strength ≥ 2
//     IS "equal highs/lows." A bespoke equal-level detector would duplicate
//     findSR; the sweep detector below uses sr as the level source and keeps
//     strength as telemetry.
// ══════════════════════════════════════════════════════════════════

import { buildScenario } from './contract.js';

export const S4_PARAMS = Object.freeze({
  reclaimBars:    3,     // the sweep wick must sit within this many recent bars
  minReclaimAtr:  0.05,  // the close must reclaim the level by at least this (else no reclaim)
  maxSweepAtr:    1.5,   // V2 — a wick this far past the level is a break, not a grab
  minVolRatio:    1.5,   // V1 — stops running is a volume event; a quiet sweep is noise
  levelLookback:  40,    // window for the opposite-liquidity target
});

const isLong = (c) => c.dir === 'LONG';

/**
 * detectSweepReclaim(d, P) → { dir, level, strength, sweepExtreme,
 *                              sweepDepthAtr, reclaimMarginAtr } | null
 *
 * A recent wick pierced an S/R level (the equal-level liquidity pool) and the
 * current bar has closed back on the origin side of it. LONG when a support
 * was swept-and-reclaimed, SHORT when a resistance was. Returns the nearest
 * qualifying level to price (the one a reclaim actually turns from). The
 * depth/margin are returned but NOT gated here — the vetoes read them, so a
 * too-deep sweep is a distinct, reported outcome, not a silent non-signal.
 */
export function detectSweepReclaim(d, P = S4_PARAMS) {
  const n = d.lows?.length ?? 0;
  const price = d.price, atr = d.atr;
  if (!(atr > 0) || n < 5) return null;

  const w = Math.min(P.reclaimBars, n - 1);
  let recentLow = Infinity, recentHigh = -Infinity;
  for (let i = n - w; i < n; i++) {
    if (d.lows[i]  < recentLow)  recentLow  = d.lows[i];
    if (d.highs[i] > recentHigh) recentHigh = d.highs[i];
  }

  // LONG — a support (below price) was wicked and reclaimed. Nearest first.
  const sup = (d.sr?.sup ?? []).slice().sort((a, b) => b.price - a.price);
  for (const L of sup) {
    if (recentLow < L.price && price - L.price >= P.minReclaimAtr * atr) {
      return {
        dir: 'LONG', level: L.price, strength: L.strength ?? 0, sweepExtreme: recentLow,
        sweepDepthAtr: (L.price - recentLow) / atr, reclaimMarginAtr: (price - L.price) / atr,
      };
    }
  }
  // SHORT — a resistance (above price) was wicked and reclaimed. Nearest first.
  const res = (d.sr?.res ?? []).slice().sort((a, b) => a.price - b.price);
  for (const R of res) {
    if (recentHigh > R.price && R.price - price >= P.minReclaimAtr * atr) {
      return {
        dir: 'SHORT', level: R.price, strength: R.strength ?? 0, sweepExtreme: recentHigh,
        sweepDepthAtr: (recentHigh - R.price) / atr, reclaimMarginAtr: (R.price - price) / atr,
      };
    }
  }
  return null;
}

export const S4 = buildScenario({
  id: 's4-liquidity-sweep',
  label: 'Liquidity Sweep Reversal',

  // 5m·15m·1h per the doc — an intraday, order-flow scenario. This is also
  // where `absorption` is supposed to fire: it is known too tight on 4h/1d
  // (fires 0 there), which is fine because S4 does not run there.
  timeframes:   ['5m', '15m', '1h'],
  assetClasses: ['crypto_perp', 'us_equity'],

  requires: ['klines'],
  optional: [],

  tierConfig: {
    // Order-flow tiers: the structural shift (CHoCH) and participation
    // (absorption + volume) carry the read; setup is confirmation.
    structureThreshold: 0.50,
    weights: { high: [0.35, 0.45, 0.20], low: [0.45, 0.35, 0.20] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  },

  gates: null,
  shortDelta: null,
  signalModel: 'veto-only',
  // ── PARKED — not tradeable, but not retired-as-loser either ────────
  // Taken flat, S4 is a negative edge (1h nine-major −0.213). Its SCORE is
  // the strongest ranker in the project (order-flow ρ≈+0.20) and a gate
  // reliably BEATS the veto-only baseline — the score-then-gate mechanism
  // working for the first time — but decide-s4-score.js shows no gate clears
  // the tradeable bar on nine liquid majors (best gated −0.121; the +0.17 on
  // three majors was small-sample flatter). So it must not emit live signals
  // as it stands (tradeable:false → RETIRED state). This is DISTINCT from S3:
  // S3 is a proven loser; S4 is a strong research lead whose limit is the
  // negative baseline, not the score — revisit via GEOMETRY (reclaim
  // entry/target) or out-of-sample, not via more scoring. See
  // docs/S4-FINDINGS.md.
  tradeable: false,
  // Both sides trade: a sweep runs either pool. If a run shows one side dead,
  // THAT is when a directions allowlist gets declared — from evidence.

  resolveDirection: (base) => detectSweepReclaim(base.d, S4_PARAMS)?.dir ?? null,

  /**
   * The sweep context is recomputed here (resolveDirection only needed the
   * side) and the opposite-liquidity target is derived: for a LONG that
   * reclaimed a swept low, the natural objective is the resistance / swing
   * high on the other side of the range, where the next pool sits.
   */
  prepare: (base, dir) => {
    const { d, cfg, tf, regime } = base;
    const sweep = detectSweepReclaim(d, S4_PARAMS) ?? {};
    const long = dir === 'LONG';
    const n = d.highs.length;
    const L = S4_PARAMS.levelLookback;
    const start = Math.max(0, n - 1 - L);

    // Opposite-liquidity target: nearest S/R on the far side, else the recent
    // opposite extreme over the lookback.
    let target = null;
    if (long) {
      const above = (d.sr?.res ?? []).filter(r => r.price > d.price).sort((a, b) => a.price - b.price);
      target = above[0]?.price ?? null;
      if (!Number.isFinite(target)) {
        let hi = -Infinity;
        for (let i = start; i < n - 1; i++) if (d.highs[i] > hi) hi = d.highs[i];
        target = hi > d.price ? hi : null;
      }
    } else {
      const below = (d.sr?.sup ?? []).filter(s => s.price < d.price).sort((a, b) => b.price - a.price);
      target = below[0]?.price ?? null;
      if (!Number.isFinite(target)) {
        let lo = Infinity;
        for (let i = start; i < n - 1; i++) if (d.lows[i] < lo) lo = d.lows[i];
        target = lo < d.price ? lo : null;
      }
    }

    return {
      d, cfg, tf, dir, regime, atr: d.atr,
      level: sweep.level, sweepExtreme: sweep.sweepExtreme,
      sweepDepthAtr: sweep.sweepDepthAtr, reclaimMarginAtr: sweep.reclaimMarginAtr,
      strength: sweep.strength ?? 0,
      volRatio: d.volRatio, choch: d.choch, absorption: d.absorption,
      cvd: d.cvd, fvg: d.fvg,
      target,
    };
  },

  // ── VETOES ───────────────────────────────────────────────────────
  // The trigger itself — "no reclaim within N bars" — is enforced at
  // resolveDirection (no sweep-reclaim ⇒ no direction ⇒ NO_DIRECTION), so it
  // does not repeat here. These are the two quality gates.
  vetoes: [
    // V1 — the doc's volume veto. Stops actually running is a volume event;
    // a sweep on quiet tape is just a wick, and the "reclaim" means nothing.
    { id: 'V1', label: 'sweep on no volume',
      test: (c) => !(c.volRatio >= S4_PARAMS.minVolRatio) },

    // V2 — the wick travelled too far past the level before reclaiming: that
    // is a volatility break that happened to snap back, not a controlled
    // liquidity grab, and its reclaim is not to be trusted.
    { id: 'V2', label: 'sweep too deep to be a grab',
      test: (c) => !(c.sweepDepthAtr <= S4_PARAMS.maxSweepAtr) },
  ],

  // ── BUCKETS — telemetry only (veto-only scenario) ────────────────
  buckets: [
    // ── T1 · structural shift (denominator 30) ────────────────────
    // A CHoCH in the reversal direction after the sweep is the structural
    // confirmation that the grab flipped the near-term trend.
    { id: 'chochConfirm', tier: 1, max: 20, sign: 'positive-only',
      score: (c) => {
        const ch = c.choch;
        if (!ch) return 0;
        return (isLong(c) ? ch.chochBull : ch.chochBear) ? 20 : 0;
      } },

    // Equal-level quality: a level touched many times holds more stops.
    { id: 'levelStrength', tier: 1, max: 10, sign: 'positive-only',
      score: (c) => {
        const s = c.strength;
        if (s >= 3) return 10;
        if (s >= 2) return 6;
        return 3;                                  // a single-touch level still swept
      } },

    // ── T2 · order-flow participation (denominator 30) ────────────
    // THE bucket S4 exists for: absorption at the swept level.
    { id: 'absorptionAtLevel', tier: 2, max: 20, sign: 'positive-only',
      score: (c) => {
        const a = c.absorption;
        if (!a) return 0;
        return (isLong(c) ? a.absorptionBull : a.absorptionBear) ? 20 : 0;
      } },

    { id: 'volSurge', tier: 2, max: 10, sign: 'positive-only',
      score: (c) => {
        const v = c.volRatio;
        if (!(v >= S4_PARAMS.minVolRatio)) return 0;  // V1 already vetoed; defensive
        if (v >= 3.0) return 10;
        if (v >= 2.0) return 6;
        return 3;                                     // 1.5–2.0
      } },

    // ── T3 · setup confirmation (denominator 20) ──────────────────
    // CVD divergence on the sweep: price made the new extreme, aggregated
    // delta did not — the sweep was absorbed, not driven.
    { id: 'cvdDivergence', tier: 3, max: 12, sign: 'positive-only',
      score: (c) => {
        const cv = c.cvd;
        if (!cv) return 0;
        return (isLong(c) ? cv.cvdDivBull : cv.cvdDivBear) ? 12 : 0;
      } },

    // A fresh FVG in the reversal direction — the reclaim impulse left an
    // imbalance, a footprint of a fast, one-sided move off the level.
    { id: 'reclaimFVG', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        const f = c.fvg;
        if (!f) return 0;
        const side = isLong(c) ? (f.bullFVGs ?? []) : (f.bearFVGs ?? []);
        return side.some(g => g.age <= S4_PARAMS.reclaimBars + 1) ? 8 : 0;
      } },
  ],
});

export default S4;
