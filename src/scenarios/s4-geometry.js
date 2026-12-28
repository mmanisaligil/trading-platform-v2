// ══════════════════════════════════════════════════════════════════
// SCENARIO · S4 — TRADE GEOMETRY  (liquidity sweep reversal)
//
// The research doc calls this the best-in-set stop geometry, and the reason
// is structural: the invalidation is unusually close and unusually clean.
// You entered because a wick swept a level and price reclaimed it; the trade
// is wrong the instant price trades back beyond the sweep wick. So:
//
//   stop   = just beyond the SWEEP WICK (the extreme of the grab), buffered
//            by a fraction of ATR. Tighter than S1's swing stop or S2's
//            broken level, because the wick already marks the furthest the
//            move got before failing.
//   target = the OPPOSITE liquidity pool — the resistance/high a reclaimed
//            low reverses toward (or support/low for a swept high). That is
//            where the next resting stops sit, and it is far, which is why
//            the doc quotes avg R 2.0–3.0.
//   entry  = market on the reclaim (taker) OR a passive limit at the
//            reclaimed level for a retest (maker). zone.anchor is the level,
//            which rests on the correct passive side by construction.
//
// A tight stop with a far target is a high-R / moderate-WR shape — the
// opposite of S3's fade. Every buffer is in ATR, never percent (doc 7.3).
// ══════════════════════════════════════════════════════════════════

// Buffer beyond the sweep wick, in ATR. Small: the wick IS the invalidation,
// and a stop sitting a touch beyond it is all the room a genuine reclaim needs.
export const SL_BUFFER_ATR = 0.15;

// A sweep reversal risking 1 to make less than this is not worth the
// moderate hit-rate — refused structurally, matching S1/S2's floor. The
// scenario's whole appeal is the far target, so the floor guards against the
// cases where the opposite pool sits too close to bother.
export const MIN_REWARD_R = 1.5;

// No risk floor here. An entry a few basis points from its own stop amplifies
// per-R loss past what costs survive, and a sweep reclaim CAN fill very close
// to the wick. The simulator refuses those fills for every scenario
// (`minRiskAtr` in tools/harness/simulator.js).

/**
 * s4Geometry(ctx, cfg) → geo | null
 *
 * ctx is the prepared S4 context (dir, level, sweepExtreme, target, d…).
 * Returns null when the geometry cannot be built — no sweep wick, no
 * opposite-pool target, or a stop on the wrong side of price.
 */
export function s4Geometry(ctx, cfg) {
  const { d, dir, level, sweepExtreme, target } = ctx;
  if (!Number.isFinite(sweepExtreme) || !Number.isFinite(level) || !Number.isFinite(target)) return null;

  const isLong = dir === 'LONG';
  const entry  = d.price;
  const atr    = d.atr;
  if (!(atr > 0)) return null;

  // ── STOP — just beyond the sweep wick ────────────────────────────
  const buffer = atr * SL_BUFFER_ATR;
  const sl = isLong ? sweepExtreme - buffer : sweepExtreme + buffer;

  const validSide = isLong ? sl < entry : sl > entry;
  if (!validSide) return null;

  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return null;

  // ── TARGET — the opposite liquidity pool ─────────────────────────
  const targetOnSide = isLong ? target > entry : target < entry;
  if (!targetOnSide) return null;

  const tp2  = target;
  const tp2R = Math.abs(tp2 - entry) / risk;

  // ── ENTRY ZONE — retest of the reclaimed level ───────────────────
  // Rest at the reclaimed level: a genuine reclaim often retests it before
  // continuing, and the level sits below market on a long (above on a short),
  // so a limit there is passive by construction.
  const zone = { anchor: level, hi: level, lo: level, band: 0 };

  return {
    dir, entry, sl, slSource: 'sweep-wick',
    atr,
    risk, riskAtr: risk / atr,
    tp1: null,               // no partial — the far pool is the whole thesis
    tp2,
    tp1R: null, tp1RRaw: null,
    tp2R,
    viable: tp2R >= MIN_REWARD_R,
    rejectReason: tp2R >= MIN_REWARD_R ? null : 'reward-below-min-R',
    zone,
    level, sweepExtreme, target,
  };
}
