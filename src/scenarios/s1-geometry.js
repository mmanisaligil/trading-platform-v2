// ══════════════════════════════════════════════════════════════════
// SCENARIO · S1 — TRADE GEOMETRY  (spec §7)
//
// A scenario owns its geometry. v0.8's pickSL searches sr.sup/sr.res
// generically, which is the wrong question for S1: if the PULLBACK LOW
// breaks, the pullback thesis is dead regardless of where generic
// support happens to sit. S1 therefore supplies its own anchor.
//
// Every buffer here is expressed in ATR, never in percent. A 0.1% buffer
// is a different distance on BTC than on a low-volatility equity, and a
// different distance on the same instrument in CHAOS than in LOW —
// which is what makes v0.8's `sl = candidate.price * 0.999` unportable
// (research doc Part 7.3).
// ══════════════════════════════════════════════════════════════════

/** Buffer beyond the structural anchor, in ATR. */
export const SL_BUFFER_ATR = 0.15;

// ── Validity rules (structural, not fitted) ───────────────────────
// S1's stop comes from structure (the pullback extreme) and its targets
// come from structure (the prior swing, the 1.618 extension). Those two
// are computed independently, so nothing guarantees they are
// commensurate — and [measured, BTCUSDT 1h 2026] they frequently are
// not: 25% of raw signals had TP2 within 1.04R, and TP1's 5th percentile
// sat 0.13R away.
//
// Both failure modes are structural, so they are refused here rather
// than discovered later in the expectancy table:
//
//  MIN_REWARD_R  a trade risking 1 to make less than 1.5 is not worth
//                its costs and its variance, whatever it scores.
//  MIN_TP1_R     a partial taken 0.1R from entry banks nothing and
//                — because it drags the stop to break-even — converts a
//                trend trade into a coin flip on the next wick. S1's
//                edge is in the tail; anything that truncates the tail
//                for a rounding error is a bug, not a conservative exit.
export const MIN_REWARD_R = 1.5;
export const MIN_TP1_R    = 0.8;

// ── Risk floor ────────────────────────────────────────────────────
// v0.8's simulator carried this and the note explaining it: "if the zone
// fill pushes entry close to SL, the per-R loss amplifies
// catastrophically." Rewriting the simulator dropped it, and the limit
// -entry run rediscovered it immediately -- a fill at the anchor can sit
// a few basis points from the pullback stop, at which point the round
// trip costs MORE THAN 1R and a routine stop-out prints -2.35R.
//
// The floor belongs here rather than in the simulator because it is a
// property of the setup, knowable at signal time: an entry this close to
// its own invalidation is not a trade with a tight stop, it is a trade
// with no room.
export const MIN_RISK_ATR = 0.30;

/**
 * s1Geometry(ctx, cfg) → { dir, entry, sl, slSource, risk, riskAtr,
 *                          tp1, tp2, tp1R, tp2R, zone } | null
 *
 * ctx is the prepared S1 context (leg, extreme, d…). cfg is the
 * regime-resolved TFC entry.
 *
 * Returns null when the geometry cannot be built — no leg, no extreme,
 * or a stop on the wrong side of price. A trade with unresolvable
 * geometry must not be simulated as though it had a sensible stop.
 */
export function s1Geometry(ctx, cfg) {
  const { d, dir, leg, extreme } = ctx;
  if (!leg || !extreme) return null;

  const isLong = dir === 'LONG';
  const entry  = d.price;
  const atr    = d.atr;
  if (!(atr > 0)) return null;

  // ── STOP ────────────────────────────────────────────────────────
  // Primary anchor: just beyond the pullback extreme. Fallback: the ATR
  // stop, used when the structural stop is further away than the config
  // tolerates (spec: atrMult × 2) — a stop that wide turns a normal loss
  // into an outsized one and distorts every R statistic downstream.
  const buffer = atr * SL_BUFFER_ATR;
  const structuralSL = isLong ? extreme.price - buffer : extreme.price + buffer;
  const maxDist = atr * cfg.atrMult * 2;

  let sl, slSource;
  const structuralDist = Math.abs(entry - structuralSL);
  const validSide = isLong ? structuralSL < entry : structuralSL > entry;

  if (validSide && structuralDist <= maxDist) {
    sl = structuralSL;
    slSource = 'pullback-extreme';
  } else {
    sl = isLong ? entry - atr * cfg.atrMult : entry + atr * cfg.atrMult;
    slSource = 'atr-fallback';
  }

  const risk = Math.abs(entry - sl);
  if (!(risk > 0)) return null;

  // ── TARGETS ─────────────────────────────────────────────────────
  // TP1 is the measured move: the swing the pullback came from. TP2 is
  // the 1.618 extension of the impulse leg — calcFibLevels' first real
  // consumer since it was written.
  const tp1 = leg.to.price;
  const tp2 = isLong
    ? leg.from.price + leg.range * 1.618
    : leg.from.price - leg.range * 1.618;

  // A TP1 already behind price means the continuation has happened
  // without us; there is no measured move left to capture.
  const tp1Ahead = isLong ? tp1 > entry : tp1 < entry;

  // ── ENTRY ZONE (panel/limit-entry use; the R1 run enters at market) ──
  // From price toward e21, or the leg's 50% retracement, whichever is
  // nearer — widened by entryBandMult in ATR.
  const fib50 = isLong ? leg.to.price - leg.range * 0.5 : leg.to.price + leg.range * 0.5;
  const anchor = Math.abs(d.e21 - entry) <= Math.abs(fib50 - entry) ? d.e21 : fib50;
  const band = atr * (cfg.entryBandMult ?? 1.5);
  const zone = { anchor, hi: anchor + band / 2, lo: anchor - band / 2, band };

  const tp1RRaw = tp1Ahead ? Math.abs(tp1 - entry) / risk : null;
  const tp2R    = Math.abs(tp2 - entry) / risk;

  // A TP1 too close to matter is dropped entirely rather than scaled
  // down: the partial is not the problem, the break-even it triggers is.
  const useTp1 = tp1RRaw !== null && tp1RRaw >= MIN_TP1_R;

  return {
    dir, entry, sl, slSource,
    atr,
    risk, riskAtr: risk / atr,
    tp1: useTp1 ? tp1 : null,
    tp2,
    tp1R: useTp1 ? tp1RRaw : null,
    tp1RRaw,
    tp2R,
    // Declared, not silently dropped — the run reports how many signals
    // fail here, because "S1 has no edge" and "S1's targets were inside
    // its own noise" are different findings.
    viable: tp2R >= MIN_REWARD_R,
    rejectReason: tp2R >= MIN_REWARD_R ? null : 'reward-below-min-R',
    zone,
    anchorBars: extreme.barsSince,
  };
}
