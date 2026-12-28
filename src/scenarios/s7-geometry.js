// ══════════════════════════════════════════════════════════════════
// SCENARIO · S7 — TRADE GEOMETRY  (exhaustion reversal)
//
// A knife-catch of an extended move, so the shape is a fade: stop BEYOND the
// exhaustion extreme (a further extreme means the move is not exhausted after
// all), target back at VALUE. The doc calls S7 "a knife-catcher without
// strict vetoes" with R 2–4 — so the reward floor is high (a shallow fade of
// a trend is exactly the trade to refuse), and the entry is not tight.
//
//   stop   = beyond the recent extreme of the exhausted move, buffered
//   target = the mean (POC / BB-mid / e50)
//   entry  = market (fade the exhaustion) OR a passive limit at the extreme
//
// Buffers in ATR (doc 7.3). This is the mirror geometry to S5's positioning
// fade; the two differ in what defines the extreme, not in shape.
// ══════════════════════════════════════════════════════════════════

// Buffer beyond the exhaustion extreme, in ATR. A blow-off can print a
// marginal new high before it rolls; the stop needs room beyond it.
export const SL_BUFFER_ATR = 0.30;

// A knife-catch earns its place only at a far mean — R 2–4 in the doc. A
// sub-2R fade of a trend is the trade this floor exists to refuse.
export const MIN_REWARD_R = 2.0;

// No risk floor here: the simulator refuses a fill closer to its stop than
// `minRiskAtr` (tools/harness/simulator.js), the same for every scenario.

/**
 * s7Geometry(ctx, cfg) → geo | null
 *
 * ctx is the prepared S7 context (dir, recentHigh, recentLow, target, d…).
 * Returns null when the geometry cannot be built — no mean on the reversion
 * side, or a stop on the wrong side of price.
 */
export function s7Geometry(ctx, cfg) {
  const { d, dir, recentHigh, recentLow, target } = ctx;
  if (!Number.isFinite(target)) return null;

  const isLong = dir === 'LONG';
  const entry  = d.price;
  const atr    = d.atr;
  if (!(atr > 0)) return null;

  const buffer  = atr * SL_BUFFER_ATR;
  const extreme = isLong ? recentLow : recentHigh;
  if (!Number.isFinite(extreme)) return null;
  const sl = isLong ? extreme - buffer : extreme + buffer;

  const validSide = isLong ? sl < entry : sl > entry;
  if (!validSide) return null;

  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return null;

  const targetOnSide = isLong ? target > entry : target < entry;
  if (!targetOnSide) return null;

  const tp2  = target;
  const tp2R = Math.abs(tp2 - entry) / risk;

  // Passive limit rests toward the extreme (a further push before the roll).
  const anchor = isLong ? Math.min(entry, (entry + extreme) / 2)
                        : Math.max(entry, (entry + extreme) / 2);
  const zone = { anchor, hi: anchor, lo: anchor, band: 0 };

  return {
    dir, entry, sl, slSource: 'exhaustion-extreme',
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
