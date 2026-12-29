#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════════
// TOOL · EQUITY SPREAD — the perps' live bid/ask spread in regular hours
//
//   node tools/equity-spread.js [--minutes 30] [--every 20]
//
// One all-market request per sample (weight 5), only while the US regular
// session is open. Each run adds its samples to results/equity-spread.json by
// date, so several sessions build up. Prints the half-spread per ticker: what
// one market fill gives up. Diagnostics only; it sets no parameter.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { loadCalendar } from './lib/alpaca.js';
import { normalizeCalendar, rthDayAt } from '../src/markets/us-session.js';
import { UNIVERSE } from '../src/stocks/universe.js';
import { argRaw as arg } from './lib/args.js';

const OUT = 'results/equity-spread.json';
const until = Date.now() + Number(arg('minutes', 30)) * 60_000, every = Number(arg('every', 20)) * 1000;
const days = normalizeCalendar(await loadCalendar('2025-12-01'));
const perps = new Map(UNIVERSE.map(u => [u.perp, u.ticker]));
const store = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[(s.length - 1) >> 1]; };
let samples = 0;

while (Date.now() < until) {
  const day = rthDayAt(Date.now(), days);
  if (!day) { console.log('The regular session is closed.'); break; }
  try {
    const res = await fetch('https://fapi.binance.com/fapi/v1/ticker/bookTicker', { signal: AbortSignal.timeout(10_000) });
    if (res.status === 429 || res.status === 418) { console.log(`HTTP ${res.status}: stopping, Binance is refusing.`); break; }
    for (const b of await res.json()) {
      const t = perps.get(b.symbol), bid = +b.bidPrice, ask = +b.askPrice;
      if (!t || !(bid > 0) || !(ask >= bid)) continue;
      ((store[day.date] ??= {})[t] ??= []).push(+((ask - bid) / (ask + bid) * 1e4).toFixed(3));   // half-spread, bp
    }
    samples++;
    fs.mkdirSync('results', { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(store));
    if (samples % 15 === 1) console.log(`${new Date().toISOString().slice(11, 19)} UTC · sample ${samples}`);
  } catch (e) { console.log(`skipped a sample: ${e.message}`); }
  await new Promise(r => setTimeout(r, every));
}

const all = UNIVERSE.map(u => ({ t: u.ticker, xs: Object.values(store).flatMap(d => d[u.ticker] ?? []) })).filter(x => x.xs.length)
  .map(({ t, xs }) => ({ t, n: xs.length, half: med(xs) })).sort((a, b) => a.half - b.half);
console.log(`\nhalf-spread (bp), median per ticker · ${Object.keys(store).length} session(s)`);
console.log(all.map(x => `${x.t} ${x.half.toFixed(1)}`).join(' · '));
if (all.length) console.log(`across tickers: median ${med(all.map(x => x.half)).toFixed(2)} bp · worst ${all.at(-1).half.toFixed(2)} bp`);
