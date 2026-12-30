// ══════════════════════════════════════════════════════════════════
// ADAPTER · ALPACA US EQUITIES  (page — through src/adapters/host.js)
//
// Never talks to Alpaca directly: the keys live in .env and are added by the
// desktop program or, in a browser, by the Vite dev/preview server. A static
// build without either has no Alpaca data, and every caller shows that state
// instead of failing silently.
//
// Live quotes use the IEX feed: the free tier refuses SIP for the most recent
// 15 minutes. IEX is one exchange (a few percent of volume) — its last trade
// is a fair live price for liquid names, its volume is not the market's.
// ══════════════════════════════════════════════════════════════════

import * as host from './host.js';

/** fetchCalendar('YYYY-MM-DD', 'YYYY-MM-DD') → Alpaca calendar rows. */
export const fetchCalendar = (start, end) => host.calendar({ start, end });

/**
 * fetchSnapshots(tickers) → Map(ticker → { last, lastAt, bid, ask, prevClose, dayAt, dayOpen, dayHigh, dayLow, dayClose, dayVol })
 * `day*` is the most recent daily bar (today once it trades, else the last
 * session); `prevClose` is the session before it.
 * IEX feed. Batched to 100 symbols per request.
 */
export async function fetchSnapshots(tickers) {
  const out = new Map();
  for (let i = 0; i < tickers.length; i += 100) {
    const j = await host.snapshots({ symbols: tickers.slice(i, i + 100) });
    for (const [t, s] of Object.entries(j ?? {})) {
      if (!s) continue;
      out.set(t, {
        last: s.latestTrade?.p ?? null,
        lastAt: s.latestTrade?.t ? Date.parse(s.latestTrade.t) : null,
        bid: s.latestQuote?.bp ?? null,
        ask: s.latestQuote?.ap ?? null,
        prevClose: s.prevDailyBar?.c ?? null,
        dayAt: s.dailyBar?.t ? Date.parse(s.dailyBar.t) : null,
        dayOpen: s.dailyBar?.o ?? null,
        dayHigh: s.dailyBar?.h ?? null,
        dayLow: s.dailyBar?.l ?? null,
        dayClose: s.dailyBar?.c ?? null,
        dayVol: s.dailyBar?.v ?? null,
      });
    }
  }
  return out;
}

/**
 * fetchIntradayBars(tickers, startMs, endMs) → Map(ticker → Float64Array of [t, o, h, l, c, v] per bar)
 * 5-minute IEX bars, split-adjusted, ascending: the shape src/stocks/days.js reads.
 */
export async function fetchIntradayBars(tickers, startMs, endMs = Date.now()) {
  const rows = new Map(tickers.map(t => [t, []]));
  const start = new Date(startMs).toISOString(), end = new Date(endMs).toISOString();
  let pageToken = null;
  do {
    const j = await host.bars({ symbols: tickers, start, end, pageToken });
    for (const [t, bars] of Object.entries(j.bars ?? {})) for (const b of bars) rows.get(t)?.push(Date.parse(b.t), b.o, b.h, b.l, b.c, b.v);
    pageToken = j.next_page_token;
  } while (pageToken);
  return new Map([...rows].map(([t, flat]) => [t, Float64Array.from(flat)]));
}
