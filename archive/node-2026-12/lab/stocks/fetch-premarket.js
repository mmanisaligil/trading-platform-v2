// ══════════════════════════════════════════════════════════════════
// LAB · BEFORE THE OPENING        node lab/stocks/fetch-premarket.js [firstYear] [lastYear]
//
//   data/equity/premarket/<date>.json   { syms, last, dollars }
//     last      the last traded price between 08:00 and 09:25 New York time, 0 when nothing traded
//     dollars   what was traded in that time
//
// For the 2,000 stocks with the most dollar volume over the 60 sessions before that day, so the list was known that morning.
// Prices as traded, adjusted for splits only, from all exchanges (SIP). Asked for day by day up to 2024-12-31. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { StockPanel } from './panel.js';

const DIR = 'data/equity/premarket', MIN = 60_000, TOP = 2000, CHUNK = 400;
const from = +(process.argv[2] ?? 2016), to = Math.min(2024, +(process.argv[3] ?? 2024));
fs.mkdirSync(DIR, { recursive: true });
const panel = StockPanel.load({ top: TOP });
const todo = panel.days.map((d, i) => ({ ...d, i })).filter(d => d.i > 60 && +d.date.slice(0, 4) >= from && +d.date.slice(0, 4) <= to && !fs.existsSync(`${DIR}/${d.date}.json`));
console.log(todo.length, 'days to fetch');
let done = 0;

async function oneDay(d) {
  const syms = panel.at(d.open - 1).liquid(TOP).map(n => n.sym), at = new Map(syms.map((s, i) => [s, i])), last = Array(syms.length).fill(0), dollars = Array(syms.length).fill(0);
  const start = new Date(d.open - 90 * MIN).toISOString(), end = new Date(d.open - 5 * MIN - 1).toISOString();
  for (let c = 0; c < syms.length; c += CHUNK) {
    let token = null;
    do {
      const q = new URLSearchParams({ symbols: syms.slice(c, c + CHUNK).join(','), timeframe: '5Min', start, end, limit: '10000', feed: 'sip', adjustment: 'split', sort: 'asc' });
      if (token) q.set('page_token', token);
      const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
      for (const [s, rows] of Object.entries(j.bars ?? {})) for (const b of rows) { const i = at.get(s); last[i] = b.c; dollars[i] += b.v * (b.vw ?? b.c); }
      token = j.next_page_token;
    } while (token);
  }
  fs.writeFileSync(`${DIR}/${d.date}.json`, JSON.stringify({ syms, last, dollars: dollars.map(Math.round) }));
  if (++done % 50 === 0) console.log(done, 'of', todo.length, d.date);
}

await Promise.all(Array.from({ length: 2 }, async () => { while (todo.length) await oneDay(todo.shift()); }));
console.log('finished');
