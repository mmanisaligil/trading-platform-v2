// ══════════════════════════════════════════════════════════════════
// SCENARIO · S2 — TRADE GEOMETRY  (compression breakout)
//
// S2's invalidation is not an ATR stop and not a swing low. It is the
// broken level itself: you entered because price left the range, so the
// trade is wrong the moment price closes back inside it. That makes the
// stop tight and the measured-move target large — the opposite shape to
// S1, and the reason the two scenarios cannot share a geometry.
//
//   stop   = the broken boundary, minus an ATR buffer (a wick back through
//            the level is noise; a hold back inside it is a failed break)
//   target = the measured move — the range's own height projected from the
//            breakout, the classic compression-release objective
//   entry  = market on the break (taker) OR a passive retest of the broken
//            level (maker) — zone.anchor is the broken level, which rests
//            on the correct side for a limit fill by construction
//
// As with S1, every buffer is in ATR, never percent (research doc 7.3).
// ══════════════════════════════════════════════════════════════════

// Buffer beyond the broken boundary, in ATR. A stop sitting exactly on the
// level is taken by the noise the level itself generates.
export const SL_BUFFER_ATR = 0.15;

// A breakout risking 1 to make less than this is the false-break tax with
// none of the runner upside — refused structurally, not discovered later.
export const MIN_REWARD_R = 1.5;

// Same risk floor as S1, same reason: a fill a few basis points from its
// own invalidation amplifies per-R loss past what costs can survive. On a
// breakout the market entry can be so close to the broken level that risk
// collapses, so the floor matters here even more than it did there.
export const MIN_RISK_ATR = 0.30;

/**
 * s2Geometry(ctx, cfg) → geo | null
 *
 * ctx is the prepared S2 context (dir, rangeHigh, rangeLow, rangeHeight,
 * brokenLevel, d…). Returns null when the geometry cannot be built — no
 * range, a break bar that closed back inside, or a stop on the wrong side
 * of price. A trade whose stop cannot be placed sensibly must not be
 * simulated as though it could.
 */
export function s2Geometry(ctx, cfg) {
  const { d, dir, rangeHeight, brokenLevel } = ctx;
  if (!(rangeHeight > 0) || !Number.isFinite(brokenLevel)) return null;

  const isLong = dir === 'LONG';
  const entry  = d.price;
  const atr    = d.atr;
  if (!(atr > 0)) return null;

  // ── STOP — the broken level, buffered ───────────────────────────
  const buffer = atr * SL_BUFFER_ATR;
  const sl = isLong ? brokenLevel - buffer : brokenLevel + buffer;

  // The break must have actually cleared the level: entry beyond it, and
  // the stop therefore on the far side of entry. A "fired" squeeze whose
  // bar closed back inside the range is not a breakout to trade.
  const validSide = isLong ? sl < entry : sl > entry;
  if (!validSide) return null;

  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return null;

  // ── TARGET — the measured move ───────────────────────────────────
  // The range's height, projected from the boundary it broke. One target,
  // no partial: a compression trade is a binary on the release, and a TP1
  // that drags the stop to break-even would clip exactly the runners the
  // scenario exists to hold (the S1 tail argument, in a new setup).
  const tp2 = isLong ? brokenLevel + rangeHeight : brokenLevel - rangeHeight;
  const tp2R = Math.abs(tp2 - entry) / risk;

  // ── ENTRY ZONE — the retest ──────────────────────────────────────
  // For the maker model, rest at the broken level: a genuine break often
  // retests it, and the level sits below market on a long (above on a
  // short), so it is passive by construction and the simulator's own
  // passivity check will accept it.
  const zone = { anchor: brokenLevel, hi: brokenLevel, lo: brokenLevel, band: 0 };

  return {
    dir, entry, sl, slSource: 'broken-level',
    atr,
    risk, riskAtr: risk / atr,
    tp1: null,               // no partial — see the target note
    tp2,
    tp1R: null, tp1RRaw: null,
    tp2R,
    viable: tp2R >= MIN_REWARD_R,
    rejectReason: tp2R >= MIN_REWARD_R ? null : 'reward-below-min-R',
    zone,
    rangeHeight, brokenLevel,
  };
}
