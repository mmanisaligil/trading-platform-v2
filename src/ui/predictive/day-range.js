// How far a coin usually moves in the next 24 hours, and how often that range held on each of the last 30 UTC days.
// Size only: no direction, no signal. The method and its one sealed test: docs/research/2027-01-01-range/.
// Pure: closed hourly bars in, numbers out.

import { INTERVAL_MS } from '../../config/intervals.js';

const HOUR = INTERVAL_MS['1h'], DAY = INTERVAL_MS['1d'], MONTH_HOURS = 720;

/** Learned on prices up to August 2026 (repair.json; test/day-range.test.js compares them). Never tuned here. */
export const WEIGHTS = { constant: -1.2191186543572234, day: 0.396640380677914, week: 0.32328635203018563, month: 0.16751334592203135 };
export const FACTOR = 1.9219492450212452;

/** What the sealed test found, 4 September to 31 December 2026 (result-sealed.json). */
export const TESTED = { top: 50, days: 119, held: 0.8003361344537815, own: { BTCUSDT: 95, ETHUSDT: 93 } };

export const MIN_AGE_DAYS = 121;
export const RECORD_DAYS = 30;
/** The record starts at a UTC midnight up to 23 hours back, and its first day needs a month of moves before it. */
export const HOURS_NEEDED = 23 + RECORD_DAYS * 24 + MONTH_HOURS + 1;

/** Ordinary perpetuals that aren't coins: indexes, a stablecoin, gold tokens. Stock contracts never reach the pair list. */
export const NOT_COINS = new Set(['ALLUSDT', 'BTCDOMUSDT', 'DEFIUSDT', 'USDCUSDT', 'PAXGUSDT', 'XAUTUSDT']);

/** symbol → its place by volume among the coins of the pair list. Absent = not a coin of the list, so it gets no range. */
export const coinRanks = (universe) => new Map(universe.filter(u => !NOT_COINS.has(u.symbol)).map((u, i) => [u.symbol, i + 1]));

/** Bars → one slot an hour. A missing hour stays NaN, so a hole never shifts the windows. */
function grid(klines) {
  const first = klines[0][0], n = Math.round((klines.at(-1)[0] - first) / HOUR) + 1;
  const high = new Float64Array(n).fill(NaN), low = high.slice(), close = high.slice();
  for (const [opened, , h, l, c] of klines) {
    const i = Math.round((opened - first) / HOUR);
    if (+c > 0) { close[i] = +c; high[i] = +h; low[i] = +l; }
  }
  return { first, n, high, low, close };
}

/** Mean squared hourly move of the `hours` before slot i. NaN when the prices start later or more than a tenth is missing. */
function variance(g, i, hours) {
  let sum = 0, seen = 0;
  if (i < hours) return NaN;
  for (let k = Math.max(1, i - hours); k < i; k++) {
    const r = Math.log(g.close[k] / g.close[k - 1]);
    if (!Number.isNaN(r)) { sum += r * r; seen++; }
  }
  return seen >= 0.9 * hours ? sum / seen : NaN;
}

/** Width of the 24 hours that begin with slot i, as a log move to either side. Reads only the slots before i. */
function widthAt(g, i) {
  const [d, w, m] = [24, 168, MONTH_HOURS].map(h => variance(g, i, h));
  if (!(d > 0 && w > 0 && m > 0 && g.close[i - 1] > 0)) return NaN;
  return Math.sqrt(Math.exp(WEIGHTS.constant + WEIGHTS.day * Math.log(d) + WEIGHTS.week * Math.log(w) + WEIGHTS.month * Math.log(m)) * 24) * FACTOR;
}

/** One past day: did the price stay inside the range known at its start? Unknown when hours are missing and no edge was passed. */
function judge(g, i) {
  const width = widthAt(g, i), start = g.close[i - 1];
  let hi = start, lo = start, seen = 0;
  for (let k = i; k < i + 24; k++) if (g.close[k] > 0) { hi = Math.max(hi, g.high[k]); lo = Math.min(lo, g.low[k]); seen++; }
  const above = Math.log(hi / start) > width, below = Math.log(start / lo) > width;
  const state = above && below ? 'both' : above ? 'above' : below ? 'below' : Number.isNaN(width) || seen < 24 ? 'unknown' : 'held';
  return { at: g.first + i * HOUR, width, state };
}

/**
 * dayRange(klines) → { from, until, start, width, high, low, upPct, downPct, days, held, judged }
 * klines: closed 1h bars, ascending; HOURS_NEEDED of them for the full record.
 * from = the close of the newest bar. width is NaN when too much of the last month is missing.
 * days = the last RECORD_DAYS whole UTC days, oldest first, { at, width, state: held | above | below | both | unknown }.
 */
export function dayRange(klines) {
  const g = grid(klines), from = g.first + g.n * HOUR, width = widthAt(g, g.n), start = g.close[g.n - 1];
  const midnight = Math.floor(from / DAY) * DAY, days = [];
  for (let d = RECORD_DAYS; d >= 1; d--) {
    const i = (midnight - d * DAY - g.first) / HOUR;
    days.push(i >= 1 ? judge(g, i) : { at: midnight - d * DAY, width: NaN, state: 'unknown' });
  }
  return {
    from, until: from + DAY, start, width, high: start * Math.exp(width), low: start * Math.exp(-width),
    upPct: Math.expm1(width) * 100, downPct: -Math.expm1(-width) * 100,
    days, held: days.filter(d => d.state === 'held').length, judged: days.filter(d => d.state !== 'unknown').length,
  };
}
