// ══════════════════════════════════════════════════════════════════
// SCENARIO · S5 — TRADE GEOMETRY  (positioning unwind)
//
// A fade of the crowded side, so the shape is: stop BEYOND the crowd's
// extreme (a new extreme means the crowd is still right and adding, not
// unwinding), target back at VALUE (where the unwind reverts to). Low
// frequency, and the doc quotes R 2–4 — the stop is beyond a recent extreme
// (not tight) but the mean is far, so a real setup clears a high reward
// floor or it is not this trade.
//
//   stop   = beyond the recent extreme in the crowd's direction, buffered
//   target = the mean (POC / BB-mid / e50), where the unwind settles
//   entry  = market (fade as the crowd pays) OR a passive limit at the
//            extreme for a better fill on a further push
//
// Every buffer is in ATR (doc 7.3).
// ══════════════════════════════════════════════════════════════════

// Buffer beyond the crowd's extreme, in ATR. Wider than a sweep's wick stop:
// a crowded move can print marginal new extremes before it unwinds, and a
// stop too close is taken by the crowd's last push.
export const SL_BUFFER_ATR = 0.30;

// Fading a crowd is a high-variance trade; it earns its place only at a
// genuinely far mean. R 2–4 is the doc's profile, so the floor is set there
// rather than at S1/S2's 1.5.
export const MIN_REWARD_R = 2.0;

// No risk floor here: the simulator refuses a fill closer to its stop than
// `minRiskAtr` (tools/harness/simulator.js), the same for every scenario.

/**
 * s5Geometry(ctx, cfg) → geo | null
 *
 * ctx is the prepared S5 context (dir, recentHigh, recentLow, target, d…).
 * Returns null when the geometry cannot be built — no mean target on the
 * reversion side, or a stop on the wrong side of price.
 */
export function s5Geometry(ctx, cfg) {
  const { d, dir, recentHigh, recentLow, target } = ctx;
  if (!Number.isFinite(target)) return null;

  const isLong = dir === 'LONG';
  const entry  = d.price;
  const atr    = d.atr;
  if (!(atr > 0)) return null;

  // ── STOP — beyond the crowd's extreme ────────────────────────────
  const buffer = atr * SL_BUFFER_ATR;
  const extreme = isLong ? recentLow : recentHigh;
  if (!Number.isFinite(extreme)) return null;
  const sl = isLong ? extreme - buffer : extreme + buffer;

  const validSide = isLong ? sl < entry : sl > entry;
  if (!validSide) return null;

  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return null;

  // ── TARGET — the mean, on the reversion side ─────────────────────
  const targetOnSide = isLong ? target > entry : target < entry;
  if (!targetOnSide) return null;

  const tp2  = target;
  const tp2R = Math.abs(tp2 - entry) / risk;

  // ── ENTRY ZONE — a further push toward the crowd's extreme ───────
  // Rest a passive limit partway to the extreme: a crowded move often gives
  // one more push before it unwinds. Anchor beyond market on the crowd's
  // side (above for a short, below for a long) so it is passive.
  const anchor = isLong ? Math.min(entry, (entry + extreme) / 2)
                        : Math.max(entry, (entry + extreme) / 2);
  const zone = { anchor, hi: anchor, lo: anchor, band: 0 };

  return {
    dir, entry, sl, slSource: 'crowd-extreme',
    atr,
    risk, riskAtr: risk / atr,
    tp1: null,
    tp2,
    tp1R: null, tp1RRaw: null,
    tp2R,
    viable: tp2R >= MIN_REWARD_R,
    rejectReason: tp2R >= MIN_REWARD_R ? null : 'reward-below-min-R',
    zone,
    recentHigh, recentLow, target,
  };
}
