// ══════════════════════════════════════════════════════════════════
// TOOL · fetch funding-rate history into the local cache
//
//   node tools/fetch-funding.js --symbols BTCUSDT,ETHUSDT --from 2021-01-01
//
// Funding is the ONE positioning input with multi-year history on Binance
// (fapi/v1/fundingRate). Open interest and long/short ratio retain only ~30
// days, so a multi-year S5 backtest can only use funding — see
// docs/S5-FINDINGS.md. Cached one file per symbol, mirroring the kline cache:
//
//     data/perp/BTCUSDT_funding.json   [{ fundingTime, fundingRate }, …] asc
//
// Funding settles every 8h (3/day), so ~6,200 points cover 2021→2026.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { DATA_ROOT } from './lib/binance.js';

const HOST = 'https://fapi.binance.com';
const PATH = '/fapi/v1/fundingRate';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const symbols = arg('symbols', 'BTCUSDT').split(',').map(s => s.trim().toUpperCase());
const from    = arg('from', '2021-01-01');
const to      = arg('to', null);
const startMs = Date.parse(`${from}T00:00:00Z`);
const endMs   = to ? Date.parse(`${to}T00:00:00Z`) : Date.now();

if (!Number.isFinite(startMs)) { console.error(`bad --from "${from}"`); process.exit(1); }

const fundingPath = (symbol) => path.join(DATA_ROOT, 'perp', `${symbol}_funding.json`);

async function fetchPage(symbol, start) {
  const url = `${HOST}${PATH}?symbol=${symbol}&startTime=${start}&endTime=${endMs}&limit=1000`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    if (res.status === 429 || res.status === 418) { await sleep(Math.min(1000 * 2 ** attempt, 30_000)); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${symbol} funding`);
    return res.json();
  }
}

console.log(`\n⬡ FETCH FUNDING · fapi.binance.com · ${from} → ${to ?? 'now'}\n`);

for (const symbol of symbols) {
  try {
    const rows = [];
    let cursor = startMs;
    for (;;) {
      const page = await fetchPage(symbol, cursor);
      if (!page.length) break;
      for (const r of page) rows.push({ fundingTime: r.fundingTime, fundingRate: parseFloat(r.fundingRate) });
      const last = page[page.length - 1].fundingTime;
      if (page.length < 1000 || last >= endMs) break;
      cursor = last + 1;
      await sleep(120);                             // stay inside the weight budget
    }
    // Dedup + sort ascending (pages can overlap by one at the boundary).
    const seen = new Set();
    const clean = rows.filter(r => (seen.has(r.fundingTime) ? false : seen.add(r.fundingTime)))
                      .sort((a, b) => a.fundingTime - b.fundingTime);
    fs.mkdirSync(path.dirname(fundingPath(symbol)), { recursive: true });
    fs.writeFileSync(fundingPath(symbol), JSON.stringify(clean));
    const span = clean.length
      ? `${new Date(clean[0].fundingTime).toISOString().slice(0,10)} → ${new Date(clean[clean.length-1].fundingTime).toISOString().slice(0,10)}`
      : 'empty';
    const rates = clean.map(r => r.fundingRate);
    const absMax = rates.length ? Math.max(...rates.map(Math.abs)) : 0;
    console.log(`  ${symbol.padEnd(9)} ${String(clean.length).padStart(6)} points  ${span}  |max| ${(absMax*100).toFixed(4)}%/8h`);
  } catch (e) {
    console.error(`  ${symbol}  ✗ ${e.message}`);
    process.exitCode = 1;
  }
}
console.log('');
