// ══════════════════════════════════════════════════════════════════
// SCENARIO · S6 — TRADE GEOMETRY  (structure break & retest)
//
// The doc's "best risk geometry in the set," and structurally so: you enter
// AT the reclaimed level on the retest, so invalidation is a fraction of an
// ATR on the far side of it. A close back through the flipped level means the
// break failed — a clean, close, unambiguous stop.
//
//   stop   = just beyond the flipped level (below it on a long, above on a
//            short), buffered
//   target = the next structure in the trade's direction (the prior swing
//            extreme the break is heading toward)
//   entry  = market on the retest OR a passive limit at the level
//
// Buffers in ATR (doc 7.3).
// ══════════════════════════════════════════════════════════════════

// Buffer beyond the flipped level, in ATR. Tight: the level IS the
// invalidation, and the retest holds it or it does not.
export const SL_BUFFER_ATR = 0.20;

// A retest risking 1 to make less than this is not worth the false-retest
// tax. R 1.5–2.5 is the doc's profile.
export const MIN_REWARD_R = 1.5;

// No risk floor here, though a fill on top of the level can leave almost no
// room to the stop: the simulator refuses it, for every scenario
// (`minRiskAtr` in tools/harness/simulator.js).

/**
 * s6Geometry(ctx, cfg) → geo | null
 *
 * ctx is the prepared S6 context (dir, level, target, d…). Returns null when
 * the geometry cannot be built — no flipped level, no forward structure to
 * target, or a stop on the wrong side of price.
 */
export function s6Geometry(ctx, cfg) {
  const { d, dir, level, target } = ctx;
  if (!Number.isFinite(level) || !Number.isFinite(target)) return null;

  const isLong = dir === 'LONG';
  const entry  = d.price;
  const atr    = d.atr;
  if (!(atr > 0)) return null;

  // ── STOP — just beyond the flipped level ─────────────────────────
  const buffer = atr * SL_BUFFER_ATR;
  const sl = isLong ? level - buffer : level + buffer;

  const validSide = isLong ? sl < entry : sl > entry;
  if (!validSide) return null;

  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return null;

  // ── TARGET — the next structure ──────────────────────────────────
  const targetOnSide = isLong ? target > entry : target < entry;
  if (!targetOnSide) return null;

  const tp2  = target;
  const tp2R = Math.abs(tp2 - entry) / risk;

  // ── ENTRY ZONE — the level itself, a passive retest ──────────────
  const zone = { anchor: level, hi: level, lo: level, band: 0 };

  return {
    dir, entry, sl, slSource: 'flipped-level',
    atr,
    risk, riskAtr: risk / atr,
    tp1: null,
    tp2,
    tp1R: null, tp1RRaw: null,
    tp2R,
    viable: tp2R >= MIN_REWARD_R,
    rejectReason: tp2R >= MIN_REWARD_R ? null : 'reward-below-min-R',
    zone,
    level, target,
  };
}
