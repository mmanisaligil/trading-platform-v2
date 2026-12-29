// ══════════════════════════════════════════════════════════════════
// DATA · ALPACA US-EQUITY BARS + CALENDAR + ASSETS   (node-only)
//
// The stock track's HISTORY source. Binance TradFi perps are the venue but
// were listed in 2026; Alpaca's SIP feed (the consolidated tape — every US
// exchange) goes back to 2016. Read-only market-data endpoints; the paper
// trading host is used only for /v2/calendar and /v2/assets. No order path.
//
// Free-tier facts, measured 2026-10-11:
//   - SIP history from 2016 at 1Day and 5Min; the most recent 15 minutes of
//     SIP is refused (403 "subscription does not permit querying recent SIP
//     data"), so every request ends at now − 16 min.
//   - 200 requests/minute → requests are paced at ≥ 320 ms.
//   - Ticker reuse is resolved by Alpaca (SNDK from 2016 returns the 2025
//     SanDisk spin-off, not the company WDC bought in 2016).
//
// ── Adjustment ────────────────────────────────────────────────────
// adjustment=split. Splits rescale history (NVDA 10:1 in 2024); dividends
// are left raw because the strategies here are intraday and a dividend only
// moves the overnight gap. Any adjustment makes OLD bars change when a new
// corporate action lands, so a tail fetch re-reads an overlap window and, if
// the cached bars no longer match, rebuilds the whole series instead of
// splicing two adjustment bases together.
//
// ── Cache ─────────────────────────────────────────────────────────
//     data/equity/NVDA_5Min.json       [[tMs, o, h, l, c, v, n, vw], …] ascending
//     data/equity/NVDA_5Min.meta.json  provenance + integrity
//     data/equity/calendar.json        Alpaca calendar rows
//     data/equity/assets.json          active US-equity assets (7-day TTL)
// Bar time = bar OPEN, like Binance klines. Extended-hours bars are kept;
// the session model (src/markets/us-session.js) tags them.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from './env.js';
import { DATA_ROOT } from './binance.js';

export const DATA_HOST = 'https://data.alpaca.markets';
export const TRADING_HOST = 'https://paper-api.alpaca.markets';
export const EQUITY_DIR = path.join(DATA_ROOT, 'equity');
export const TIMEFRAMES = { '1Min': 60_000, '5Min': 300_000, '15Min': 900_000, '1Hour': 3_600_000, '1Day': 86_400_000 };
export const SIP_DELAY_MS = 16 * 60_000;
export const ADJUSTMENT = 'split';
export const B = { T: 0, O: 1, H: 2, L: 3, C: 4, V: 5, N: 6, VW: 7 };

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const MIN_GAP_MS = 320;
let lastReq = 0;

function headers() {
  loadEnv();
  const id = process.env.ALPACA_KEY_ID, secret = process.env.ALPACA_SECRET_KEY;
  if (!id || !secret) throw new Error('[alpaca] ALPACA_KEY_ID / ALPACA_SECRET_KEY missing — copy .env.example to .env');
  return { 'APCA-API-KEY-ID': id, 'APCA-API-SECRET-KEY': secret };
}

export async function getJSON(url, { retries = 5 } = {}) {
  const h = headers();
  for (let attempt = 0; ; attempt++) {
    // Reserve the slot before waiting, so parallel callers queue up instead of firing together.
    const at = Math.max(Date.now(), lastReq + MIN_GAP_MS);
    lastReq = at;
    if (at > Date.now()) await sleep(at - Date.now());
    let res;
    try {
      res = await fetch(url, { headers: h, signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      if (attempt >= retries) throw new Error(`[alpaca] network failure after ${retries} retries: ${e.message}`);
      await sleep(Math.min(1000 * 2 ** attempt, 30_000));
      continue;
    }
    if (res.status === 429 && attempt < retries) {
      const reset = Number(res.headers.get('x-ratelimit-reset'));   // epoch seconds
      await sleep(Number.isFinite(reset) && reset > 0 ? Math.max(1000, reset * 1000 - Date.now() + 250) : 5000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`[alpaca] HTTP ${res.status} ${url.replace(/\?.*/, '')}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }
}

const toRow = (b) => [Date.parse(b.t), b.o, b.h, b.l, b.c, b.v, b.n, b.vw];

/** fetchBars({ symbol, timeframe, startMs, endMs, feed }) → rows, ascending. Paginates; clamps the end to the SIP delay. */
export async function fetchBars({ symbol, timeframe, startMs, endMs, feed = 'sip', onProgress }) {
  if (!TIMEFRAMES[timeframe]) throw new Error(`[alpaca] unknown timeframe ${timeframe}`);
  const end = Math.min(endMs ?? Date.now(), Date.now() - SIP_DELAY_MS);
  if (startMs >= end) return [];
  const out = [];
  let token = null;
  do {
    const qs = new URLSearchParams({
      symbols: symbol, timeframe, start: new Date(startMs).toISOString(), end: new Date(end).toISOString(),
      limit: '10000', feed, adjustment: ADJUSTMENT, sort: 'asc',
    });
    if (token) qs.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${qs}`);
    for (const b of j.bars?.[symbol] ?? []) out.push(toRow(b));
    token = j.next_page_token;
    onProgress?.(out.length);
  } while (token);
  return out;
}

export const barsPath = (symbol, timeframe) => path.join(EQUITY_DIR, `${symbol.replace('.', '-')}_${timeframe}.json`);
const metaOf = (p) => p.replace(/\.json$/, '.meta.json');

export function readBars(symbol, timeframe) {
  const p = barsPath(symbol, timeframe);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}
export function readBarsMeta(symbol, timeframe) {
  const p = metaOf(barsPath(symbol, timeframe));
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}

/**
 * barIntegrity(rows) → { count, duplicates, ordered, longGaps[] }
 * Equity bars are sparse by nature (no bar when nothing traded, nights,
 * weekends), so ordinary gaps are not errors. A gap longer than 10 calendar
 * days is: a halt, a listing hole, or a reused ticker.
 */
export function barIntegrity(rows) {
  let duplicates = 0, ordered = true;
  const longGaps = [];
  for (let i = 1; i < rows.length; i++) {
    const d = rows[i][B.T] - rows[i - 1][B.T];
    if (d === 0) duplicates++;
    else if (d < 0) ordered = false;
    else if (d > 10 * 86_400_000) longGaps.push({ from: new Date(rows[i - 1][B.T]).toISOString(), to: new Date(rows[i][B.T]).toISOString(), days: Math.round(d / 86_400_000) });
  }
  return { count: rows.length, duplicates, ordered, longGaps };
}

const sameBar = (a, b) => a && b && a[B.T] === b[B.T] && Math.abs(a[B.C] - b[B.C]) <= 1e-6 * Math.max(1, Math.abs(a[B.C]));

/**
 * loadBars({ symbol, timeframe, startMs, endMs, refresh }) → rows in [startMs, endMs]
 * Cache-first. Extends the head and the tail; the tail fetch re-reads a
 * 3-day overlap and rebuilds the series when the overlap no longer matches
 * (a split or other adjustment landed since the cache was written).
 */
export async function loadBars({ symbol, timeframe, startMs, endMs, refresh = false, quiet = false }) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  const end = Math.min(endMs ?? Date.now(), Date.now() - SIP_DELAY_MS);
  const meta = readBarsMeta(symbol, timeframe);
  let rows = refresh ? [] : (readBars(symbol, timeframe) ?? []);
  let wrote = false;

  // The cache only covers the start it was asked for; ask again only for an earlier start.
  if (rows.length && meta && startMs < meta.requestedStart) {
    log(`[alpaca] ${symbol} ${timeframe} head ${new Date(startMs).toISOString().slice(0, 10)} → ${new Date(meta.requestedStart).toISOString().slice(0, 10)}`);
    const head = await fetchBars({ symbol, timeframe, startMs, endMs: meta.requestedStart - 1 });
    rows = [...head.filter(r => r[B.T] < rows[0][B.T]), ...rows];
    wrote = true;
  }

  if (!rows.length) {
    log(`[alpaca] ${symbol} ${timeframe} fetching ${new Date(startMs).toISOString().slice(0, 10)} → ${new Date(end).toISOString().slice(0, 10)}`);
    rows = await fetchBars({ symbol, timeframe, startMs, endMs: end, onProgress: n => { if (n % 50_000 === 0) log(`  … ${n} bars`); } });
    wrote = true;
  } else if (end - rows[rows.length - 1][B.T] > 2 * TIMEFRAMES[timeframe]) {
    const overlapFrom = rows[rows.length - 1][B.T] - 3 * 86_400_000;
    const tail = await fetchBars({ symbol, timeframe, startMs: overlapFrom, endMs: end });
    const cachedOverlap = rows.filter(r => r[B.T] >= overlapFrom);
    const fresh = new Map(tail.map(r => [r[B.T], r]));
    const consistent = cachedOverlap.every(r => !fresh.has(r[B.T]) || sameBar(r, fresh.get(r[B.T])));
    if (!consistent) {
      log(`[alpaca] ${symbol} ${timeframe}: cached bars no longer match (corporate action) — rebuilding`);
      return loadBars({ symbol, timeframe, startMs: Math.min(startMs, meta?.requestedStart ?? startMs), endMs, refresh: true, quiet });
    }
    rows = [...rows.filter(r => r[B.T] < overlapFrom), ...tail];
    wrote = true;
  }

  if (wrote) {
    const p = barsPath(symbol, timeframe);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(rows));
    fs.writeFileSync(metaOf(p), JSON.stringify({
      source: 'alpaca', feed: 'sip', adjustment: ADJUSTMENT, symbol, timeframe,
      requestedStart: Math.min(startMs, meta?.requestedStart ?? startMs),
      bars: rows.length,
      firstBar: rows.length ? new Date(rows[0][B.T]).toISOString() : null,
      lastBar: rows.length ? new Date(rows[rows.length - 1][B.T]).toISOString() : null,
      integrity: barIntegrity(rows),
      fetchedAt: new Date().toISOString(),
    }, null, 2));
  }
  return rows.filter(r => r[B.T] >= startMs && r[B.T] <= end);
}

// ── Calendar ──────────────────────────────────────────────────────
const CAL_PATH = path.join(EQUITY_DIR, 'calendar.json');

/** loadCalendar(fromDate, toDate) → Alpaca calendar rows covering [from, to] ('YYYY-MM-DD'). Cached. */
export async function loadCalendar(from = '2016-01-01', to = `${new Date().getUTCFullYear() + 1}-12-31`) {
  let cal = fs.existsSync(CAL_PATH) ? JSON.parse(fs.readFileSync(CAL_PATH, 'utf8')) : null;
  if (!cal || cal.from > from || cal.to < to) {
    const f = cal && cal.from < from ? cal.from : from, t = cal && cal.to > to ? cal.to : to;
    const rows = await getJSON(`${TRADING_HOST}/v2/calendar?start=${f}&end=${t}`);
    cal = { from: f, to: t, fetchedAt: new Date().toISOString(), rows };
    fs.mkdirSync(EQUITY_DIR, { recursive: true });
    fs.writeFileSync(CAL_PATH, JSON.stringify(cal));
  }
  return cal.rows.filter(r => r.date >= from && r.date <= to);
}

// ── Assets ────────────────────────────────────────────────────────
const ASSETS_PATH = path.join(EQUITY_DIR, 'assets.json');
const ASSETS_TTL_MS = 7 * 86_400_000;

/** loadAssets() → Map(symbol → asset) of active US equities (Alpaca). Cached 7 days. */
export async function loadAssets({ refresh = false } = {}) {
  let c = !refresh && fs.existsSync(ASSETS_PATH) ? JSON.parse(fs.readFileSync(ASSETS_PATH, 'utf8')) : null;
  if (!c || Date.now() - Date.parse(c.fetchedAt) > ASSETS_TTL_MS) {
    const rows = await getJSON(`${TRADING_HOST}/v2/assets?status=active&asset_class=us_equity`);
    c = { fetchedAt: new Date().toISOString(), rows: rows.map(a => ({ symbol: a.symbol, name: a.name, exchange: a.exchange, tradable: a.tradable, shortable: a.shortable, fractionable: a.fractionable })) };
    fs.mkdirSync(EQUITY_DIR, { recursive: true });
    fs.writeFileSync(ASSETS_PATH, JSON.stringify(c));
  }
  return new Map(c.rows.map(a => [a.symbol, a]));
}
