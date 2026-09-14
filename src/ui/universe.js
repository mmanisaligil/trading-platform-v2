// The USDT-M universe, fetched once and shared by TradeRecon and Watchdog
// (5-minute TTL). `force` refetches — the UNIVERSE button. A failed fetch is
// not cached, so the next caller retries.

import { fetchUniverse } from '../adapters/binance.js';

const TTL_MS = 5 * 60_000;
let cache = null;                                   // { at, promise }

export function getUniverse({ force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.promise;
  const promise = fetchUniverse();
  cache = { at: Date.now(), promise };
  promise.catch(() => { if (cache?.promise === promise) cache = null; });
  return promise;
}
