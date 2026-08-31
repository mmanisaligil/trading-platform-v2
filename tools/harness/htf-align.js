// ══════════════════════════════════════════════════════════════════
// HARNESS · HIGHER-TIMEFRAME ALIGNMENT
//
// ── The lookahead defect this replaces ────────────────────────────
// v0.8's harness aligned the HTF with `getHTFBarIndex`, which returns
// the largest HTF openTime ≤ the primary openTime — the HTF bar the
// primary bar sits INSIDE, still forming — and then analysed
// `htfKlines.slice(0, idx + 1)`, i.e. that bar with its FINAL high, low
// and close.
//
// Replaying a 1h bar at 04:00 therefore handed the engine the completed
// 04:00–08:00 4h candle. Four hours of future price, on every bar,
// biased toward whatever the HTF was about to do. Every HTF-aligned
// backtest result in the calibration lineage carries it.
//
// Live has no such knowledge: the panel fetches the last N HTF candles
// and the newest one is PARTIAL — open and high/low/close-so-far.
//
// So the harness must not use the closed HTF bar, and must not drop it
// either (that would be a third behaviour, matching neither). It
// reconstructs exactly what live would have seen: the closed HTF bars,
// plus a forming bar aggregated from the primary bars that have closed
// inside it. On aligned pairs (15m→1h, 1h→4h, 4h→1d) the aggregation is
// exact, not an approximation.
// ══════════════════════════════════════════════════════════════════

import { intervalMs } from '../lib/binance.js';

// Binance kline layout.
const T_OPEN = 0, O = 1, H = 2, L = 3, C = 4, V = 5, T_CLOSE = 6,
      QV = 7, TRADES = 8, TB_BASE = 9, TB_QUOTE = 10;

/**
 * assertAligned(primary, htf) — the aggregation is only exact when the
 * HTF is a whole multiple of the primary TF. Throws rather than silently
 * producing a mis-bucketed forming bar.
 */
export function assertAligned(primaryTf, htfTf) {
  const p = intervalMs(primaryTf), h = intervalMs(htfTf);
  if (h % p !== 0) {
    throw new Error(`[htf-align] ${htfTf} is not a whole multiple of ${primaryTf} — forming-bar aggregation would be inexact`);
  }
  return h / p;
}

/** Aggregate closed primary bars into one synthetic HTF bar. */
function aggregate(bars, htfOpenTime, htfStep) {
  let high = -Infinity, low = Infinity, vol = 0, qvol = 0, trades = 0, tbb = 0, tbq = 0;
  for (const b of bars) {
    const h = +b[H], l = +b[L];
    if (h > high) high = h;
    if (l < low)  low  = l;
    vol    += +b[V];
    qvol   += +b[QV];
    trades += +b[TRADES];
    tbb    += +b[TB_BASE];
    tbq    += +b[TB_QUOTE];
  }
  const first = bars[0], last = bars[bars.length - 1];
  return [
    htfOpenTime,
    first[O],
    String(high),
    String(low),
    last[C],
    String(vol),
    htfOpenTime + htfStep - 1,
    String(qvol),
    trades,
    String(tbb),
    String(tbq),
    '0',
  ];
}

/**
 * makeHtfAligner({ primaryKlines, primaryTf, htfKlines, htfTf, window, forming })
 *   → (primaryIndex) => htfKlines slice as of that bar, or null
 *
 * `window` is the bar count live requests for the HTF (TFC[htfTf].candles),
 * so the HTF analysis sees the same history depth as live. `forming: false`
 * drops the partial bar instead of synthesising it — for measuring the
 * difference, not for calibration runs.
 *
 * The cursor only ever moves forward, so a full replay costs one pass over
 * the HTF series rather than a binary search per bar.
 */
export function makeHtfAligner({ primaryKlines, primaryTf, htfKlines, htfTf, window = 400, forming = true }) {
  if (!htfTf || !htfKlines?.length) return () => null;
  assertAligned(primaryTf, htfTf);

  const htfStep = intervalMs(htfTf);
  let cursor = 0;   // count of HTF bars whose close is in the past

  return function htfAt(i) {
    const bar = primaryKlines[i];
    if (!bar) return null;
    const closeTime = bar[T_CLOSE];

    // Advance over every HTF bar that has fully closed by now. A bar is
    // closed once its (inclusive) closeTime is at or before ours.
    while (cursor < htfKlines.length && htfKlines[cursor][T_CLOSE] <= closeTime) cursor++;

    const closed = htfKlines.slice(Math.max(0, cursor - window), cursor);
    if (!forming) return closed.length ? closed : null;

    // The forming HTF bar: the one open right now. Rebuild it from the
    // primary bars that have closed inside it — this is the partial
    // candle live would be looking at.
    const htfOpenTime = Math.floor(bar[T_OPEN] / htfStep) * htfStep;
    const members = [];
    for (let j = i; j >= 0; j--) {
      if (primaryKlines[j][T_OPEN] < htfOpenTime) break;
      members.push(primaryKlines[j]);
    }
    if (!members.length) return closed.length ? closed : null;
    members.reverse();

    const partial = aggregate(members, htfOpenTime, htfStep);

    // Guard: if the closed set already contains this bar, the series are
    // misaligned and appending would duplicate it.
    if (closed.length && closed[closed.length - 1][T_OPEN] >= htfOpenTime) {
      return closed;
    }
    return [...closed, partial].slice(-window);
  };
}
