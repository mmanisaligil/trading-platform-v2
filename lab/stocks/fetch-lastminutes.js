// ══════════════════════════════════════════════════════════════════
// LAB · THE LAST TWENTY MINUTES       node lab/stocks/fetch-lastminutes.js [firstYear] [lastYear]
//
//   data/equity/lastminutes/<date>.json   { syms, px }
//     px[i]   the last traded price of stock i at 20, 15, 10, 5 and 0 minutes before the close (0 when nothing traded in the five minutes before that)
//
// For the 2,000 stocks with the most dollar volume over the 60 sessions before that day, so the list was known that morning. Prices AS TRADED, on the same
// footing as data/equity/auction/. From all exchanges (SIP), regular trades before the close only: the closing auction prints after it. Early closes count.
// Asked for day by day up to 2024-12-31. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { StockPanel } from './panel.js';

const DIR = 'data/equity/lastminutes', MIN = 60_000, TOP = 2000, CHUNK = 400, BARS = 5;
const from = +(process.argv[2] ?? 2016), to = Math.min(2024, +(process.argv[3] ?? 2018));
fs.mkdirSync(DIR, { recursive: true });
const panel = StockPanel.load({ top: TOP });
const todo = panel.days.map((d, i) => ({ ...d, i })).filter(d => d.i > 60 && +d.date.slice(0, 4) >= from && +d.date.slice(0, 4) <= to && !fs.existsSync(`${DIR}/${d.date}.json`));
console.log(todo.length, 'days to fetch');
let done = 0;

async function oneDay(d) {
  const syms = panel.at(d.open - 1).liquid(TOP).map(n => n.sym), at = new Map(syms.map((s, i) => [s, i])), px = syms.map(() => Array(BARS).fill(0)), first = d.close - 5 * BARS * MIN;
  for (let c = 0; c < syms.length; c += CHUNK) {
    let token = null;
    do {
      const q = new URLSearchParams({ symbols: syms.slice(c, c + CHUNK).join(','), timeframe: '5Min', start: new Date(first).toISOString(), end: new Date(d.close - 1).toISOString(), limit: '10000', feed: 'sip', adjustment: 'raw', sort: 'asc' });
      if (token) q.set('page_token', token);
      const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
      for (const [s, rows] of Object.entries(j.bars ?? {})) for (const b of rows) { const k = Math.round((Date.parse(b.t) - first) / (5 * MIN)); if (k >= 0 && k < BARS) px[at.get(s)][k] = b.c; }
      token = j.next_page_token;
    } while (token);
  }
  fs.writeFileSync(`${DIR}/${d.date}.json`, JSON.stringify({ syms, px }));
  if (++done % 50 === 0) console.log(done, 'of', todo.length, d.date);
}

await Promise.all(Array.from({ length: 2 }, async () => { while (todo.length) await oneDay(todo.shift()); }));
console.log('finished');
