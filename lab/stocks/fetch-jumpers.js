// ══════════════════════════════════════════════════════════════════
// LAB · DAYS WITH A HUGE OVERNIGHT JUMP          node lab/stocks/fetch-jumpers.js
//
// One-minute bars, 08:00 to 16:00 New York time and prices as traded, of every US stock that opened at least 20% above its last close and
// had traded $100,000 the session before. The choice uses nothing later than the first price of the day.
//
//   data/equity/jumpers/<date>.json   [{ sym, gap, dv, from, to }]   gap = open ÷ last close − 1, dv = dollars traded the session before
//   data/equity/jumpers/<date>.bin    Float32 [minute after 08:00, o, h, l, c, v]; rows from … to belong to the stock
//
// Jumps above 2,000% are left out: they are reused tickers and wrong split factors. Up to 2024-12-31 only. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { usCalendar } from '../macro/sessions.js';

const DAILY = 'data/equity/daily/', DIR = 'data/equity/jumpers', MIN = 60_000;
fs.mkdirSync(DIR, { recursive: true });
const days = usCalendar(), at = new Map(days.map((d, i) => [d.date, i])), found = new Map();
for (const f of fs.readdirSync(DAILY)) {
  const b = fs.readFileSync(DAILY + f), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  for (let r = 6; r < a.length; r += 6) {
    const gap = a[r + 1] / a[r - 2] - 1, dv = a[r - 2] * a[r - 1];
    if (!(gap >= 0.2 && gap <= 20 && dv >= 1e5)) continue;
    const day = (t) => at.get(new Date(t + 12 * 36e5).toISOString().slice(0, 10)), i = day(a[r]);
    if (i === undefined || day(a[r - 6]) !== i - 1) continue;                                      // the last close has to be yesterday's
    if (!found.has(i)) found.set(i, []);
    found.get(i).push({ sym: f.slice(0, -4), gap, dv });
  }
}
const todo = [...found].sort((a, b) => a[0] - b[0]).filter(([i]) => !fs.existsSync(`${DIR}/${days[i].date}.json`));
console.log([...found.values()].reduce((s, l) => s + l.length, 0), 'jumps on', found.size, 'days,', todo.length, 'days to fetch');
let n = 0;
for (const [i, list] of todo) {
  const start = days[i].open - 90 * MIN, bars = new Map(list.map(x => [x.sym, []]));
  let token = null;
  do {
    const q = new URLSearchParams({ symbols: list.map(x => x.sym).join(','), timeframe: '1Min', start: new Date(start).toISOString(), end: new Date(days[i].close - 1).toISOString(), limit: '10000', feed: 'sip', adjustment: 'raw', sort: 'asc' });
    if (token) q.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
    for (const [s, rows] of Object.entries(j.bars ?? {})) for (const b of rows) bars.get(s)?.push([(Date.parse(b.t) - start) / MIN, b.o, b.h, b.l, b.c, b.v]);
    token = j.next_page_token;
  } while (token);
  let at0 = 0;
  const index = list.map(x => { const from = at0; at0 += bars.get(x.sym).length; return { ...x, from, to: at0 }; });
  fs.writeFileSync(`${DIR}/${days[i].date}.bin`, Buffer.from(Float32Array.from(list.flatMap(x => bars.get(x.sym).flat())).buffer));
  fs.writeFileSync(`${DIR}/${days[i].date}.json`, JSON.stringify(index));
  if (++n % 200 === 0) console.log(n, 'of', todo.length, days[i].date);
}
console.log('done', n);
