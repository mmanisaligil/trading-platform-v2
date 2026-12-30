// ══════════════════════════════════════════════════════════════════
// LAB · WHAT IT COST TO TRADE A JUMPING STOCK     node lab/stocks/fetch-jump-spreads.js [sample]
//
//   data/equity/jumpers/spreads.json   { "<date> <symbol>": [at the entry, at the way out] }
//        (best ask − best bid) ÷ middle, the middle value of the quotes in the minutes 09:36 and 15:55 New York time
//        (five minutes before the end on short days); null when there was no usable quote
//
// Only for stocks that meet the size and price conditions of the rule at 09:35. Shows and stores spreads, no returns. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { usCalendar } from '../macro/sessions.js';
import { jumpDays, seen, OPEN } from './jump-bars.js';

const OUT = 'data/equity/jumpers/spreads.json', MIN = 60_000, sample = Number(process.argv[2] ?? 0);
const days = new Map(usCalendar().map(d => [d.date, d])), done = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
let jobs = [];
for (const { date, list } of jumpDays()) for (const x of list) {
  const s = x.gap >= 0.3 && seen(x.bars, OPEN + 5);
  if (s && s.dollars >= 5e6 && s.price >= 2 && !done[`${date} ${x.sym}`]) jobs.push([date, x.sym]);
}
if (sample) jobs = jobs.filter((_, i) => i % Math.ceil(jobs.length / sample) === 0);
console.log(jobs.length, 'stocks to ask for');
const middle = (v) => (v.length ? v.sort((a, b) => a - b)[v.length >> 1] : null);
async function spread(sym, from) {
  const q = new URLSearchParams({ start: new Date(from).toISOString(), end: new Date(from + MIN).toISOString(), limit: '1000', feed: 'sip' });
  const j = await getJSON(`${DATA_HOST}/v2/stocks/${encodeURIComponent(sym)}/quotes?${q}`);
  return middle((j.quotes ?? []).filter(x => x.bp > 0 && x.ap > x.bp).map(x => +((2 * (x.ap - x.bp)) / (x.ap + x.bp)).toFixed(6)));
}
let n = 0;
for (const [date, sym] of jobs) {
  const d = days.get(date);
  done[`${date} ${sym}`] = [await spread(sym, d.open + 6 * MIN), await spread(sym, d.close - 5 * MIN)];
  if (++n % 100 === 0) { fs.writeFileSync(OUT, JSON.stringify(done)); console.log(n, 'of', jobs.length, date); }
}
fs.writeFileSync(OUT, JSON.stringify(done));
const all = Object.values(done);
for (const k of [0, 1]) { const v = all.map(x => x[k]).filter(x => x !== null).sort((a, b) => a - b); console.log(k ? 'way out' : 'entry  ', v.length, 'quotes, quartiles', [0.1, 0.25, 0.5, 0.75, 0.9].map(p => `${(100 * v[Math.floor(p * v.length)]).toFixed(2)}%`).join(' '), 'average', `${((100 * v.reduce((a, b) => a + b, 0)) / v.length).toFixed(2)}%`); }
