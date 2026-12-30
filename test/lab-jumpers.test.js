import test from 'node:test';
import assert from 'node:assert/strict';
import { seen, short } from '../lab/stocks/jump-bars.js';

const bars = (...rows) => Float32Array.from(rows.flat());
const day = bars([60, 4, 4, 4, 4, 1000], [90, 5, 6, 5, 6, 100], [91, 6, 6, 5, 5, 100], [95, 5, 5.5, 5, 5, 100], [96, 5, 5.5, 4, 4, 100], [300, 9, 9, 8, 8, 10], [475, 7, 7, 7, 7, 10]);

test('what was seen by a minute holds only bars that had ended', () => {
  assert.equal(seen(day, 90), null);
  assert.deepEqual(seen(day, 91), { dollars: 4600, price: 6, open: 5, before: 4000, low: 5, high: 6 });
  assert.equal(seen(day, 95).price, 5);
  const later = day.slice();
  later.fill(99, 4 * 6);                                   // everything after 09:35 changes
  assert.deepEqual(seen(later, 95), seen(day, 95));
});

test('a short: first price after the decision, stop at its level or at the reopening, way out by the clock', () => {
  assert.deepEqual(short(day, { from: 95, to: 475 }), { entry: 5, exit: 7, in: 95, out: 475, how: 'time' });
  const stopped = short(day, { from: 95, to: 475, stop: 0.5 });
  assert.deepEqual([stopped.exit, stopped.out, stopped.how], [9, 300, 'stop']);                          // it reopened at 9, above the stop at 7.5
  assert.ok(Math.abs(short(day, { from: 95, to: 475, stop: 0.1 }).exit - 5.5) < 1e-6);                   // reached inside the first bar: at the level
  assert.equal(short(day, { from: 100, to: 475 }), null);                                               // nothing traded within five minutes
  assert.equal(short(day.subarray(0, 36), { from: 95, to: 475 }).how, 'stuck');
});
