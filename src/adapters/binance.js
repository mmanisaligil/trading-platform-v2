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
import { isUsEquityPerp, parseEquityPerp } from '../stocks/instruments.js';

export const FAPI = 'https://fapi.binance.com';
export const FSTREAM = 'wss://fstream.binance.com';
// Stream routing, measured 2026-09-13/14 from node (a probe of each path,
// counting event types): market-data streams — 24h mini tickers, the
// all-market ticker array, mark price, klines, aggTrade, forceOrder (the
// all-market array confirmed; per-symbol routed with its category) — are
// delivered ONLY under /market; book tickers and partial depth (depth10)
// ONLY under /public (book tickers also on the legacy root). The legacy
// /ws/!miniTicker@arr still accepts the connection and then sends nothing,
// which is why liveness is judged on data, not on the handshake (openStream).
export const FSTREAM_MARKET = `${FSTREAM}/market`;
export const FSTREAM_PUBLIC = `${FSTREAM}/public`;
export const WEIGHT_LIMIT_1M = 2400;          // USDT-M request-weight budget per minute
const K_CLOSE_TIME = 6;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Request weight used in the current minute, as Binance reports it — when the
// browser is allowed to read the header (CORS may hide it; then this stays 0
// and the scan queue falls back to fixed pacing).
let lastWeight = { weight: 0, at: 0 };
const minuteOf = (ms) => Math.floor(ms / 60_000);         // Binance resets the count on the clock minute
export const usedWeight = () => (minuteOf(Date.now()) === minuteOf(lastWeight.at) ? lastWeight.weight : 0);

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
 * openStream(url, { onMessage, onStatus, staleMs }) → close()
 * A reconnecting WebSocket: exponential back-off on close, and a silent
 * socket is treated as dead after `staleMs` — v0.8's sockets did neither and
 * kept rendering frozen prices (audit M-04). Messages arrive JSON-parsed.
 *
 * Status is honest about DATA, not the handshake: 'connecting' → 'waiting'
 * (open, nothing received yet) → 'live' (first message) → 'stale' /
 * 'reconnecting' / 'error'. A socket that opens and never delivers is stale
 * after `staleMs` like any other silent socket; it is never reported live.
 */
export function openStream(url, { onMessage, onStatus = () => {}, staleMs = 15_000, WebSocketImpl = globalThis.WebSocket } = {}) {
  let ws = null, closed = false, retry = 0, lastMsg = 0, openedAt = 0, receiving = false;
  const connect = () => {
    if (closed) return;
    lastMsg = 0; openedAt = 0; receiving = false;
    onStatus('connecting');
    ws = new WebSocketImpl(url);
    ws.onopen = () => { openedAt = Date.now(); onStatus('waiting'); };
    ws.onmessage = (ev) => {
      lastMsg = Date.now();
      if (!receiving) { receiving = true; retry = 0; onStatus('live'); }
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      onMessage(msg);
    };
    ws.onerror = () => onStatus('error');
    ws.onclose = () => {
      if (closed) return;
      onStatus('reconnecting');
      setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++));
    };
  };
  const check = setInterval(() => {
    const since = lastMsg || openedAt;               // silent since the last message, or since open
    if (ws?.readyState === 1 && since && Date.now() - since > staleMs) { onStatus('stale'); ws.close(); }
  }, Math.min(5000, Math.max(10, staleMs / 3)));
  connect();
  return () => { closed = true; clearInterval(check); ws?.close(); };
}

/** All-market 24h mini tickers, ~1/s → onTickers([{ symbol, price, open, quoteVol }]). */
export function openMiniTickerStream({ onTickers, onStatus }) {
  return openStream(`${FSTREAM_MARKET}/ws/!miniTicker@arr`, {
    onStatus,
    onMessage: (arr) => { if (Array.isArray(arr)) onTickers(arr.map(t => ({ symbol: t.s, price: +t.c, open: +t.o, quoteVol: +t.q }))); },
  });
}

/**
 * openSymbolStream(symbol, tf, handlers) → close()
 * One pair's live feed: 24h mini ticker, mark/index/funding (1s) and the
 * FORMING kline of `tf` on the /market route; best bid/ask on /public. The
 * forming kline is display only — the engine only ever evaluates closed bars.
 * Status is combined: 'live' only while BOTH sockets deliver, so the caller's
 * REST fallback also covers a dead book feed.
 *   onTicker({ last, open, high, low, quoteVol }) · onBook({ bid, ask })
 *   onMark({ mark, index, funding, nextFundingAt }) · onKline({ bar, closed })
 */
export function openSymbolStream(symbol, tf, { onTicker, onBook, onMark, onKline, onStatus }) {
  const s = symbol.toLowerCase();
  return openCombined([
    {
      url: `${FSTREAM_MARKET}/stream?streams=${s}@miniTicker/${s}@markPrice@1s/${s}@kline_${tf}`,
      onMessage: (msg) => {
        const d = msg?.data;
        if (!d) return;
        if (d.e === '24hrMiniTicker') onTicker?.({ last: +d.c, open: +d.o, high: +d.h, low: +d.l, quoteVol: +d.q });
        else if (d.e === 'markPriceUpdate') onMark?.({ mark: +d.p, index: +d.i, funding: +d.r, nextFundingAt: d.T });
        else if (d.e === 'kline') {
          const k = d.k;
          onKline?.({ bar: [k.t, k.o, k.h, k.l, k.c, k.v, k.T, k.q, k.n, k.V, k.Q, '0'], closed: !!k.x });
        }
      },
    },
    {
      url: `${FSTREAM_PUBLIC}/stream?streams=${s}@bookTicker`,
      onMessage: (msg) => { const d = msg?.data; if (d?.e === 'bookTicker') onBook?.({ bid: +d.b, ask: +d.a }); },
    },
  ], onStatus);
}

/**
 * openOrderFlowStream(symbol, handlers) → close()
 * Live microstructure for the Predictive Engine (display only): aggregate
 * trades and liquidations on /market, the top-10 book snapshot on /public.
 *   onTrade({ id, price, qty, buyerIsMaker, time }) · onDepth({ bids, asks, time })
 *   onLiquidation({ side, price, qty, time })  side SELL = a long was liquidated
 * The trade socket gets a long stale window: a quiet alt can go a minute
 * without a print, and that is not a dead feed.
 */
export function openOrderFlowStream(symbol, { onTrade, onDepth, onLiquidation, onStatus }) {
  const s = symbol.toLowerCase();
  return openCombined([
    {
      url: `${FSTREAM_MARKET}/stream?streams=${s}@aggTrade/${s}@forceOrder`,
      staleMs: 60_000,
      onMessage: (msg) => {
        const d = msg?.data;
        if (!d) return;
        if (d.e === 'aggTrade') onTrade?.({ id: d.a, price: +d.p, qty: +d.q, buyerIsMaker: !!d.m, time: d.T });
        else if (d.e === 'forceOrder') {
          const o = d.o;
          onLiquidation?.({ side: o.S, price: +(o.ap || o.p), qty: +(o.z || o.q), time: o.T });
        }
      },
    },
    {
      url: `${FSTREAM_PUBLIC}/stream?streams=${s}@depth10@500ms`,
      onMessage: (msg) => { const d = msg?.data; if (d?.e === 'depthUpdate') onDepth?.({ bids: d.b, asks: d.a, time: d.T ?? d.E }); },
    },
  ], onStatus);
}

/**
 * openCombined(specs, onStatus) → close()
 * Several openStream sockets reported as ONE status — the worst of them, so
 * 'live' means every feed on screen is delivering.
 */
function openCombined(specs, onStatus = () => {}) {
  const RANK = ['error', 'stale', 'reconnecting', 'connecting', 'waiting', 'live'];
  const states = specs.map(() => 'connecting');
  let last = null;
  const emit = () => {
    const worst = RANK[Math.min(...states.map(s => RANK.indexOf(s)))];
    if (worst !== last) { last = worst; onStatus(worst); }
  };
  const closers = specs.map((sp, i) => openStream(sp.url, {
    onMessage: sp.onMessage,
    staleMs: sp.staleMs,
    onStatus: (s) => { states[i] = s; emit(); },
  }));
  return () => closers.forEach(close => close());
}

/** Top-of-book snapshot (weight 2) — the depth fallback when the stream is not delivering. */
export async function fetchDepth(symbol, limit = 10) {
  const r = await getJSON('/fapi/v1/depth', { symbol, limit });
  return { bids: r.bids, asks: r.asks, time: r.T ?? r.E ?? Date.now() };
}

/** The most recent aggregate trades (weight 20) — a SAMPLE, used only as the CVD fallback. */
export async function fetchAggTrades(symbol, limit = 500) {
  const rows = await getJSON('/fapi/v1/aggTrades', { symbol, limit });
  return rows.map(t => ({ id: t.a, price: +t.p, qty: +t.q, buyerIsMaker: !!t.m, time: t.T }));
}

/** The current (usually still forming) kline of `interval` — display only, never fed to the engine. */
export async function fetchFormingKline(symbol, interval) {
  const rows = await getJSON('/fapi/v1/klines', { symbol, interval, limit: 1 });
  return rows[0] ?? null;
}

/** Every symbol's 24h ticker (weight 40) — the price fallback when the stream is not delivering. */
export async function fetchTickers24h() {
  const rows = await getJSON('/fapi/v1/ticker/24hr');
  return rows.map(t => ({ symbol: t.symbol, price: +t.lastPrice, open: +t.openPrice, quoteVol: +t.quoteVolume }));
}

/** One pair's REST snapshot, so the ticker renders before the stream's first message. */
export async function fetchSymbolSnapshot(symbol) {
  const [t, p, b] = await Promise.all([
    getJSON('/fapi/v1/ticker/24hr', { symbol }),
    getJSON('/fapi/v1/premiumIndex', { symbol }),
    getJSON('/fapi/v1/ticker/bookTicker', { symbol }),
  ]);
  return {
    last: +t.lastPrice, open: +t.openPrice, high: +t.highPrice, low: +t.lowPrice, quoteVol: +t.quoteVolume,
    mark: +p.markPrice, index: +p.indexPrice, funding: +p.lastFundingRate, nextFundingAt: p.nextFundingTime,
    bid: +b.bidPrice, ask: +b.askPrice,
  };
}

/** Server clock + round-trip, for the connection status dot. */
export async function ping() {
  const t0 = performance.now();
  const { serverTime } = await getJSON('/fapi/v1/time');
  return { serverTime, rttMs: Math.round(performance.now() - t0), skewMs: serverTime - Date.now() };
}

// ── US-equity TradFi perps (the stock track's venue) ──────────────
// exchangeInfo is ~1 MB and changes only on listings, so it is fetched once
// an hour; prices, marks, funding and the book are fetched together on each
// refresh (all-market endpoints: weight ≈ 1 + 40 + 10 + 5).

let equityInfo = null;                                  // { at, promise }
function equityContracts() {
  if (equityInfo && Date.now() - equityInfo.at < 3_600_000) return equityInfo.promise;
  const promise = getJSON('/fapi/v1/exchangeInfo').then(info => new Map(info.symbols
    .filter(s => s.status === 'TRADING' && isUsEquityPerp(s))
    .map(s => [s.symbol, parseEquityPerp(s)])));
  equityInfo = { at: Date.now(), promise };
  promise.catch(() => { if (equityInfo?.promise === promise) equityInfo = null; });
  return promise;
}

/**
 * fetchEquityPerps() → Map(symbol → { …contract facts, price, mark, index, chgPct, quoteVol, funding, nextFundingAt, bid, ask })
 * Every TRADING US-equity TradFi perp.
 */
export async function fetchEquityPerps() {
  const [contracts, tickers, premium, book] = await Promise.all([
    equityContracts(), getJSON('/fapi/v1/ticker/24hr'), getJSON('/fapi/v1/premiumIndex'), getJSON('/fapi/v1/ticker/bookTicker'),
  ]);
  const t = new Map(tickers.map(x => [x.symbol, x]));
  const p = new Map(premium.map(x => [x.symbol, x]));
  const b = new Map(book.map(x => [x.symbol, x]));
  const out = new Map();
  for (const [sym, c] of contracts) {
    const tk = t.get(sym), pm = p.get(sym), bk = b.get(sym);
    out.set(sym, {
      ...c,
      price: tk ? parseFloat(tk.lastPrice) : null,
      chgPct: tk ? parseFloat(tk.priceChangePercent) : null,
      quoteVol: tk ? parseFloat(tk.quoteVolume) : null,
      mark: pm ? parseFloat(pm.markPrice) : null,
      index: pm ? parseFloat(pm.indexPrice) : null,
      funding: pm ? parseFloat(pm.lastFundingRate) : null,
      nextFundingAt: pm?.nextFundingTime ?? null,
      bid: bk ? parseFloat(bk.bidPrice) : null,
      ask: bk ? parseFloat(bk.askPrice) : null,
    });
  }
  return out;
}
