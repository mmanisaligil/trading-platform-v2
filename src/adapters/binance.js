// ══════════════════════════════════════════════════════════════════
// ADAPTER · BINANCE USDT-M PERPETUALS  (browser — fetch only, no fs)
//
// The panel's only market-data source. One exchange, one instrument class:
// v0.8's Watchdog priced Binance-computed levels against a live Bybit ticker
// (audit H-06). Perp (fapi), never spot (audit H-01).
//
// CLOSED BARS ONLY. The in-progress candle mutates until it closes; the
// engine never evaluates it, exactly as tools/lib/binance.js drops it for the
// harness. The forming higher-timeframe bar is rebuilt from closed primary
// bars in src/live/htf-forming.js, not taken from the exchange.
//
// Read-only public endpoints. There is no order path, no key, no signing.
// ══════════════════════════════════════════════════════════════════

import { intervalMs } from '../config/intervals.js';

export const FAPI = 'https://fapi.binance.com';
const K_CLOSE_TIME = 6;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** GET a public fapi endpoint. Honors 429/418 back-off; throws on anything else non-OK. */
export async function getJSON(path, params = {}, { retries = 3 } = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = `${FAPI}${path}${qs ? `?${qs}` : ''}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    if ((res.status === 429 || res.status === 418) && attempt < retries) {
      const ra = parseInt(res.headers.get('retry-after') ?? '', 10);
      await sleep(Number.isFinite(ra) ? ra * 1000 : 1000 * 2 ** attempt);
      continue;
    }
    if (!res.ok) throw new Error(`[binance] ${path} HTTP ${res.status}`);
    return res.json();
  }
}

/**
 * fetchClosedKlines(symbol, interval, count, now) → the newest `count` CLOSED bars, ascending.
 * Requests one extra bar because the newest one Binance returns is usually still forming.
 */
export async function fetchClosedKlines(symbol, interval, count, now = Date.now()) {
  intervalMs(interval);                                   // validates the interval
  const limit = Math.min(count + 1, 1500);
  const rows = await getJSON('/fapi/v1/klines', { symbol, interval, limit });
  return rows.filter(k => k[K_CLOSE_TIME] + 1 <= now).slice(-count);
}

/** Server clock + round-trip, for the connection status dot. */
export async function ping() {
  const t0 = performance.now();
  const { serverTime } = await getJSON('/fapi/v1/time');
  return { serverTime, rttMs: Math.round(performance.now() - t0), skewMs: serverTime - Date.now() };
}
