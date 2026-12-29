#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════════
// TOOL · EQUITY HISTORY — the regular-hours 5-minute store for stock research
//
//   node tools/equity-history.js [--tickers NVDA,SPY] [--from 2016-01-01] [--to 2026-12-24] [--refresh]
//
// Skips a ticker already stored for the same range, so an interrupted run
// continues where it stopped. Read-only market data; see tools/lib/equity-rth.js.
// ══════════════════════════════════════════════════════════════════

import { loadCalendar } from './lib/alpaca.js';
import { fetchRth, readRthMeta } from './lib/equity-rth.js';
import { normalizeCalendar } from '../src/markets/us-session.js';
import { UNIVERSE } from '../src/stocks/universe.js';
import { argRaw as arg } from './lib/args.js';

const from = arg('from', '2016-01-01'), to = arg('to', '2026-12-24');
const pick = arg('tickers', null)?.split(',');
const refresh = process.argv.includes('--refresh');
const PARALLEL = 4;                                       // requests are still paced to Alpaca's 200/min

const days = normalizeCalendar(await loadCalendar(from, to));
const startMs = days[0].open, endMs = days.at(-1).close;
const want = JSON.stringify([new Date(startMs).toISOString(), new Date(endMs).toISOString()]);
const queue = UNIVERSE.map(u => u.ticker).filter(t => !pick || pick.includes(t));
const total = queue.length;
let done = 0, failed = 0;

async function worker() {
  for (let t = queue.shift(); t; t = queue.shift()) {
    const have = refresh ? null : readRthMeta(t);
    if (have && JSON.stringify(have.requested) === want) { done++; continue; }
    try {
      const m = await fetchRth({ ticker: t, startMs, endMs, days });
      console.log(`${String(++done).padStart(2)}/${total} ${t.padEnd(5)} ${String(m.integrity.count).padStart(6)} bars from ${m.firstBar?.slice(0, 10)}${m.integrity.longGaps.length ? ` · ${m.integrity.longGaps.length} long gap(s)` : ''}`);
    } catch (e) { failed++; console.error(`${t}: ${e.message}`); }
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));
console.log(`\n${done}/${total} stored for ${from} → ${to}${failed ? ` · ${failed} FAILED, run again` : ''}`);
process.exit(failed ? 1 : 0);
