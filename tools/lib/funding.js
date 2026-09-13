// ══════════════════════════════════════════════════════════════════
// DATA · FUNDING-RATE CACHE + HOLDING COST   (node-only — not bundled)
//
// One file per symbol, mirroring the kline cache:
//
//     data/perp/BTCUSDT_funding.json   [{ fundingTime, fundingRate }, …] asc
//
// Shared by tools/fetch-funding.js (bulk history), tools/funding-cost.js (the
// offline overlay) and tools/paper-run.js (the forward book), so the funding
// charge on a paper trade is the SAME function the backtest overlay applied.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { DATA_ROOT } from './binance.js';

const HOST = 'https://fapi.binance.com';
const PATH = '/fapi/v1/fundingRate';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export const fundingPath = (symbol) => path.join(DATA_ROOT, 'perp', `${symbol}_funding.json`);

async function fetchPage(symbol, start, endMs) {
  const url = `${HOST}${PATH}?symbol=${symbol}&startTime=${start}&endTime=${endMs}&limit=1000`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    if (res.status === 429 || res.status === 418) { await sleep(Math.min(1000 * 2 ** attempt, 30_000)); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${symbol} funding`);
    return res.json();
  }
}

/** fetchFundingRange(symbol, startMs, endMs) → [{ fundingTime, fundingRate }] asc, deduped. */
export async function fetchFundingRange(symbol, startMs, endMs = Date.now()) {
  const rows = [];
  let cursor = startMs;
  for (;;) {
    const page = await fetchPage(symbol, cursor, endMs);
    if (!page.length) break;
    for (const r of page) rows.push({ fundingTime: r.fundingTime, fundingRate: parseFloat(r.fundingRate) });
    const last = page[page.length - 1].fundingTime;
    if (page.length < 1000 || last >= endMs) break;
    cursor = last + 1;
    await sleep(120);                             // stay inside the weight budget
  }
  return mergeFunding([], rows);
}

/** Union by fundingTime (later rows win), ascending. Pages can overlap by one at the boundary. */
export function mergeFunding(a, b) {
  const byTime = new Map();
  for (const r of a) byTime.set(r.fundingTime, r);
  for (const r of b) byTime.set(r.fundingTime, r);
  return [...byTime.values()].sort((x, y) => x.fundingTime - y.fundingTime);
}

export function readFunding(symbol) {
  const f = fundingPath(symbol);
  return fs.existsSync(f)
    ? JSON.parse(fs.readFileSync(f, 'utf8')).sort((a, b) => a.fundingTime - b.fundingTime)
    : null;
}

export function writeFunding(symbol, rows) {
  fs.mkdirSync(path.dirname(fundingPath(symbol)), { recursive: true });
  fs.writeFileSync(fundingPath(symbol), JSON.stringify(rows));
}

/**
 * updateFunding(symbol, fromMs) — extend the cache forward to now. Fetches only
 * after the last cached settlement (or from `fromMs` when there is no cache),
 * merges, rewrites. Returns the full series.
 */
export async function updateFunding(symbol, fromMs) {
  const have = readFunding(symbol) ?? [];
  const since = have.length ? have[have.length - 1].fundingTime + 1 : fromMs;
  const fresh = await fetchFundingRange(symbol, since);
  const merged = mergeFunding(have, fresh);
  if (fresh.length || !have.length) writeFunding(symbol, merged);
  return merged;
}

/**
 * fundingForTrade(t, rows) → { fundingR, sumF, settlements } | null
 *
 * A DIRECTIONAL perp position pays (or receives) funding at every 8h settlement
 * it is open through: settlements strictly after entryTime and up to/at
 * exitTime. R is in stop units, so the charge is amplified by entry/risk:
 *
 *   fundingR = −sideSign · Σ(funding over hold) · (entry / risk)
 *     sideSign = +1 LONG, −1 SHORT      (LONG pays when funding > 0)
 *
 * Approximation declared: notional held at `entry` (funding actually settles on
 * the mark price at each 8h point); a first-order constant for these names.
 * Returns null when no funding rows are available for the symbol.
 */
export function fundingForTrade(t, rows) {
  if (!rows) return null;
  const risk = Math.abs(t.entry - t.sl);
  if (!(risk > 0)) return { fundingR: 0, sumF: 0, settlements: 0 };
  let sumF = 0, n = 0;
  for (const r of rows) {
    if (r.fundingTime <= t.entryTime) continue;
    if (r.fundingTime > t.exitTime) break;
    sumF += r.fundingRate; n++;
  }
  const sideSign = t.dir === 'LONG' ? 1 : -1;
  const fundingR = -sideSign * sumF * (t.entry / risk);
  return { fundingR: +fundingR.toFixed(4), sumF: +sumF.toFixed(6), settlements: n };
}
