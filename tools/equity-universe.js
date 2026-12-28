#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════════
// TOOL · EQUITY UNIVERSE — which Binance stock perps the stock track can use
//
//   node tools/equity-universe.js [--min-vol 2e6] [--days 14]
//
// Joins Binance's US-equity TradFi perps with Alpaca's asset list and
// prints every contract with the facts that decide eligibility:
//   - liquidity: MEDIAN daily quote volume on Binance over the last N
//     completed UTC days (a weekend 24h figure understates it 3–10×);
//   - an Alpaca SIP ticker exists (history for research);
//   - not a leveraged / inverse ETP (judged from the fund's own name);
//   - the $10 × 3x position can be split 50/50 at today's price.
//
// Like the calibration tools, it PRINTS candidates and writes the full
// table to data/equity/universe.json (git-ignored). The research universe
// is frozen by hand in src/stocks/universe.js — selection is a deliberate,
// dated act, never an automatic consequence of whatever traded this week.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { getJSON } from '../src/adapters/binance.js';
import { isUsEquityPerp, parseEquityPerp, isLeveragedName } from '../src/stocks/instruments.js';
import { planSize } from '../src/stocks/sizing.js';
import { loadAssets, EQUITY_DIR } from './lib/alpaca.js';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const MIN_VOL = Number(arg('min-vol', 2e6));
const DAYS = Number(arg('days', 14));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

// The browser adapter retries rate limits, not dropped connections; a long
// node run sees the occasional ECONNRESET from fapi, so retry those here.
async function get(p, params) {
  for (let i = 0; ; i++) {
    try { return await getJSON(p, params); } catch (e) {
      if (i >= 4 || !/fetch failed/.test(e.message)) throw e;
      await sleep(1000 * 2 ** i);
    }
  }
}

const info = await get('/fapi/v1/exchangeInfo');
const tickers = await get('/fapi/v1/ticker/24hr');
const assets = await loadAssets();
const price = new Map(tickers.map(t => [t.symbol, Number(t.lastPrice)]));
const perps = info.symbols.filter(s => s.status === 'TRADING' && isUsEquityPerp(s)).map(parseEquityPerp);

const dayMs = 86_400_000;
const todayStart = Math.floor(Date.now() / dayMs) * dayMs;
const rows = [];
for (const p of perps) {
  const k = await get('/fapi/v1/klines', { symbol: p.symbol, interval: '1d', limit: DAYS + 1 });
  const done = k.filter(b => b[0] < todayStart);                  // completed UTC days only
  const vols = done.map(b => Number(b[7]));
  const asset = assets.get(p.ticker) ?? null;
  const px = price.get(p.symbol);
  const size = planSize({ price: px, stepSize: p.stepSize, minNotional: p.minNotional });
  const leveraged = asset ? isLeveragedName(asset.name) : false;
  const medVol = median(vols);
  const why = [];
  if (!asset) why.push('no Alpaca ticker');
  if (leveraged) why.push('leveraged/inverse');
  if (medVol < MIN_VOL) why.push('thin');
  if (!size.feasible) why.push('no 50/50 split');
  rows.push({
    ...p, price: px, name: asset?.name ?? null, exchange: asset?.exchange ?? null,
    listedDays: Math.round((Date.now() - p.onboardDate) / dayMs),
    medianDailyQuoteVol: medVol, daysSampled: vols.length,
    qty: size.qty, notional: size.notional, tp1Qty: size.tp1Qty, tp2Qty: size.tp2Qty,
    leveraged, eligible: why.length === 0, excludedBecause: why,
  });
  await sleep(60);
}
rows.sort((a, b) => b.medianDailyQuoteVol - a.medianDailyQuoteVol);

fs.mkdirSync(EQUITY_DIR, { recursive: true });
const out = path.join(EQUITY_DIR, 'universe.json');
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), minVol: MIN_VOL, days: DAYS, rows }, null, 2));

const f$ = (v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}k`;
console.log(`US-equity perps: ${rows.length} · median daily quote vol over ${DAYS} completed days · floor $${f$(MIN_VOL)}\n`);
console.log('symbol      ticker  listed  medVol   price      qty   legs        notional  status');
for (const r of rows) {
  if (!r.eligible && r.medianDailyQuoteVol < MIN_VOL / 4) continue;   // keep the printout to the plausible set
  console.log(`${r.symbol.padEnd(11)} ${r.ticker.padEnd(7)} ${String(r.listedDays).padStart(4)}d ${f$(r.medianDailyQuoteVol).padStart(7)} ${String(r.price).padStart(9)} ${String(r.qty).padStart(6)}   ${`${r.tp1Qty}/${r.tp2Qty}`.padEnd(11)} $${r.notional.toFixed(2).padStart(6)}  ${r.eligible ? 'ELIGIBLE' : r.excludedBecause.join(', ')}`);
}
const el = rows.filter(r => r.eligible);
console.log(`\nELIGIBLE ${el.length}: ${el.map(r => r.ticker).join(' ')}`);
console.log(`→ ${path.relative(process.cwd(), out)} (candidates only — freeze a universe by hand in src/stocks/universe.js)`);
