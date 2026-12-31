// ══════════════════════════════════════════════════════════════════
// LAB · PRICES OF BLANK-CHECK COMPANIES          node lab/stocks/fetch-spac-prices.js
//
//   data/equity/spac/<T>.bin   Float64 [t, open, high, low, close, volume], as traded: no adjustment, and only under this very ticker
//
// For every ticker that data/sec/spacs.json names. A merged company often had a reverse split later; adjusted prices would show its
// ten-dollar years at 300. Up to 2024-12-31 only, so the sealed period never reaches the disk. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';

const DIR = 'data/equity/spac', SIZE = 100;
fs.mkdirSync(DIR, { recursive: true });
const names = JSON.parse(fs.readFileSync('data/sec/names.json', 'utf8')), spacs = JSON.parse(fs.readFileSync('data/sec/spacs.json', 'utf8')), want = new Set();
for (const [cik, s] of Object.entries(spacs)) { for (const t of s.tickers ?? []) want.add(t); for (const [, list] of names[cik] ?? []) for (const t of list) want.add(t); }
for (const t of [...want]) if (/^[A-Z]{4}U$|^[A-Z]{3}U$/.test(t)) want.add(t.slice(0, -1));        // the unit's ticker is the share's with a U behind it
const todo = [...want].filter(t => /^[A-Z]{1,5}$/.test(t) && !fs.existsSync(`${DIR}/${t}.bin`)).sort();
console.log(want.size, 'tickers,', todo.length, 'to fetch');
for (let i = 0; i < todo.length; i += SIZE) {
  const group = todo.slice(i, i + SIZE), rows = new Map(group.map(s => [s, []]));
  let token = null;
  do {
    const q = new URLSearchParams({ symbols: group.join(','), timeframe: '1Day', start: '2016-01-01T00:00:00Z', end: '2024-12-31T23:59:59Z', limit: '10000', feed: 'sip', adjustment: 'raw', asof: '-', sort: 'asc' });
    if (token) q.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
    for (const [s, bars] of Object.entries(j.bars ?? {})) for (const b of bars) rows.get(s).push(Date.parse(b.t), b.o, b.h, b.l, b.c, b.v);
    token = j.next_page_token;
  } while (token);
  for (const [s, r] of rows) fs.writeFileSync(`${DIR}/${s}.bin`, Buffer.from(Float64Array.from(r).buffer));
  if ((i / SIZE) % 5 === 0) console.log(i + group.length, 'of', todo.length);
}
console.log('finished');
