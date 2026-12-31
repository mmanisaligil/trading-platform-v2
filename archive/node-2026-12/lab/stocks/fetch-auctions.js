// ══════════════════════════════════════════════════════════════════
// LAB · OPENING AND CLOSING AUCTIONS      node lab/stocks/fetch-auctions.js [firstYear] [lastYear]
//
//   data/equity/auction/<YEAR>/<T>.bin   Float64 [day (00:00 UTC), open price, open shares, close price, close shares]
//
// The largest opening and the largest closing auction print of each day, over all exchanges: the one on the stock's own exchange, where
// a market-on-open or market-on-close order is filled. The daily bars' open is something else: often a trade before the auction.
// 0 when there was no auction. Prices as traded, unadjusted, so use only ratios within one day.
//
// Source: Alpaca, historical auctions (SIP). Every stock that was among the 2,000 busiest on at least one day, for the years in which
// it was. Asked for up to 2024-12-31. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { StockPanel } from './panel.js';

const TOP = 2000, CHUNK = 60, from = +(process.argv[2] ?? 2016), to = Math.min(2024, +(process.argv[3] ?? 2024));
const panel = StockPanel.load({ top: TOP }), byYear = new Map();
panel.days.forEach((d, i) => {
  const y = +d.date.slice(0, 4);
  if (i < 61 || y < from || y > to || i % 5) return;                       // the list hardly changes within a week
  const set = byYear.get(y) ?? byYear.set(y, new Set()).get(y);
  for (const n of panel.at(d.open - 1).liquid(TOP)) set.add(n.sym);
});
const biggest = (list) => (list ?? []).reduce((m, x) => (x.p > 0 && (x.s ?? 0) > m.s ? { p: x.p, s: x.s } : m), { p: 0, s: 0 });

for (const [y, set] of byYear) {
  const dir = `data/equity/auction/${y}`;
  fs.mkdirSync(dir, { recursive: true });
  const todo = [...set].sort().filter(s => !fs.existsSync(`${dir}/${s}.bin`));
  console.log(y, set.size, 'stocks,', todo.length, 'to fetch');
  const groups = [];
  for (let i = 0; i < todo.length; i += CHUNK) groups.push(todo.slice(i, i + CHUNK));
  let done = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (groups.length) {
      const group = groups.shift(), rows = new Map(group.map(s => [s, []]));
      let token = null;
      do {
        const q = new URLSearchParams({ symbols: group.join(','), start: `${y}-01-01`, end: `${y}-12-31`, limit: '10000', feed: 'sip' });
        if (token) q.set('page_token', token);
        const j = await getJSON(`${DATA_HOST}/v2/stocks/auctions?${q}`);
        for (const [s, days] of Object.entries(j.auctions ?? {})) for (const d of days) { const o = biggest(d.o), c = biggest(d.c); rows.get(s).push([Date.parse(d.d), o.p, o.s, c.p, c.s]); }
        token = j.next_page_token;
      } while (token);
      for (const [s, r] of rows) fs.writeFileSync(`${dir}/${s}.bin`, Buffer.from(Float64Array.from(r.sort((a, b) => a[0] - b[0]).flat()).buffer));
      if (++done % 10 === 0) console.log(y, done * CHUNK, 'stocks done');
    }
  }));
}
console.log('finished');
