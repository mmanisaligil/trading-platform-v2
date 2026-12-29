import test from 'node:test';
import assert from 'node:assert/strict';
import { Mornings, BARS, OPEN, CLOSE, ENTRY } from '../lab/stocks/mornings.js';
import { StockPanel } from '../lab/stocks/panel.js';
import { balanced, example, fitBoth, peerMean, peersOf, ranks } from '../lab/stocks/model.js';
import { held } from '../lab/stocks/weekly.js';
import { curve } from '../lab/stocks/index.js';
import { sessionOf, worth } from '../lab/stocks/drift.js';
import { scramble } from '../lab/core/clock.js';
import { seeded } from '../tools/lib/significance.js';

const DAY = 864e5, OPENING = Date.UTC(2020, 0, 6, 14, 30), MIN = 60_000;
const days = Array.from({ length: 12 }, (_, i) => ({ date: new Date(OPENING + i * DAY).toISOString().slice(0, 10), open: OPENING + i * DAY, close: OPENING + i * DAY + 6.5 * 36e5 }));
function stock(sym, base) {
  const n = { sym, dv: new Float64Array(12).fill(1e9), close: Float64Array.from(days, (_, i) => base + i + 0.5) };
  for (const f of ['o', 'h', 'l', 'c', 'v']) n[f] = Float64Array.from(days, (_, i) => base + i);
  n.c = Float64Array.from(days, (_, i) => base + i + 0.5);
  return n;
}
/** Bar j of day i opens at 100 + i + j/10 and closes 0.05 higher. */
function mornings() {
  const panel = new StockPanel(days, [stock('A', 100), stock('B', 50)]);
  return new Mornings(panel, days.map((_, i) => {
    const b = new Float32Array(2 * BARS * 3);
    for (let k = 0; k < 2; k++) for (let j = 0; j < BARS; j++) b.set([(k ? 50 : 100) + i + j / 10, (k ? 50 : 100) + i + j / 10 + 0.05, 1000], (k * BARS + j) * 3);
    return { row: new Map([['A', 0], ['B', 1]]), b };
  }));
}

test('mornings: at ten a view ends with the bar that closed at ten', () => {
  const w = mornings(), a = w.panel.byName.get('A'), v = w.at(days[5].open + 30 * MIN);
  assert.equal(v.known, 5);
  assert.ok(Math.abs(v.bar(a, 11, CLOSE) - 106.15) < 1e-4);
  assert.ok(Number.isNaN(v.bar(a, 12, OPEN)));
  assert.ok(Number.isNaN(w.at(days[5].open).bar(a, 6, OPEN)));                 // the first bar has only just started
  assert.ok(Math.abs(w.at(days[5].open).bar(a, 5, CLOSE) - 105.55) < 1e-4);    // before the opening
  assert.equal(v.tail(a, 'c', 3).at(-1), 104.5);                               // yesterday
});

test('mornings: the return runs from the 10:05 price to the close', () => {
  const w = mornings();
  assert.ok(Math.abs(w.entry(5, 'A') - (105 + ENTRY / 10)) < 1e-4);
  assert.ok(Math.abs(w.dayReturn(5, 'A') - (105.5 / (105 + ENTRY / 10) - 1)) < 1e-6);
  assert.ok(Number.isNaN(w.entry(5, 'Z')));
  assert.equal(w.firstVolume(5, 'A'), 6000);
});

test('mornings: changing the future changes only what had not closed', () => {
  const w = mornings(), cut = days[5].open + 30 * MIN, q = w.withFutureChanged(cut, scramble(seeded(3)));
  const look = (x, t) => { const v = x.at(t), a = x.panel.byName.get('A'); return [v.bar(a, 11, CLOSE), v.bar(a, 12, CLOSE), a.close[v.known - 1], v.tail(a, 'c', 4)?.at(-1)]; };
  assert.deepEqual(look(q, cut), look(w, cut));
  assert.notDeepEqual(look(q, cut + 5 * MIN), look(w, cut + 5 * MIN));
  assert.notEqual(q.dayReturn(5, 'A'), w.dayReturn(5, 'A'));
  assert.equal(q.dayReturn(4, 'A'), w.dayReturn(4, 'A'));
});

test('weekly: open to open, the last price for a stock that dies, nothing without an opening', () => {
  const p = new StockPanel(days, [stock('A', 100), stock('B', 50)]), b = p.byName.get('B');
  assert.ok(Math.abs(held(p, 2, 'A') - (107 / 102 - 1)) < 1e-12);
  for (let i = 5; i < 12; i++) { b.o[i] = NaN; b.c[i] = NaN; }
  assert.ok(Math.abs(held(p, 2, 'B') - (54.5 / 52 - 1)) < 1e-12);
  assert.equal(held(p, 6, 'B'), null);
  b.c[4] = 20;                                            // it had been 50 at the start: a bankruptcy
  assert.equal(held(p, 2, 'B', true), -1);
  assert.ok(held(p, 2, 'B') > -1);
  b.o[9] = 10;                                            // only a halt: it opens again later
  assert.ok(Math.abs(held(p, 2, 'B', true) - (10 / 52 - 1)) < 1e-12);
});

test('drift: the sessions of a hold add up to the whole hold, and SPY is taken off', () => {
  const longDays = Array.from({ length: 40 }, (_, i) => ({ date: String(i), open: OPENING + i * DAY, close: OPENING + i * DAY + 1 }));
  const n = { sym: 'A', o: Float64Array.from({ length: 40 }, (_, i) => 100 + i), c: Float64Array.from({ length: 40 }, (_, i) => 100.5 + i) }, p = new StockPanel(longDays, [n]);
  n.o[10] = NaN;                                          // one missing opening on the way
  const spy = Array.from({ length: 40 }, (_, i) => 200 + i), parts = [{ from: 5, bets: [{ sym: 'A', side: 1, busy: true }] }];
  assert.equal(worth(p, 'A', 5, 10, true), 109 / 105);     // the opening of session 9
  let total = 0, paid = 0;
  for (let i = 5; i < 25; i++) { const s = sessionOf(p, spy, i, parts); total += s.ret; paid += s.cost; }
  assert.ok(Math.abs(total * 20 - (125 / 105 - 1 - 20 / 205)) < 1e-12);
  assert.ok(Math.abs(paid * 20 - 0.0012) < 1e-12);
});

test('model: ranks put ties together and missing values in the middle', () => {
  assert.deepEqual([...ranks([3, 1, NaN, 2, 2])].map(x => +x.toFixed(3)), [0.5, -0.5, 0, 0, 0]);
});

test('model: peers are the stocks that move together', () => {
  const rand = seeded(5), group = Array.from({ length: 3 }, () => Array.from({ length: 60 }, () => rand() - 0.5));
  const rows = Array.from({ length: 36 }, (_, i) => ({ name: { sym: `S${i}` }, own: Float64Array.from({ length: 60 }, (_, k) => group[i % 3][k] + 0.2 * (rand() - 0.5)) })), peers = peersOf(rows);
  for (const [s, list] of peers) { assert.equal(list.length, 10); assert.ok(list.every(p => (+p.slice(1) - +s.slice(1)) % 3 === 0)); }
  assert.ok(Number.isNaN(peerMean(peers, 'S0', new Map([['S3', 1]]))));
});

test('model: the book is balanced in money and in every beta group', () => {
  const rand = seeded(8), rows = Array.from({ length: 200 }, (_, i) => ({ sym: `S${i}`, beta: i / 100, score: rand() })), w = balanced(rows, 4), sizes = Object.entries(w);
  assert.equal(sizes.length, 40);
  assert.ok(Math.abs(sizes.reduce((s, [, x]) => s + x, 0)) < 1e-12);
  assert.ok(Math.abs(sizes.reduce((s, [, x]) => s + Math.abs(x), 0) - 1) < 1e-12);
  for (let g = 0; g < 5; g++) assert.ok(Math.abs(sizes.filter(([s]) => Math.floor(+s.slice(1) / 40) === g).reduce((s, [, x]) => s + x, 0)) < 1e-12);
  assert.equal(balanced(rows.slice(0, 50), 4), null);
});

test('model: a planted effect is found, noise is not', () => {
  const rand = seeded(12), draw = () => Array.from({ length: 200 }, () => rand() - 0.5);
  const date = (size) => { const x = [draw(), draw(), draw()], noise = draw(); return { x: x.map(ranks), r: noise.map((e, i) => 0.05 * e + size * x[1][i] * (x[2][i] > 0 ? 1 : 0)) }; };
  const earned = (size) => {
    const score = fitBoth(Array.from({ length: 150 }, () => { const d = date(size); return example(d.x, d.r, 0.08); }));
    let s = 0;
    for (let t = 0; t < 100; t++) {
      const d = date(size), v = score(d.x, 200), w = balanced(d.r.map((_, i) => ({ sym: `S${i}`, beta: i, score: v[i] })), 4);
      for (const [sym, x] of Object.entries(w)) s += x * d.r[+sym.slice(1)];
    }
    return s / 100;
  };
  assert.ok(earned(0.02) > 0.003);
  assert.ok(Math.abs(earned(0)) < 0.0012);
});

test('index: the futures mix moves from the nearest contract to the next one', () => {
  const dates = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2020, 0, 1) + i * DAY).toISOString().slice(0, 10)), future = (e, level) => ({ expiry: dates[e], days: dates.slice(0, e + 1).map(d => [d, level]) });
  const rows = curve([future(5, 10), future(25, 11), future(45, 12), future(59, 13)], dates), on = (i) => rows.find(r => r.date === dates[i]);
  assert.equal(rows[0].date, dates[5]);                   // an expired future must lie behind, to know where the period began
  assert.equal(on(5).w, 1); assert.equal(on(24).w, 0);     // the day before the expiry nothing is left in it
  assert.deepEqual([on(10).f1, on(10).f2], [11, 12]);
  assert.deepEqual([on(25).f1, on(25).f2], [12, 13]);
  assert.ok(Math.abs(on(15).w - 9 / 19) < 1e-12);
});
