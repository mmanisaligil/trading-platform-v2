// ══════════════════════════════════════════════════════════════════
// LAB · DAYS ON WHICH A BUSY STOCK FELL FAR INSIDE THE SESSION
//
//   node lab/stocks/fetch-falls.js count <first day> <last day, not included>     how many, by year; nothing is fetched
//   node lab/stocks/fetch-falls.js fetch <first day> <last day, not included>
//
// One-minute bars, 09:30 to 16:00 New York time and prices as traded, of every US stock among the 1,500 busiest of the day before
// whose low lay 7% or more under its open or under the last close. A resting order 7% or more below a price seen that day can only have been filled on such a
// day or after a rise, so days whose low lies 7% under the high count too. The choice of days looks at the whole day: it says where a fill was possible, never whether it paid. A rule that uses
// these files has to place its orders without knowing that the day is among them.
//
//   data/equity/falls/<date>.json   [{ sym, place, dollars, from, to }]     place = rank by dollars traded over 20 sessions before
//   data/equity/falls/<date>.bin    Float32 [minute after 09:30, o, h, l, c, v, trades]; rows from … to belong to the stock
//
// Up to 2024-12-31 only. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { StockPanel } from './panel.js';

const DIR = 'data/equity/falls', MIN = 60_000, FALL = 0.07, TOP = 1500, SEAL = Date.UTC(2025, 0, 1), [cmd, a, b] = process.argv.slice(2), from = Date.parse(a), to = Math.min(Date.parse(b), SEAL);
const panel = StockPanel.load({ top: TOP }), days = panel.days, found = new Map(), counts = {};
for (let i = 21; i < days.length; i++) {
  const t = Date.parse(days[i].date); if (!(t >= from && t < to)) continue;
  const list = [];
  for (const n of panel.names) {
    let sum = 0, k = 0; for (let j = i - 20; j < i; j++) if (n.c[j] > 0) { sum += n.c[j] * n.v[j]; k++; }
    if (k >= 15 && n.c[i - 1] > 0) list.push({ n, dollars: sum / k });
  }
  list.sort((x, y) => y.dollars - x.dollars);
  const hits = list.slice(0, TOP).map((x, place) => ({ ...x, place: place + 1 })).filter(({ n }) => n.l[i] > 0 && n.l[i] <= (1 - FALL) * Math.max(n.h[i], n.c[i - 1])).map(({ n, dollars, place }) => ({ sym: n.sym.split('#')[0], place, dollars }));
  const y = counts[days[i].date.slice(0, 4)] ??= { days: 0, stocks: 0, first500: 0 }; y.days++; y.stocks += hits.length; y.first500 += hits.filter(h => h.place <= 500).length;
  if (hits.length) found.set(i, hits);
}
console.log(JSON.stringify(counts));

if (cmd === 'fetch') {
  fs.mkdirSync(DIR, { recursive: true });
  const todo = [...found].filter(([i]) => !fs.existsSync(`${DIR}/${days[i].date}.json`)); console.log(todo.length, 'days to fetch');
  let n = 0;
  for (const [i, list] of todo) {
    const bars = new Map(list.map(x => [x.sym, []]));
    for (let s = 0; s < list.length; s += 100) {
      let token = null;
      do {
        const q = new URLSearchParams({ symbols: list.slice(s, s + 100).map(x => x.sym).join(','), timeframe: '1Min', start: new Date(days[i].open).toISOString(), end: new Date(days[i].close - 1).toISOString(), limit: '10000', feed: 'sip', adjustment: 'raw', sort: 'asc' });
        if (token) q.set('page_token', token);
        const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
        for (const [sym, rows] of Object.entries(j.bars ?? {})) for (const x of rows) bars.get(sym)?.push([(Date.parse(x.t) - days[i].open) / MIN, x.o, x.h, x.l, x.c, x.v, x.n]);
        token = j.next_page_token;
      } while (token);
    }
    let at = 0; const index = list.map(x => { const first = at; at += bars.get(x.sym).length; return { ...x, from: first, to: at }; });
    fs.writeFileSync(`${DIR}/${days[i].date}.bin`, Buffer.from(Float32Array.from(list.flatMap(x => bars.get(x.sym).flat())).buffer));
    fs.writeFileSync(`${DIR}/${days[i].date}.json`, JSON.stringify(index));
    if (++n % 50 === 0) console.log(n, 'of', todo.length, days[i].date);
  }
  console.log('done', n);
}
