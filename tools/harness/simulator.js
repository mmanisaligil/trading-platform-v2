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
// Everything the model assumes is a named constant below, because an
// assumption that is not visible in the output cannot be argued with.
// ══════════════════════════════════════════════════════════════════

const O = 1, H = 2, L = 3, C = 4, T_OPEN = 0;

export const COST_DEFAULTS = Object.freeze({
  takerFeePct:  0.0004,   // Binance USDT-M taker, 0.04%
  makerFeePct:  0.0002,   // Binance USDT-M maker, 0.02%
  slippagePct:  0.0002,   // 0.02%, charged only on market fills
  partialAtTp1: 0.5,      // fraction closed at TP1
  timeoutBars:  120,      // abandon a trade that has gone nowhere
  breakEvenAfterTp1: true,
  // 'market' — cross the spread on the bar after the signal. Simple,
  //            always fills, pays taker + slippage.
  // 'limit'  — rest a passive order at the geometry's entry anchor.
  //            Pays maker and no slippage, but only fills if price comes
  //            to it, and the ones that fill are selected for the
  //            pullback having deepened. Both effects are reported.
  entryMode: 'market',
  entryWaitBars: 5,       // limit mode: bars to rest before cancelling
  // Refuse a fill that leaves less than this much room to the stop. See
  // MIN_RISK_ATR in s1-geometry.js -- below it, the round trip can cost
  // more than the entire risk and a normal stop-out prints past -2R.
  minRiskAtr: 0.30,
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

/**
 * Bootstrap confidence interval for the mean.
 *
 * ── Why this and not the standard error ───────────────────────────
 * Trend-following R distributions are violently skewed: [measured] on
 * the 4h pooled run, ONE trade of +46.5R is 48% of the +97.7R total, and
 * the top five sum to 129% of it. The mean's standard error assumes
 * something roughly symmetric and badly understates the uncertainty when
 * a handful of observations carry the result. Resampling makes the
 * dependence visible: if the interval spans zero, the "edge" is a
 * statement about those few trades, not about the strategy.
 *
 * Seeded and deterministic, so a run is reproducible.
 */
export function bootstrapCI(values, iters = 2000, seed = 12345) {
  const n = values.length;
  if (n < 2) return null;
  let x = seed >>> 0;
  const rand = () => {                       // xorshift32
    x ^= x << 13; x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5;  x >>>= 0;
    return x / 4294967296;
  };
  const means = new Array(iters);
  for (let b = 0; b < iters; b++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += values[(rand() * n) | 0];
    means[b] = s / n;
  }
  means.sort((a, b) => a - b);
  return {
    lo: +means[Math.floor(iters * 0.025)].toFixed(3),
    hi: +means[Math.floor(iters * 0.975)].toFixed(3),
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
    ci95: bootstrapCI(rs),
    // Share of total R carried by the single best trade. A strategy whose
    // result rests on one observation has not been demonstrated.
    topTradeShare: total !== 0 ? +(Math.max(...rs) / total).toFixed(3) : null,
    medianR: +sorted[n >> 1].toFixed(2),
    bestR: +sorted[n - 1].toFixed(2),
    worstR: +sorted[0].toFixed(2),
    avgBars: Math.round(trades.reduce((s, t) => s + t.bars, 0) / n),
    byReason,
  };
}
