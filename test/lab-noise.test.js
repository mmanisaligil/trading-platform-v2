import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOSE, FIELDS, Funds, MINUTE, MINUTES } from '../lab/stocks/funds.js';
import { breakout, direction, outcomeOf, sizeOf } from '../lab/stocks/noise.js';
import { basket, basketOutcome, feeAt } from '../lab/stocks/noise-six.js';

const DAY = 864e5, T0 = Date.UTC(2020, 0, 1, 14, 30);
/** path(i, m) is the price when minute m of session i starts; its close is the start of the next minute. */
function market(path, sessions = 20, shortened = []) {
  const days = Array.from({ length: sessions }, (_, i) => ({ date: new Date(T0 + i * DAY).toISOString().slice(0, 10), open: T0 + i * DAY, close: T0 + i * DAY + (shortened.includes(i) ? 210 : 390) * MINUTE }));
  const b = new Float32Array(sessions * MINUTES * FIELDS).fill(NaN);
  days.forEach((d, i) => { for (let m = 0; m < (d.close - d.open) / MINUTE; m++) { const o = path(i, m), c = path(i, m + 1); b.set([o, Math.max(o, c), Math.min(o, c), c, 1000, (o + c) / 2], (i * MINUTES + m) * FIELDS); } });
  return new Funds(days, { SPY: b });
}
const at = (i, m) => T0 + i * DAY + m * MINUTE, near = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
// every day drifts 1% by the close and comes back overnight, up on even days and down on odd ones
const usual = (i, m) => 100 * (1 + (i % 2 ? -1 : 1) * 0.01 * m / 390);

test('noise: an ordinary day stays flat, a large move is followed in its direction', () => {
  const quiet = market(usual), up = market((i, m) => (i < 18 ? usual(i, m) : 102 + 0.02 * m)), down = market((i, m) => (i < 18 ? usual(i, m) : 98 - 0.02 * m));
  assert.equal(direction(quiet.at(at(18, 60)), 'SPY', 60), 0);
  assert.equal(direction(up.at(at(18, 60)), 'SPY', 60), 1);
  assert.equal(direction(down.at(at(18, 60)), 'SPY', 60), -1);
});

test('noise: above the range but below the average price of the day is no signal', () => {
  const w = market((i, m) => (i < 18 ? usual(i, m) : m < 5 ? 100 : 110 - 0.05 * m));
  assert.ok(w.value('SPY', 18, 59, CLOSE) > 105);
  assert.equal(direction(w.at(at(18, 60)), 'SPY', 60), 0);
});

test('noise: the view refuses minutes that have not ended', () => {
  const v = market(usual).at(at(18, 60));
  assert.equal(v.done, 60);
  v.bar('SPY', 18, 59, CLOSE);
  assert.throws(() => v.bar('SPY', 18, 60, CLOSE));
  assert.throws(() => v.bar('SPY', 19, 0, CLOSE));
});

test('noise: size aims at 2% a day and never exceeds four times the money', () => {
  near(sizeOf(market((i) => 100 * 1.05 ** (i % 2)).at(at(18, 60)), 'SPY'), 0.02 / 0.0506, 0.002);
  assert.equal(sizeOf(market((i) => 100 + 0.01 * (i % 2)).at(at(18, 60)), 'SPY'), 4);
});

test('noise: a half hour is paid from one minute after the decision to one minute after the next, a change of side costs twice', () => {
  const w = market((i, m) => 100 + 0.01 * m), pay = outcomeOf(w, 'SPY');
  const a = pay(at(18, 60), { now: 1, before: -1, size: 2 });
  near(a.ret, 2 * 0.3 / 100, 1e-6); near(a.cost, 2 * 2 * 5e-5 * 1.0061, 1e-8);
  const end = pay(at(18, 360), { now: 1, before: 1, size: 1 });
  near(end.ret, 0.29 / 100, 1e-6); near(end.cost, 5e-5 * 1.039, 1e-8);
});

test('noise: a basket shares the money, and a fund without a signal stays idle', () => {
  const up = market((i, m) => (i < 18 ? usual(i, m) : 102 + 0.02 * m)), quiet = market(usual), w = new Funds(up.days, { A: up.bars.SPY, B: quiet.bars.SPY });
  const [bet] = basket(['A', 'B'])()(w.at(at(18, 60))), one = outcomeOf(w, 'A', feeAt)(at(18, 60), bet.parts[0]), both = basketOutcome(w, ['A', 'B'])(at(18, 60), bet);
  assert.deepEqual(bet.parts.map(p => p.key), ['A']);
  near(both.ret, one.ret / 2, 1e-9); near(both.cost, one.cost / 2, 1e-9);
  near(feeAt(100), 7e-5, 1e-9); near(feeAt(500), 5e-5, 1e-9);
});

test('noise: no decision on shortened days, and none between the half hours', () => {
  const w = market((i, m) => (i < 18 ? usual(i, m) : 102 + 0.02 * m), 20, [18]), decide = breakout('SPY')();
  assert.deepEqual(decide(w.at(at(18, 60))), []);
  const v = market((i, m) => (i < 18 ? usual(i, m) : 102 + 0.02 * m));
  assert.equal(decide(v.at(at(18, 60)))[0].now, 1);
  assert.deepEqual(decide(v.at(at(18, 61))), []);
});
