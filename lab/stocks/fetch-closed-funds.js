// ══════════════════════════════════════════════════════════════════
// LAB · CLOSED-END FUNDS: PRICES BEFORE DIVIDENDS     node lab/stocks/fetch-closed-funds.js
//
//   data/equity/closed/<T>.bin   Float64 [t, close, volume], adjusted for splits only
//
// The daily files are adjusted for dividends, which lowers old prices by payments nobody knew of yet. What a fund traded in dollars
// has to come from here. Up to 2024-12-31 only, so the sealed period never reaches the disk. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { CLOSED_FUNDS } from './closed-funds-list.js';

const DIR = 'data/equity/closed', SIZE = 60, START = '2016-01-01T00:00:00Z', END = '2024-12-31T23:59:59Z';
fs.mkdirSync(DIR, { recursive: true });
const todo = CLOSED_FUNDS.filter(s => !fs.existsSync(`${DIR}/${s}.bin`));
for (let i = 0; i < todo.length; i += SIZE) {
  const group = todo.slice(i, i + SIZE), rows = new Map(group.map(s => [s, []]));
  let token = null;
  do {
    const q = new URLSearchParams({ symbols: group.join(','), timeframe: '1Day', start: START, end: END, limit: '10000', feed: 'sip', adjustment: 'split', sort: 'asc' });
    if (token) q.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
    for (const [s, bars] of Object.entries(j.bars ?? {})) for (const b of bars) rows.get(s).push(Date.parse(b.t), b.c, b.v);
    token = j.next_page_token;
  } while (token);
  for (const [s, r] of rows) fs.writeFileSync(`${DIR}/${s}.bin`, Buffer.from(Float64Array.from(r).buffer));
  console.log(i + group.length, 'of', todo.length);
}
