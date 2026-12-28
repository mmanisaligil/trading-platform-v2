// ══════════════════════════════════════════════════════════════════
// SCENARIO · S10 — TRADE GEOMETRY  (trend breakout)
//
// Enter on the break, invalidate back inside the channel, target the measured
// move. The a-priori plan was to TRAIL (TSMOM rides the tail), but the data
// disagreed — a fixed measured-move exit beat the trail on 4h and was far more
// robust — so `tp2` is the real exit, not a backstop, and S10 runs --exit
// fixed by default (see run-s10.js). The trail remains available for the A/B.
//
//   stop   = just inside the broken channel edge (a close back inside the
//            channel means the break failed), buffered
//   tp2    = the measured move (channel height projected) — a backstop cap in
//            fixed mode and the reward-floor gate; the trail governs live
//   entry  = market on the break OR a passive limit at the broken edge
//
// Buffers in ATR (doc 7.3).
// ══════════════════════════════════════════════════════════════════

export const SL_BUFFER_ATR = 0.25;

// A breakout risking 1 to make less than this measured move is a break of a
// channel too shallow to bother — refused structurally.
export const MIN_REWARD_R = 1.5;

// No risk floor here, though a break entry can sit very close to the channel
// edge: the simulator refuses such a fill, for every scenario
// (`minRiskAtr` in tools/harness/simulator.js).

/**
 * s10Geometry(ctx, cfg) → geo | null
 *
 * ctx is the prepared S10 context (dir, channelHigh, channelLow,
 * channelHeight, brokenLevel, d…). Returns null when the geometry cannot be
 * built — no channel, or a stop on the wrong side of price.
 */
export function s10Geometry(ctx, cfg) {
  const { d, dir, channelHigh, channelLow, channelHeight, brokenLevel } = ctx;
  if (!(channelHeight > 0) || !Number.isFinite(brokenLevel)) return null;

  const isLong = dir === 'LONG';
  const entry  = d.price;
  const atr    = d.atr;
  if (!(atr > 0)) return null;

  // ── STOP — just inside the broken channel edge ───────────────────
  const buffer = atr * SL_BUFFER_ATR;
  const sl = isLong ? brokenLevel - buffer : brokenLevel + buffer;

  const validSide = isLong ? sl < entry : sl > entry;
  if (!validSide) return null;

  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return null;

  // ── TARGET — the measured move (backstop; the trail is the real exit) ──
  const tp2  = isLong ? channelHigh + channelHeight : channelLow - channelHeight;
  const tp2R = Math.abs(tp2 - entry) / risk;

  // ── ENTRY ZONE — a passive retest of the broken edge ─────────────
  const zone = { anchor: brokenLevel, hi: brokenLevel, lo: brokenLevel, band: 0 };

  return {
    dir, entry, sl, slSource: 'trend-channel',
    atr,
    risk, riskAtr: risk / atr,
    tp1: null,
    tp2,
    tp1R: null, tp1RRaw: null,
    tp2R,
    viable: tp2R >= MIN_REWARD_R,
    rejectReason: tp2R >= MIN_REWARD_R ? null : 'reward-below-min-R',
    zone,
    channelHigh, channelLow, channelHeight,
  };
}
