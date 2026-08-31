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
//   ENTRY     next bar's OPEN, market, after the signal bar closes.
//             No zone, no limit, no wait. A signal on bar i is actable
//             only from bar i+1 — the score used bar i's close.
//   EXITS     structural TP1 / TP2 from s1Geometry, stop from the
//             pullback extreme, hard timeout.
//   PARTIAL   50% off at TP1, stop to break-even for the remainder.
//   INTRABAR  when one bar's range contains both stop and target, the
//             STOP is assumed hit first. Always. Bar data cannot order
//             the two, and the optimistic assumption is how backtests
//             manufacture edge that does not exist.
//   COSTS     taker fee both sides + slippage both sides, charged in
//             price terms so they show up in R.
//
// Everything the model assumes is a named constant below, because an
// assumption that is not visible in the output cannot be argued with.
// ══════════════════════════════════════════════════════════════════

const O = 1, H = 2, L = 3, C = 4, T_OPEN = 0;

export const COST_DEFAULTS = Object.freeze({
  takerFeePct:  0.0004,   // Binance USDT-M taker, 0.04%
  slippagePct:  0.0002,   // 0.02% each side
  partialAtTp1: 0.5,      // fraction closed at TP1
  timeoutBars:  120,      // abandon a trade that has gone nowhere
  breakEvenAfterTp1: true,
  // 'fixed' — spec §7 option (a): structural TP2 with a break-even stop
  //           after the TP1 partial.
  // 'trail' — spec §7 option (b): ride the trend and exit when it breaks,
  //           trailing the stop to e21 once the trade is in profit. TSMOM's
  //           edge is in the tail, and a fixed TP2 caps the tail by
  //           construction. Requires an e21 series (see simulateTrade).
  exitMode: 'fixed',
  trailAfterR: 1.0,       // only start trailing once 1R is banked
});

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
  const rawEntry = parseFloat(klines[entryIdx][O]);

  // Slippage always works against us on entry.
  const entry = isLong
    ? rawEntry * (1 + cfg.slippagePct)
    : rawEntry * (1 - cfg.slippagePct);

  // The stop and targets were computed against the SIGNAL bar's close.
  // The open gaps; re-anchoring them here would silently re-plan the
  // trade with information the plan did not have. They stay as planned,
  // and a gap through the stop is a real loss, which is the point.
  const sl0 = geo.sl;
  const risk = Math.abs(entry - sl0);
  if (!(risk > 0)) return null;

  // A gap straight through the stop: the trade is over before it began.
  const gappedThroughStop = isLong ? rawEntry <= sl0 : rawEntry >= sl0;
  if (gappedThroughStop) {
    return finalize({
      entryIdx, exitIdx: entryIdx, entry, exit: entry, reason: EXIT.SL,
      isLong, risk, geo, cfg, remaining: 1, realizedR: 0, klines, bars: 0,
    });
  }

  let stop = sl0;
  let remaining = 1;
  let realizedR = 0;          // R already banked from the TP1 partial
  let beActive = false;
  let trailActive = false;

  const last = Math.min(klines.length - 1, entryIdx + cfg.timeoutBars);

  for (let i = entryIdx; i <= last; i++) {
    const high = parseFloat(klines[i][H]);
    const low  = parseFloat(klines[i][L]);

    const stopHit = isLong ? low <= stop : high >= stop;
    const tp1Hit  = geo.tp1 != null && remaining === 1 &&
                    (isLong ? high >= geo.tp1 : low <= geo.tp1);
    const tp2Hit  = isLong ? high >= geo.tp2 : low <= geo.tp2;

    // Stop first, unconditionally — see the header.
    if (stopHit) {
      return finalize({
        entryIdx, exitIdx: i, entry, exit: stop,
        reason: trailActive ? EXIT.TRAIL : beActive ? EXIT.SL_BE : EXIT.SL,
        isLong, risk, geo, cfg, remaining, realizedR, klines, bars: i - entryIdx,
      });
    }

    if (tp1Hit) {
      const part = cfg.partialAtTp1;
      realizedR += rOf(isLong, entry, geo.tp1, risk, cfg) * part;
      remaining -= part;
      if (cfg.breakEvenAfterTp1) { stop = entry; beActive = true; }
      if (remaining <= 0) {
        return finalize({
          entryIdx, exitIdx: i, entry, exit: geo.tp1, reason: 'TP1',
          isLong, risk, geo, cfg, remaining: 0, realizedR, klines, bars: i - entryIdx,
        });
      }
    }

    if (cfg.exitMode === 'fixed' && tp2Hit) {
      return finalize({
        entryIdx, exitIdx: i, entry, exit: geo.tp2, reason: EXIT.TP2,
        isLong, risk, geo, cfg, remaining, realizedR, klines, bars: i - entryIdx,
      });
    }

    // ── Trailing mode ──────────────────────────────────────────────
    // No TP2. Once the trade is 1R up, the stop follows e21 (never
    // backwards) and the trade ends when the trend it is riding breaks.
    // e21 is read from the bar that has CLOSED — trailing off the
    // current bar's own close would use a price the stop could not have
    // been sitting at while that bar traded.
    if (cfg.exitMode === 'trail' && cfg.e21 && i > entryIdx) {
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
    entryIdx, exitIdx, entry, exit: parseFloat(klines[exitIdx][C]),
    reason: exitIdx === klines.length - 1 ? EXIT.EOD : EXIT.TIMEOUT,
    isLong, risk, geo, cfg, remaining, realizedR, klines, bars: exitIdx - entryIdx,
  });
}

/** R of one exit leg, net of exit slippage and both fees. */
function rOf(isLong, entry, exit, risk, cfg) {
  const slipped = isLong ? exit * (1 - cfg.slippagePct) : exit * (1 + cfg.slippagePct);
  const gross = isLong ? slipped - entry : entry - slipped;
  const fees = (entry + slipped) * cfg.takerFeePct;
  return (gross - fees) / risk;
}

function finalize({ entryIdx, exitIdx, entry, exit, reason, isLong, risk, geo, cfg,
                    remaining, realizedR, klines, bars }) {
  const finalLegR = remaining > 0 ? rOf(isLong, entry, exit, risk, cfg) * remaining : 0;
  const R = realizedR + finalLegR;
  return {
    dir: geo.dir,
    entryIdx, exitIdx,
    entryTime: klines[entryIdx][T_OPEN],
    exitTime:  klines[exitIdx][T_OPEN],
    entry, exit, sl: geo.sl, tp1: geo.tp1, tp2: geo.tp2,
    slSource: geo.slSource,
    riskAtr: geo.riskAtr,
    anchorBars: geo.anchorBars,
    tp1R: geo.tp1R, tp2R: geo.tp2R,
    reason, bars,
    R: +R.toFixed(4),
    win: R > 0,
  };
}

/**
 * summarize(trades) → aggregate stats
 *
 * Expectancy is in R and is the number that decides a gate. Win rate is
 * reported because it is asked for, not because it decides anything: a
 * 35%-WR trend strategy with a long tail beats a 65%-WR one that clips
 * every winner, which is precisely S1's expected shape.
 */
export function summarize(trades) {
  const n = trades.length;
  if (!n) return { n: 0 };

  const rs = trades.map(t => t.R);
  const wins = rs.filter(r => r > 0);
  const losses = rs.filter(r => r <= 0);
  const total = rs.reduce((s, r) => s + r, 0);
  const mean = total / n;
  const sd = Math.sqrt(rs.reduce((s, r) => s + (r - mean) ** 2, 0) / n);

  const byReason = {};
  for (const t of trades) byReason[t.reason] = (byReason[t.reason] ?? 0) + 1;

  const sorted = [...rs].sort((a, b) => a - b);

  return {
    n,
    winRate: +(wins.length / n * 100).toFixed(1),
    expectancyR: +mean.toFixed(3),
    totalR: +total.toFixed(1),
    avgWinR: wins.length ? +(wins.reduce((s, r) => s + r, 0) / wins.length).toFixed(2) : 0,
    avgLossR: losses.length ? +(losses.reduce((s, r) => s + r, 0) / losses.length).toFixed(2) : 0,
    profitFactor: losses.length
      ? +(wins.reduce((s, r) => s + r, 0) / Math.abs(losses.reduce((s, r) => s + r, 0))).toFixed(2)
      : null,
    sdR: +sd.toFixed(2),
    // Standard error on expectancy — the honest read on whether a
    // decile's expectancy is a signal or a small sample.
    seR: +(sd / Math.sqrt(n)).toFixed(3),
    medianR: +sorted[n >> 1].toFixed(2),
    bestR: +sorted[n - 1].toFixed(2),
    worstR: +sorted[0].toFixed(2),
    avgBars: Math.round(trades.reduce((s, t) => s + t.bars, 0) / n),
    byReason,
  };
}
