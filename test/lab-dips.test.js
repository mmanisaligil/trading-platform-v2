import test from 'node:test';
import assert from 'node:assert/strict';
import { choose, day, dips, RULE } from '../lab/crypto/dips.js';
import { Panel, HOUR } from '../lab/crypto/panel.js';
import { leakCheck } from '../lab/core/run.js';
import { seeded } from '../tools/lib/significance.js';

const flat = (n, price = 100) => ({ n, o: Array(n).fill(price), h: Array(n).fill(price), l: Array(n).fill(price), c: Array(n).fill(price), trades: Array(n).fill(9) });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} is not ${b}`);

test('a resting order fills only when the price goes through it, at its own price, and leaves five hours later', () => {
  const c = flat(30);
  c.l[5] = 90;                                             // touched, not gone through
  assert.deepEqual(dips(c, 0).fills, []);
  c.l[5] = 80; c.o[10] = 96;                               // far through: still bought at 90
  const { fills, free } = dips(c, 0);
  assert.deepEqual(fills.map(x => [x.i, x.b]), [[5, 10]]);
  near(fills[0].ret, 96 / 90 - 1);
  assert.equal(free, 10);
});

test('no new order while the coin is held, not even over midnight, and none after an hour without trades', () => {
  const c = flat(80);
  for (const i of [5, 6, 9, 10, 23, 26, 40]) c.l[i] = 80;
  c.trades[39] = 0;
  const first = dips(c, 0);
  assert.deepEqual(first.fills.map(x => x.i), [5, 10, 23]);
  assert.deepEqual(dips(c, 24, { free: first.free }).fills, []);         // 26 is while held since 23, before 40 there were no trades
  assert.deepEqual(dips(c, 24).fills.map(x => x.i), [26]);
});

test('halts, dead coins, settled contracts and funding', () => {
  const dead = flat(8);
  dead.l[6] = 80; dead.c[7] = 50;
  near(dips(dead, 0).fills[0].ret, 50 / 90 - 1);           // never trades again: the last price
  const halted = flat(30);
  halted.l[5] = 80; halted.trades.fill(0, 9, 14); halted.o[14] = 70;
  assert.deepEqual(dips(halted, 0).fills.map(x => x.b), [14]);
  near(dips(halted, 0).fills[0].ret, 70 / 90 - 1);
  const settled = flat(400);                               // like AIAUSDT in December 2025: settled, and weeks later another contract of that name
  settled.l[5] = 80; settled.c[8] = 60; settled.trades.fill(0, 9, 300); settled.o.fill(500, 300);
  assert.deepEqual(dips(settled, 0).fills.map(x => x.b), [34]);
  near(dips(settled, 0).fills[0].ret, 60 / 90 - 1);
  const paid = flat(30);
  paid.l[5] = 80; paid.bill = Float64Array.from({ length: 31 }, (_, i) => (i >= 5 ? 7 : 0) + (i >= 8 ? 2 : 0) + (i >= 16 ? 50 : 0));
  near(dips(paid, 0).fills[0].ret, 98 / 90 - 1);           // only the settlement at hour 8 falls into the holding
});

const noisy = (rand, n, start = 10) => {
  const c = flat(n);
  let p = start;
  for (let i = 0; i < n; i++) { c.o[i] = p; const q = p * (1 + 0.06 * (rand() - 0.5)); c.l[i] = Math.min(p, q) * (1 - 0.12 * rand()); c.h[i] = Math.max(p, q) * 1.01; c.c[i] = p = q; }
  return c;
};

test('nothing depends on a later hour than the sale', () => {
  const rand = seeded(5), c = noisy(rand, 200), all = dips(c, 0, { hours: 200 }).fills;
  assert.ok(all.length > 5);
  for (const cut of [50, 100, 150]) {
    const wild = (v) => v.map((x, i) => (i > cut ? x * (0.5 + rand()) : x)), e = { ...c, trades: c.trades.map((x, i) => (i > cut && rand() < 0.3 ? 0 : x)) };
    for (const f of ['o', 'h', 'l', 'c']) e[f] = wild(c[f]);
    assert.deepEqual(dips(e, 0, { hours: 200 }).fills.filter(x => x.b <= cut), all.filter(x => x.b <= cut));
  }
});

test('the book: the 50 busiest coins, a fiftieth on every fill, days join without a gap, and no leak', () => {
  const rand = seeded(11), n = 24 * 45, coins = Array.from({ length: 60 }, (_, k) => {
    const c = { ...noisy(rand, n), sym: k === 59 ? 'BTCUSDT' : `C${k}USDT`, first: 0, paid: new Float64Array(n + 1), funded: Int32Array.from({ length: n + 1 }, (_, i) => (i % 8 ? -1 : i)), qv: Array(n).fill(1e6 * (1 + k)), tb: Array(n).fill(1), prem: Array(n).fill(0) };
    for (const f of ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb', 'prem']) c[f] = Float32Array.from(c[f]);
    return c;
  });
  const world = new Panel(coins), t = world.until - 10 * 24 * HOUR, now = choose(world.at(t)), book = { now, before: choose(world.at(t - 24 * HOUR)) };
  assert.equal(Object.keys(now).length, 50);
  assert.ok(!now.C0USDT && now.BTCUSDT === RULE.in + RULE.out[0]);
  let ret = 0, cost = 0, fills = 0;
  for (const sym of Object.keys(now)) for (const x of dips(world.byName.get(sym), n - 240 - 24, { hours: 48 }).fills) if (x.i >= n - 240) { ret += x.ret / 50; cost += now[sym] / 50; fills++; }
  const r = day(world, t, book);
  assert.ok(fills > 0 && r.fills.length === fills);
  near(r.ret, ret); near(r.cost, cost);
  assert.ok(day(world, t, { now, before: { ...book.before, C0USDT: 0 } }).fills.length <= fills, 'a holding that left the list keeps its place');
  const times = []; for (let x = world.until - 14 * 24 * HOUR; x < world.until - 48 * HOUR; x += 24 * HOUR) times.push(x);
  const make = (w) => (view) => [{ key: 'BOOK', side: 1, now: choose(view), before: choose(w.at(view.now - 24 * HOUR)) }];
  assert.deepEqual(leakCheck({ world, times, datesKnown: 'midnights', make }, [times[0], times.at(-1) + 1]), []);
});
