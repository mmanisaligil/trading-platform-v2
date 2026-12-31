// ══════════════════════════════════════════════════════════════════
// LAB · MORNINGS                  node lab/stocks/fetch-mornings.js [part] [parts]
//
//   data/equity/morning/<date>.json   { syms, bars }
//     bars[i] = 14 five-minute bars of stock i from 09:00 to 10:10 New York time,
//     each [open, close, volume], null when nothing traded
//
// For the 550 stocks with the most dollar volume over the 60 sessions before that
// day, so the list was known that morning. Prices are as traded, adjusted for
// splits only. Requested day by day up to 2024-12-31. Resumable: when the list of stocks
// has changed, only the new ones are fetched and the file is put in the new order.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { StockPanel } from './panel.js';

const DIR = 'data/equity/morning', MIN5 = 300_000, BARS = 14, TOP = 550;
const [part = 0, parts = 1] = process.argv.slice(2).map(Number);
fs.mkdirSync(DIR, { recursive: true });
const panel = StockPanel.load({ top: TOP });
const todo = panel.days.map((d, i) => ({ ...d, i })).filter(d => d.i > 60 && d.i % parts === part);
console.log(todo.length, 'days');
let done = 0;
for (const d of todo) {
  const file = `${DIR}/${d.date}.json`, old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { syms: [], bars: [] }, had = new Map(old.syms.map((s, i) => [s, old.bars[i]]));
  const syms = panel.at(d.open - 1).liquid(TOP).map(n => n.sym), bars = syms.map(s => had.get(s) ?? Array(BARS).fill(null)), at = new Map(syms.map((s, i) => [s, i])), from = d.open - 6 * MIN5;
  const wanted = syms.filter(s => !had.has(s));
  if (++done % 100 === 0) console.log(done, 'of', todo.length);
  if (!wanted.length && syms.join() === old.syms.join()) continue;
  let token = null;
  if (wanted.length) do {
    const q = new URLSearchParams({ symbols: wanted.join(','), timeframe: '5Min', start: new Date(from).toISOString(), end: new Date(from + BARS * MIN5 - 1).toISOString(), limit: '10000', feed: 'sip', adjustment: 'split', sort: 'asc' });
    if (token) q.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
    for (const [s, rows] of Object.entries(j.bars ?? {})) for (const b of rows) { const k = (Date.parse(b.t) - from) / MIN5; if (k >= 0 && k < BARS) bars[at.get(s)][k] = [b.o, b.c, b.v]; }
    token = j.next_page_token;
  } while (token);
  fs.writeFileSync(file, JSON.stringify({ syms, bars }));
}
console.log('finished');
