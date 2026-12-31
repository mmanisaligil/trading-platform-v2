// ══════════════════════════════════════════════════════════════════
// HARNESS · TRADE SIMULATOR
//
// Deliberately rewritten rather than ported. v0.8's simulator carries
// entry-zone fill logic whose parameters (maxWaitBars, entryBandMult)
// are themselves uncalibrated, and a gate fitted through an unvalidated
// fill model measures the fill model as much as the signal.
//
// So the R1 model is the simplest one that cannot flatter itself:
//
//   ENTRY     'market': next bar's OPEN, after the signal bar closes. A
//             signal on bar i is actable only from bar i+1, because the
//             score used bar i's close.
//             'limit': a passive order rested at the geometry's entry
//             anchor for entryWaitBars. Earns the maker rate and does not
//             slip, but only fills when price comes back to it.
//   EXITS     structural TP1 / TP2 from s1Geometry, stop from the
//             pullback extreme, hard timeout.
//   PARTIAL   50% off at TP1, stop to break-even for the remainder.
//   INTRABAR  when one bar's range contains both stop and target, the
//             STOP is assumed hit first. Always. Bar data cannot order
//             the two, and the optimistic assumption is how backtests
//             manufacture edge that does not exist.
//   COSTS     charged per leg by ORDER TYPE, not by one blended rate: a
//             stop is a stop-market order that crosses the spread and
//             slips, while a target is a resting limit that earns the
//             maker rate and does not slip. Modelling both as taker
//             overstates the cost of every winning trade.
//
// Everything the model assumes is a named constant in src/config/costs.js, because an
// assumption that is not visible in the output cannot be argued with.
// ══════════════════════════════════════════════════════════════════

import { COST_DEFAULTS } from '../../src/config/costs.js';

export { COST_DEFAULTS };
export { bootstrapCI, summarize } from '../../src/paper/summary.js';

const O = 1, H = 2, L = 3, C = 4, T_OPEN = 0;

export const EXIT = {
  SL: 'SL', SL_BE: 'SL_BE', TP2: 'TP2', TRAIL: 'TRAIL',
  TIMEOUT: 'TIMEOUT', EOD: 'END_OF_DATA',
};

/**
 * simulateTrade(klines, signalIndex, geo, opts) → trade | null
 *
 * Walks forward from signalIndex + 1 and resolves one trade. Reads only
 * bars strictly after the signal bar, so no information from the entry
 * bar onward can have influenced the decision to take the trade.
 */
export function simulateTrade(klines, signalIndex, geo, opts = {}) {
  const cfg = { ...COST_DEFAULTS, ...opts };
  const entryIdx = signalIndex + 1;
  if (entryIdx >= klines.length) return null;

  const isLong = geo.dir === 'LONG';
  const sl0 = geo.sl;
  const openAt = parseFloat(klines[entryIdx][O]);

  // ── ENTRY ───────────────────────────────────────────────────────
  // The stop and targets were computed against the SIGNAL bar's close.
  // They are never re-anchored to the fill: re-planning the trade with
  // information the plan did not have is how a backtest quietly becomes
  // optimistic. A gap through the stop is a real loss, which is the point.
  let entry, firstBar, entryFeeRate;

  if (cfg.entryMode === 'limit') {
    const limit = geo.zone?.anchor;
    if (!Number.isFinite(limit)) return { expired: true, reason: 'no-anchor' };

    // A passive buy has to rest BELOW the market (a sell, above it).
    // Otherwise it is a market order wearing a limit's clothes, and it
    // would collect the maker rebate it never earned.
    const passive = isLong ? limit < openAt : limit > openAt;
    if (!passive) return { expired: true, reason: 'anchor-not-passive' };
    if (isLong ? limit <= sl0 : limit >= sl0) return { expired: true, reason: 'anchor-beyond-stop' };

    const lastWait = Math.min(klines.length - 1, entryIdx + cfg.entryWaitBars);
    let filledAt = -1;
    for (let i = entryIdx; i <= lastWait; i++) {
      const low = parseFloat(klines[i][L]), high = parseFloat(klines[i][H]);
      if (isLong ? low <= limit : high >= limit) { filledAt = i; break; }
      // Price left without us and broke the stop level on the way: the
      // setup is gone, and an order still resting there is cancelled.
      if (isLong ? low <= sl0 : high >= sl0) return { expired: true, reason: 'invalidated-before-fill' };
    }
    if (filledAt < 0) return { expired: true, reason: 'no-fill' };

    entry = limit;                 // a resting order fills at its own price
    firstBar = filledAt;           // …and the same bar may also take the stop
    entryFeeRate = cfg.makerFeePct;
  } else {
    entry = isLong ? openAt * (1 + cfg.slippagePct) : openAt * (1 - cfg.slippagePct);
    firstBar = entryIdx;
    entryFeeRate = cfg.takerFeePct;
  }

  const risk = Math.abs(entry - sl0);
  if (!(risk > 0)) return null;

  // Degenerate geometry: the fill is so near its own invalidation that
  // costs dominate R. Refused in BOTH entry modes -- a market fill can
  // gap into the same state.
  if (geo.atr > 0 && risk < cfg.minRiskAtr * geo.atr) {
    return { expired: true, reason: 'risk-below-floor' };
  }

  if (cfg.entryMode === 'market' && (isLong ? openAt <= sl0 : openAt >= sl0)) {
    return finalize({
      entryIdx: firstBar, exitIdx: firstBar, entry, exit: entry, reason: EXIT.SL,
      exitType: 'taker', entryFeeRate,
      isLong, risk, geo, cfg, remaining: 1, realizedR: 0, klines, bars: 0,
    });
  }

  let stop = sl0;
  let remaining = 1;
  let realizedR = 0;          // R already banked from the TP1 partial
  let beActive = false;
  let trailActive = false;

  const last = Math.min(klines.length - 1, firstBar + cfg.timeoutBars);

  for (let i = firstBar; i <= last; i++) {
    const high = parseFloat(klines[i][H]);
    const low  = parseFloat(klines[i][L]);

    const stopHit = isLong ? low <= stop : high >= stop;
    const tp1Hit  = geo.tp1 != null && remaining === 1 &&
                    (isLong ? high >= geo.tp1 : low <= geo.tp1);
    const tp2Hit  = isLong ? high >= geo.tp2 : low <= geo.tp2;

    // Stop first, unconditionally — see the header.
    if (stopHit) {
      return finalize({
        entryIdx: firstBar, exitIdx: i, entry, exit: stop,
        reason: trailActive ? EXIT.TRAIL : beActive ? EXIT.SL_BE : EXIT.SL,
        exitType: 'taker', entryFeeRate,
        isLong, risk, geo, cfg, remaining, realizedR, klines, bars: i - firstBar,
      });
    }

    if (tp1Hit) {
      const part = cfg.partialAtTp1;
      realizedR += legR({ isLong, entry, exit: geo.tp1, risk, cfg, entryFeeRate, exitType: 'maker' }) * part;
      remaining -= part;
      if (cfg.breakEvenAfterTp1) { stop = entry; beActive = true; }
      if (remaining <= 0) {
        return finalize({
          entryIdx: firstBar, exitIdx: i, entry, exit: geo.tp1, reason: 'TP1',
          exitType: 'maker', entryFeeRate,
          isLong, risk, geo, cfg, remaining: 0, realizedR, klines, bars: i - firstBar,
        });
      }
    }

    if (cfg.exitMode === 'fixed' && tp2Hit) {
      return finalize({
        entryIdx: firstBar, exitIdx: i, entry, exit: geo.tp2, reason: EXIT.TP2,
        exitType: 'maker', entryFeeRate,
        isLong, risk, geo, cfg, remaining, realizedR, klines, bars: i - firstBar,
      });
    }

    // ── Trailing mode ──────────────────────────────────────────────
    // No TP2. Once the trade is 1R up, the stop follows e21 (never
    // backwards) and the trade ends when the trend it is riding breaks.
    // e21 is read from the bar that has CLOSED — trailing off the
    // current bar's own close would use a price the stop could not have
    // been sitting at while that bar traded.
    if (cfg.exitMode === 'trail' && cfg.e21 && i > firstBar) {
      const close = parseFloat(klines[i][C]);
      const openR = isLong ? (close - entry) / risk : (entry - close) / risk;
      if (openR >= cfg.trailAfterR) {
        const e21 = cfg.e21[i];
        // Ratchet only: a trailing stop that can move away from price is
        // not a trailing stop. It must also stay on the correct side of
        // the close, or it would be triggered by the bar that set it.
        if (Number.isFinite(e21)) {
          const improves = isLong ? (e21 > stop && e21 < close) : (e21 < stop && e21 > close);
          if (improves) { stop = e21; trailActive = true; }
        }
      }
    }
  }

  // Ran out of patience or of data.
  const exitIdx = last;
  return finalize({
    entryIdx: firstBar, exitIdx, entry, exit: parseFloat(klines[exitIdx][C]),
    reason: exitIdx === klines.length - 1 ? EXIT.EOD : EXIT.TIMEOUT,
    exitType: 'taker', entryFeeRate,
    isLong, risk, geo, cfg, remaining, realizedR, klines, bars: exitIdx - firstBar,
  });
}

/**
 * R of one exit leg, net of its own costs.
 *
 * The two sides are not symmetric and modelling them as one rate is the
 * difference between a strategy that clears its costs and one that does
 * not. A stop is a stop-market order: it crosses the spread and slips.
 * A target is a resting limit: it earns the maker rate and does not slip
 * — you are the liquidity.
 */
function legR({ isLong, entry, exit, risk, cfg, entryFeeRate, exitType }) {
  const slip = exitType === 'maker' ? 0 : cfg.slippagePct;
  const filled = isLong ? exit * (1 - slip) : exit * (1 + slip);
  const exitFeeRate = exitType === 'maker' ? cfg.makerFeePct : cfg.takerFeePct;
  const gross = isLong ? filled - entry : entry - filled;
  const fees = entry * entryFeeRate + filled * exitFeeRate;
  return (gross - fees) / risk;
}

function finalize({ entryIdx, exitIdx, entry, exit, reason, isLong, risk, geo, cfg,
                    remaining, realizedR, klines, bars, exitType = 'taker', entryFeeRate }) {
  const finalLegR = remaining > 0
    ? legR({ isLong, entry, exit, risk, cfg, entryFeeRate: entryFeeRate ?? cfg.takerFeePct, exitType }) * remaining
    : 0;
  const R = realizedR + finalLegR;
  return {
    dir: geo.dir,
    entryIdx, exitIdx,
    entryTime: klines[entryIdx][T_OPEN],
    exitTime:  klines[exitIdx][T_OPEN],
    entry, exit, sl: geo.sl, tp1: geo.tp1, tp2: geo.tp2,
    slSource: geo.slSource,
    entryMode: cfg.entryMode,
    riskAtr: geo.riskAtr,
    anchorBars: geo.anchorBars,
    tp1R: geo.tp1R, tp2R: geo.tp2R,
    reason, bars,
    R: +R.toFixed(4),
    win: R > 0,
  };
}
