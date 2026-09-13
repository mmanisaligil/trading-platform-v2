// ══════════════════════════════════════════════════════════════════
// LIVE · HIGHER-TIMEFRAME WINDOW AS OF A PRIMARY BAR
//
// The browser-safe twin of tools/harness/htf-align.js (which the paper book
// fingerprints, so it is mirrored here rather than edited). Same rule, same
// output: the closed HTF bars as of the primary bar's close, plus the FORMING
// HTF bar rebuilt from the primary bars that have closed inside it. Live never
// uses the exchange's own forming HTF candle — it has already absorbed ticks
// from the still-open primary bar, which the backtest never saw.
//
// test/live-parity.test.js pins this against replay() bar for bar.
// ══════════════════════════════════════════════════════════════════

import { intervalMs } from '../config/intervals.js';

const T_OPEN = 0, O = 1, H = 2, L = 3, C = 4, V = 5, T_CLOSE = 6,
      QV = 7, TRADES = 8, TB_BASE = 9, TB_QUOTE = 10;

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
    htfOpenTime, first[O], String(high), String(low), last[C], String(vol),
    htfOpenTime + htfStep - 1, String(qvol), trades, String(tbb), String(tbq), '0',
  ];
}

/**
 * htfWindowAt({ primaryKlines, i, primaryTf, htfKlines, htfTf, window }) → kline[] | null
 * htfKlines may contain bars that close after bar i; they are ignored.
 */
export function htfWindowAt({ primaryKlines, i, primaryTf, htfKlines, htfTf, window = 400 }) {
  if (!htfTf || !htfKlines?.length) return null;
  const p = intervalMs(primaryTf), htfStep = intervalMs(htfTf);
  if (htfStep % p !== 0) throw new Error(`[htf-forming] ${htfTf} is not a whole multiple of ${primaryTf}`);

  const bar = primaryKlines[i];
  if (!bar) return null;
  const closeTime = bar[T_CLOSE];

  let cursor = 0;                                   // count of HTF bars closed by now
  while (cursor < htfKlines.length && htfKlines[cursor][T_CLOSE] <= closeTime) cursor++;
  const closed = htfKlines.slice(Math.max(0, cursor - window), cursor);

  const htfOpenTime = Math.floor(bar[T_OPEN] / htfStep) * htfStep;
  const members = [];
  for (let j = i; j >= 0; j--) {
    if (primaryKlines[j][T_OPEN] < htfOpenTime) break;
    members.push(primaryKlines[j]);
  }
  if (!members.length) return closed.length ? closed : null;
  members.reverse();

  if (closed.length && closed[closed.length - 1][T_OPEN] >= htfOpenTime) return closed;
  return [...closed, aggregate(members, htfOpenTime, htfStep)].slice(-window);
}
