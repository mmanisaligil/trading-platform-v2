// Loads the 24-hour range of one coin through the panel's shared request queue and keeps it until the next hour closes.

import { fetchClosedKlines } from '../../adapters/binance.js';
import { INTERVAL_MS } from '../../config/intervals.js';
import { dayRange, HOURS_NEEDED, MIN_AGE_DAYS } from './day-range.js';

const HOUR = INTERVAL_MS['1h'];

/**
 * createRangeLoader({ queue }) → { get, isFresh, load }
 * A record: { symbol, state, from, … }. state: 'ready' (with dayRange's fields), 'young' (under MIN_AGE_DAYS of history,
 * with `age` in days) or 'gaps' (too many hours missing). load() rejects when a request fails; the older record stays.
 */
export function createRangeLoader({ queue, fetchBars = fetchClosedKlines, now = Date.now }) {
  const cache = new Map(), inFlight = new Map(), grown = new Set();   // grown: old enough, which stays true

  const isFresh = (rec) => !!rec && rec.from === Math.floor(now() / HOUR) * HOUR;

  async function run(symbol) {
    if (!grown.has(symbol)) {
      const days = await queue.push(() => fetchBars(symbol, '1d', MIN_AGE_DAYS));
      if (days.length < MIN_AGE_DAYS) return { symbol, state: 'young', age: days.length, from: Math.floor(now() / HOUR) * HOUR };
      grown.add(symbol);
    }
    const klines = await queue.push(() => fetchBars(symbol, '1h', HOURS_NEEDED));
    if (!klines.length) throw new Error(`no hourly prices for ${symbol}`);
    const range = dayRange(klines);
    return { symbol, state: range.width > 0 ? 'ready' : 'gaps', ...range };
  }

  function load(symbol) {
    const have = cache.get(symbol);
    if (isFresh(have)) return Promise.resolve(have);
    if (!inFlight.has(symbol)) inFlight.set(symbol, run(symbol).then(rec => { cache.set(symbol, rec); return rec; }).finally(() => inFlight.delete(symbol)));
    return inFlight.get(symbol);
  }

  return { get: (symbol) => cache.get(symbol) ?? null, isFresh, load };
}
