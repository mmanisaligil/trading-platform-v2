// ══════════════════════════════════════════════════════════════════
// LAB · HALF-HOUR BARS            node lab/stocks/fetch-half-hours.js
//
//   data/equity/half/<T>.bin   Float32, one row per session of the calendar:
//     [before, o1 … o13, close, v1 … v13]
//     before  last price of the 09:00–09:30 bar (premarket), NaN when nothing traded
//     o1…o13  first price of each half hour from 09:30; close  last price of the session
//     v1…v13  shares traded in each half hour
//
// For every stock that was ever among the 500 busiest (lab/stocks/panel.js). Full
// days only; early closes stay empty. Requested up to 2024-12-31 only. Resumable.
// Prices are adjusted for splits and dividends: only ratios may be used.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { usCalendar } from '../macro/sessions.js';
import { StockPanel } from './panel.js';

export const COLS = 28;
const DIR = 'data/equity/half', HALF = 1_800_000, days = usCalendar();
fs.mkdirSync(DIR, { recursive: true });

const names = StockPanel.load({ top: 500 }).names.map(n => n.sym), todo = names.filter(s => !fs.existsSync(`${DIR}/${s}.bin`));
console.log(names.length, 'stocks,', todo.length, 'to fetch');
let done = 0;
for (const s of todo) {
  const out = new Float32Array(days.length * COLS).fill(NaN);
  let token = null, d = 0;
  do {
    const q = new URLSearchParams({ symbols: s, timeframe: '30Min', start: new Date(days[0].open).toISOString(), end: new Date(days.at(-1).close).toISOString(), limit: '10000', feed: 'sip', adjustment: 'all', sort: 'asc' });
    if (token) q.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
    for (const b of j.bars?.[s] ?? []) {
      const t = Date.parse(b.t);
      while (d < days.length && t >= days[d].close) d++;
      if (d === days.length) break;
      const k = Math.round((t - days[d].open) / HALF), at = d * COLS;
      if (days[d].early || k < -1) continue;
      if (k === -1) out[at] = b.c;
      else { out[at + 1 + k] = b.o; out[at + 14] = b.c; out[at + 15 + k] = b.v; }
    }
    token = j.next_page_token;
  } while (token);
  fs.writeFileSync(`${DIR}/${s}.bin`, Buffer.from(out.buffer));
  if (++done % 50 === 0) console.log(done, 'of', todo.length);
}
console.log('finished');
