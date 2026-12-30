// ══════════════════════════════════════════════════════════════════
// LAB · ONE DAY OF A STOCK THAT JUMPED OVERNIGHT          (pure, except days())
//
// bars: Float32 [minute, o, h, l, c, v], minute counted from 08:00 New York time, from fetch-jumpers.js.
//   seen()    what could be known at a minute
//   short()   what a short sold after that minute earned, with a stop, halts and the way out
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';

export const OPEN = 90, W = 6;                             // 09:30 is minute 90
const DIR = 'data/equity/jumpers';

/** Every day on file: { date, list: [{ sym, gap, dv, bars }] }. */
export function* jumpDays() {
  for (const f of fs.readdirSync(DIR).filter(x => /^\d{4}-\d\d-\d\d\.json$/.test(x)).sort()) {
    const b = fs.readFileSync(`${DIR}/${f.replace('.json', '.bin')}`), all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    yield { date: f.slice(0, 10), list: JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8')).map(({ from, to, ...x }) => ({ ...x, bars: all.subarray(from * W, to * W) })) };
  }
}

/** What had printed before `minute`: { dollars, price, open, before, low, high }, the last two of regular hours. null when nothing traded in regular hours yet. A bar is known when its minute is over. */
export function seen(bars, minute) {
  let dollars = 0, price = 0, open = 0, before = 0, low = Infinity, high = 0;
  for (let r = 0; r < bars.length && bars[r] + 1 <= minute; r += W) {
    const d = bars[r + 4] * bars[r + 5];
    dollars += d;
    if (bars[r] < OPEN) before += d;
    else { open ||= bars[r + 1]; price = bars[r + 4]; high = Math.max(high, bars[r + 2]); low = Math.min(low, bars[r + 3]); }
  }
  return open > 0 ? { dollars, price, open, before, low, high } : null;
}

/**
 * short(bars, { from, wait, to, stop }) → { entry, exit, in, out, how } or null when no trade came within `wait` minutes.
 * Sold at the first price from minute `from` on. A stop is charged the highest price of the minute in which its level was reached:
 * the worst case, because prices run through a stop. Otherwise bought back at the first price from minute `to` on.
 * how: 'stop', 'time', or 'stuck' when nothing traded any more from `to` on; then exit is the last price, and the caller has to
 * find a later one.
 */
export function short(bars, { from, wait = 5, to, stop = Infinity }) {
  let r = 0;
  while (r < bars.length && bars[r] < from) r += W;
  if (r >= bars.length || bars[r] > from + wait || bars[r] >= to) return null;
  const entry = bars[r + 1], level = entry * (1 + stop), start = bars[r];
  for (; r < bars.length; r += W) {
    if (bars[r] >= to) return { entry, exit: bars[r + 1], in: start, out: bars[r], how: 'time' };
    if (bars[r + 2] >= level) return { entry, exit: bars[r + 2], in: start, out: bars[r], how: 'stop' };
  }
  return { entry, exit: bars[bars.length - W + 4], in: start, out: bars[bars.length - W], how: 'stuck' };
}
