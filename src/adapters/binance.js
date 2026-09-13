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
export const FSTREAM = 'wss://fstream.binance.com';
export const WEIGHT_LIMIT_1M = 2400;          // USDT-M request-weight budget per minute
const K_CLOSE_TIME = 6;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Request weight used in the current minute, as Binance reports it — when the
// browser is allowed to read the header (CORS may hide it; then this stays 0
// and the scan queue falls back to fixed pacing).
let lastWeight = { weight: 0, at: 0 };
export const usedWeight = () => (Date.now() - lastWeight.at < 60_000 ? lastWeight.weight : 0);

/** GET a public fapi endpoint. Honors 429/418 back-off; throws on anything else non-OK. */
export async function getJSON(path, params = {}, { retries = 3 } = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = `${FAPI}${path}${qs ? `?${qs}` : ''}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    const w = parseInt(res.headers.get('x-mbx-used-weight-1m') ?? '', 10);
    if (Number.isFinite(w)) lastWeight = { weight: w, at: Date.now() };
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

/**
 * fetchUniverse() → [{ rank, symbol, price, open, chgPct, quoteVol, funding, nextFundingAt }]
 * Every TRADING USDT-quoted PERPETUAL, by 24h quote volume. Three calls (weight ≈ 51).
 */
export async function fetchUniverse() {
  const [info, tickers, premium] = await Promise.all([
    getJSON('/fapi/v1/exchangeInfo'),
    getJSON('/fapi/v1/ticker/24hr'),
    getJSON('/fapi/v1/premiumIndex'),
  ]);
  const tradable = new Set(info.symbols
    .filter(s => s.contractType === 'PERPETUAL' && s.quoteAsset === 'USDT' && s.status === 'TRADING')
    .map(s => s.symbol));
  const funding = new Map(premium.map(p => [p.symbol, p]));
  return tickers
    .filter(t => tradable.has(t.symbol))
    .map(t => ({
      symbol: t.symbol,
      price: parseFloat(t.lastPrice),
      open: parseFloat(t.openPrice),
      chgPct: parseFloat(t.priceChangePercent),
      quoteVol: parseFloat(t.quoteVolume),
      funding: funding.has(t.symbol) ? parseFloat(funding.get(t.symbol).lastFundingRate) : null,
      nextFundingAt: funding.get(t.symbol)?.nextFundingTime ?? null,
    }))
    .sort((a, b) => b.quoteVol - a.quoteVol)
    .map((u, i) => ({ rank: i + 1, ...u }));
}

/**
 * openMiniTickerStream({ onTickers, onStatus }) → close()
 * All-market 24h mini tickers, ~1/s. Reconnects with back-off and treats a
 * silent socket as dead after 15s — v0.8's sockets did neither and kept
 * rendering frozen prices (audit M-04).
 */
export function openMiniTickerStream({ onTickers, onStatus = () => {} }) {
  let ws = null, closed = false, retry = 0, lastMsg = 0;
  const connect = () => {
    if (closed) return;
    onStatus('connecting');
    ws = new WebSocket(`${FSTREAM}/ws/!miniTicker@arr`);
    ws.onopen = () => { retry = 0; onStatus('live'); };
    ws.onmessage = (ev) => {
      lastMsg = Date.now();
      let arr;
      try { arr = JSON.parse(ev.data); } catch { return; }
      if (Array.isArray(arr)) onTickers(arr.map(t => ({ symbol: t.s, price: +t.c, open: +t.o, quoteVol: +t.q })));
    };
    ws.onerror = () => onStatus('error');
    ws.onclose = () => {
      if (closed) return;
      onStatus('reconnecting');
      setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++));
    };
  };
  const watchdog = setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN && lastMsg && Date.now() - lastMsg > 15_000) { onStatus('stale'); ws.close(); }
  }, 5000);
  connect();
  return () => { closed = true; clearInterval(watchdog); ws?.close(); };
}

/** Server clock + round-trip, for the connection status dot. */
export async function ping() {
  const t0 = performance.now();
  const { serverTime } = await getJSON('/fapi/v1/time');
  return { serverTime, rttMs: Math.round(performance.now() - t0), skewMs: serverTime - Date.now() };
}
