// ══════════════════════════════════════════════════════════════════
// ADAPTER · ALPACA US EQUITIES  (browser — through the local proxy)
//
// Never talks to Alpaca directly: the keys live server-side in .env and the
// Vite dev/preview server adds them (tools/vite-alpaca-proxy.js, GET-only,
// allowlisted). A static build without that server has no Alpaca data, and
// every caller shows that state instead of failing silently.
//
// Live quotes use the IEX feed: the free tier refuses SIP for the most recent
// 15 minutes. IEX is one exchange (a few percent of volume) — its last trade
// is a fair live price for liquid names, its volume is not the market's.
// ══════════════════════════════════════════════════════════════════

const BASE = '/alpaca';

async function getJSON(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
  if (res.status === 404) throw new Error('Alpaca proxy not available — run the panel with `npm run dev`');
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`[alpaca] ${path} HTTP ${res.status}${body?.message ? `: ${body.message}` : ''}`);
  if (body === null) throw new Error(`[alpaca] ${path} answered with something other than JSON`);
  return body;
}

/** fetchCalendar('YYYY-MM-DD', 'YYYY-MM-DD') → Alpaca calendar rows. */
export const fetchCalendar = (start, end) => getJSON('/api/v2/calendar', { start, end });

/**
 * fetchSnapshots(tickers) → Map(ticker → { last, lastAt, bid, ask, prevClose, dayAt, dayOpen, dayHigh, dayLow, dayClose, dayVol })
 * `day*` is the most recent daily bar (today once it trades, else the last
 * session); `prevClose` is the session before it.
 * IEX feed. Batched to 100 symbols per request.
 */
export async function fetchSnapshots(tickers, feed = 'iex') {
  const out = new Map();
  for (let i = 0; i < tickers.length; i += 100) {
    const batch = tickers.slice(i, i + 100);
    const j = await getJSON('/data/v2/stocks/snapshots', { symbols: batch.join(','), feed });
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
  let token = null;
  do {
    const j = await getJSON('/data/v2/stocks/bars', {
      symbols: tickers.join(','), timeframe: '5Min', feed: 'iex', adjustment: 'split', sort: 'asc', limit: 10_000,
      start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString(), ...(token ? { page_token: token } : {}),
    });
    for (const [t, bars] of Object.entries(j.bars ?? {})) for (const b of bars) rows.get(t)?.push(Date.parse(b.t), b.o, b.h, b.l, b.c, b.v);
    token = j.next_page_token;
  } while (token);
  return new Map([...rows].map(([t, flat]) => [t, Float64Array.from(flat)]));
}
