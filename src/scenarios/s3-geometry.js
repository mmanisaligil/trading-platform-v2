// ══════════════════════════════════════════════════════════════════
// SCENARIO · S3 — TRADE GEOMETRY  (range mean reversion)
//
// S3 is the mirror of S2's geometry. S2 entered on the break with a tight
// stop at the level and a large measured-move target. S3 enters AT the
// boundary and fades back toward value, so:
//
//   stop   = just BEYOND the boundary being faded (buffered by ATR). Price
//            closing through the range edge is the fade being wrong — and
//            because you entered as price PIERCED the boundary, the stop
//            sits beyond the tested extreme itself, not the prior range
//            edge, so a marginal new extreme does not pre-empt the trade.
//   target = value: the volume POC (falling back to the BB mid), the magnet
//            a balanced range reverts toward. One target, no partial — a
//            reversion is a binary on the boundary holding.
//   entry  = market as price tests the boundary (taker) OR a passive limit
//            rested AT the boundary for a retest (maker). zone.anchor is the
//            boundary, which rests below market on a long (above on a short)
//            and so is passive by construction.
//
// ── Why the reward floor is lower here ────────────────────────────
// S1 and S2 require ≥ 1.5R because their edge is in the tail. S3's edge is
// the OPPOSITE shape — a high hit-rate on a small, bounded move — so a
// 1.5R floor would reject the scenario's own nature. MIN_REWARD_R is 1.0:
// enough that costs and variance are covered, not so much that only the
// rare range-spanning reversion survives. This is a scenario-design choice,
// declared, not a fitted threshold. The risk FLOOR is not set here: an entry
// too close to its own stop is dangerous in every scenario, and a fade at a
// boundary can sit very close to it, so the simulator enforces one floor for
// all of them (`minRiskAtr` in tools/harness/simulator.js).
//
// Every buffer is in ATR, never percent (research doc 7.3).
// ══════════════════════════════════════════════════════════════════

// Buffer beyond the faded boundary, in ATR. A fade's stop sits a touch
// wider than a trend/break stop (0.25 vs 0.15): you are entering into an
// active test of the level, where a marginal wick past it is expected
// noise, and a stop resting exactly on the extreme is taken by it.
export const SL_BUFFER_ATR = 0.25;

// Reversion is a high-WR / low-R shape — see the header. A fade risking 1
// to make less than 1.0 is not worth its costs, but demanding 1.5 (S1/S2's
// floor) would refuse the scenario itself.
export const MIN_REWARD_R = 1.0;

// No risk floor here. A fill a few basis points from its own invalidation
// amplifies per-R loss past what costs can survive, and the simulator refuses
// it for every scenario (`minRiskAtr` in tools/harness/simulator.js).

/**
 * s3Geometry(ctx, cfg) → geo | null
 *
 * ctx is the prepared S3 context (dir, rangeHigh, rangeLow, rangeHeight,
 * boundary, target, d…). Returns null when the geometry cannot be built —
 * no range, no value target on the reversion side, or a stop that would sit
 * on the wrong side of price. A fade whose stop or target cannot be placed
 * sensibly must not be simulated as though it could.
 */
export function s3Geometry(ctx, cfg) {
  const { d, dir, rangeHigh, rangeLow, rangeHeight, target } = ctx;
  if (!(rangeHeight > 0) || !Number.isFinite(target)) return null;

  const isLong = dir === 'LONG';
  const entry  = d.price;
  const atr    = d.atr;
  if (!(atr > 0)) return null;

  const n = d.lows.length;
  const curLow  = d.lows[n - 1];
  const curHigh = d.highs[n - 1];

  // ── STOP — beyond the boundary, past the current test ────────────
  // For a long fade the effective floor is the lower of the range low and
  // this bar's low (price may have already poked a new marginal extreme);
  // the stop rests one buffer below it.
  const buffer = atr * SL_BUFFER_ATR;
  const floor   = Math.min(rangeLow, curLow);
  const ceiling = Math.max(rangeHigh, curHigh);
  const sl = isLong ? floor - buffer : ceiling + buffer;

  const validSide = isLong ? sl < entry : sl > entry;
  if (!validSide) return null;

  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return null;

  // ── TARGET — value, and inside the opposite boundary ─────────────
  // The reversion aims at value (POC / BB mid). It must sit on the
  // reversion side of entry AND not beyond the far boundary — a target
  // past the opposite edge is no longer a reversion, it is a trend call.
  const targetOnSide = isLong ? target > entry : target < entry;
  const targetInRange = isLong ? target <= rangeHigh : target >= rangeLow;
  if (!targetOnSide || !targetInRange) return null;

  const tp2  = target;
  const tp2R = Math.abs(tp2 - entry) / risk;

  // ── ENTRY ZONE — the retest of the boundary ──────────────────────
  // Rest at the boundary: a genuine reversion often tags the level again
  // before turning, and the boundary sits below market on a long (above on
  // a short), so a limit there is passive by construction.
  const zone = { anchor: ctx.boundary, hi: ctx.boundary, lo: ctx.boundary, band: 0 };

  return {
    dir, entry, sl, slSource: 'range-boundary',
    atr,
    risk, riskAtr: risk / atr,
    tp1: null,                // no partial — a reversion is binary on the boundary
    tp2,
    tp1R: null, tp1RRaw: null,
    tp2R,
    viable: tp2R >= MIN_REWARD_R,
    rejectReason: tp2R >= MIN_REWARD_R ? null : 'reward-below-min-R',
    zone,
    rangeHigh, rangeLow, target,
  };
}
