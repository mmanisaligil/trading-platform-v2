// T31 as locked, on its training years 2016 to 2018 only; and, for all years, facts without a sign: coverage, strange prints, scatter.
//   node --max-old-space-size=8000 docs/research/2026-12-31-lab/t31-training.mjs
const R = 'file:///C:/MM/trading-platform/strategy-selector/', { Auctions, choose, day, held, RULE } = await import(R + 'lab/stocks/tug.js'), { meanTest } = await import(R + 'lab/core/judge.js');
const w = Auctions.load(), D = w.days, years = {}, net = [], split = [];
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
for (let i = 121; i < D.length; i++) {
  const book = choose(w.at(D[i].open - 600_000)), y = D[i].date.slice(0, 4), e = (years[y] ??= { days: 0, empty: 0, names: 0, unfilled: 0, noClose: 0, outside: 0, big: 0, x: [] });
  e.days++;
  if (!book.length) { e.empty++; continue; }
  const x = day(w, i, book);
  e.x.push(x.ret); e.names += book.length; e.unfilled += book.length - x.filled;
  for (const b of book) {
    const n = w.panel.byName.get(b.sym), r = held(n, i);
    if (r === null) continue;
    if (!(n.ac[i] > 0)) e.noClose++;
    const k = n.c[i] / (n.ac[i] > 0 ? n.ac[i] : NaN), o = n.ao[i] * k;                     // the opening auction on the daily bar's scale
    if (o > n.h[i] * 1.01 || o < n.l[i] * 0.99) e.outside++;
    if (Math.abs(r) > 0.25) e.big++;
  }
  if (+y <= 2018) { net.push(x.ret); split.push({ y, l: book.filter(b => b.side > 0).reduce((s, b) => s + (held(w.panel.byName.get(b.sym), i) ?? 0) / 50, 0), s: book.filter(b => b.side < 0).reduce((s, b) => s + (held(w.panel.byName.get(b.sym), i) ?? 0) / 50, 0) }); }
}
console.table(Object.fromEntries(Object.entries(years).map(([y, e]) => { const m = mean(e.x); return [y, { days: e.days, 'without a book': e.empty, 'names a day': +(e.names / Math.max(1, e.x.length)).toFixed(0), 'no opening auction %': +(100 * e.unfilled / e.names).toFixed(2), 'no closing auction %': +(100 * e.noClose / e.names).toFixed(2), 'opening print outside the day %': +(100 * e.outside / e.names).toFixed(3), 'moves above 25%': e.big, 'scatter bp a day': +(1e4 * Math.sqrt(mean(e.x.map(x => (x - m) ** 2)))).toFixed(1) }]; })));
const t = meanTest(net, { block: 20, iters: 20000 });
console.log('TRAINING before costs', (1e4 * t.mean).toFixed(2), '±', (1e4 * t.se).toFixed(2), 'bp a day,', net.length, 'days · long side', (1e4 * mean(split.map(x => x.l))).toFixed(1), 'short side', (-1e4 * mean(split.map(x => x.s))).toFixed(1), '· by year', [2016, 2017, 2018].map(y => (1e4 * mean(split.filter(x => +x.y === y).map(x => (x.l - x.s) / 2))).toFixed(1)).join(' '));
const P = [['2019', '2020', '2021'], ['2022', '2023', '2024']].map(ys => ys.flatMap(y => years[y]?.x ?? [])).map(v => { const m = mean(v); return v.map(x => x - m); });
const se = [...P.map(v => 1e4 * meanTest(v, { block: 20, iters: 200 }).se), 1e4 * meanTest(P.flat(), { block: 20, iters: 200 }).se];
console.log('test years, average taken out: days', P.map(v => v.length), 'errors bp', se.map(x => x.toFixed(2)), '· net needed for an even chance', [1.65, 2.54, 2.98].map((q, k) => (q * se[k]).toFixed(2)).join(' '), 'cost', 1e4 * RULE.cost);
