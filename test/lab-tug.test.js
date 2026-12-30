import test from 'node:test';
import assert from 'node:assert/strict';
import { Auctions, choose, day, held, places, RULE } from '../lab/stocks/tug.js';
import { StockPanel } from '../lab/stocks/panel.js';
import { leakCheck } from '../lab/core/run.js';
import { seeded } from '../tools/lib/significance.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} is not ${b}`), DAY = 864e5;

/** 400 stocks, 160 sessions. Stock k gains k × 0.01% every night and gives it back by day, on top of noise. */
function world() {
  const D = 160, days = Array.from({ length: D }, (_, i) => ({ date: String(i), open: Date.UTC(2020, 0, 1 + i, 14, 30), close: Date.UTC(2020, 0, 1 + i, 21) })), rand = seeded(3), names = [];
  for (let k = 0; k < 400; k++) {
    const n = { sym: `S${String(k).padStart(3, '0')}` };
    for (const f of ['o', 'h', 'l', 'c', 'v', 'dv', 'ao', 'ac', 'day', 'night']) n[f] = new Float64Array(D).fill(NaN);
    let p = 50;
    for (let i = 0; i < D; i++) {
      const o = p * (1 + (k - 200) * 1e-4 + 0.002 * (rand() - 0.5)), c = o * (1 - (k - 200) * 1e-4 + 0.002 * (rand() - 0.5) * (1 + (k % 5)));
      n.o[i] = n.ao[i] = o; n.c[i] = n.ac[i] = c; n.h[i] = Math.max(o, c); n.l[i] = Math.min(o, c); n.v[i] = 1e6; n.dv[i] = 1e8 - k;
      if (i) { n.day[i] = Math.log(c / o); n.night[i] = Math.log(o / p); }
      p = c;
    }
    names.push(n);
  }
  return new Auctions(new StockPanel(days, names));
}

test('places run from -0.5 to 0.5 in order of size', () => assert.deepEqual([...places([3, 1, 2, 9])], [0.125, -0.375, -0.125, 0.375]));

test('stocks that rise overnight are sold, stocks that fall overnight are bought, the same number in each group', () => {
  const w = world(), i = 140, book = choose(w.at(w.days[i].open - 600_000)), num = (b) => Number(b.sym.slice(1));
  assert.equal(book.length, 100);
  assert.equal(book.filter(b => b.side === 1).length, 50);
  for (let g = 0; g < 5; g++) assert.ok(Math.max(...book.slice(20 * g, 20 * g + 10).map(num)) < Math.min(...book.slice(20 * g + 10, 20 * g + 20).map(num)), `group ${g}`);
  const x = day(w, i, book);
  assert.equal(x.filled, 100);
  near(x.cost, RULE.cost);
  assert.ok(x.ret > 0.01, 'the made-up pattern pays');
});

test('a stock that fell 10% yesterday is not sold short, one below five dollars is not touched', () => {
  const w = world(), i = 140, worst = choose(w.at(w.days[i].open - 1)).at(-1).sym, n = w.panel.byName.get(worst);
  n.l[i - 1] = n.c[i - 2] * 0.89;
  assert.ok(!choose(w.at(w.days[i].open - 1)).some(b => b.sym === worst));
  const other = choose(w.at(w.days[i].open - 1))[0].sym;
  w.panel.byName.get(other).ac[i - 1] = 4.9;
  assert.ok(!choose(w.at(w.days[i].open - 1)).some(b => b.sym === other));
});

test('no opening auction means no trade; without a closing auction the last price of the day counts', () => {
  const n = { ao: [NaN, 100, 102, NaN], ac: [50, 101, NaN, 7], c: [25, 50.5, 52, 3.5] };
  assert.equal(held(n, 3), null);
  near(held(n, 1), 0.01);
  near(held(n, 2), 104 / 102 - 1);                          // adjusted prices are half of the traded ones
});

test('nothing changes when only the future changes', () => {
  const w = world(), times = w.days.map(d => d.open - 600_000), make = () => (view) => { const book = choose(view); return book.length ? [{ key: 'BOOK', side: 1, book }] : []; };
  assert.deepEqual(leakCheck({ world: w, times, make, datesKnown: 'made up' }, [times[122], times.at(-1) + DAY], 12), []);
});
