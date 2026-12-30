import test from 'node:test';
import assert from 'node:assert/strict';
import { due, theories, trip } from '../lab/crypto/payday.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
/** A coin with the given payment hours and one premium an hour. */
function coin(paidAt, prem) {
  const n = prem.length, funded = new Int32Array(n + 1).fill(-1), last = new Int32Array(n + 1);
  for (const i of paidAt) funded[i] = i;
  for (let i = 0; i <= n; i++) last[i] = Math.max(i ? last[i - 1] : -1, funded[i]);
  return { sym: 'AUSDT', first: 0, n, prem: Float32Array.from(prem), last };
}
const flat = (n, x = 0) => Array(n).fill(x), before = Date.UTC(2024, 0, 1);

test('an eight-hour payment is looked at only in its last hour, and later hours count more', () => {
  const prem = flat(48); for (let k = 0; k < 7; k++) prem[24 + k] = -(k + 1) / 1000;
  const c = coin([8, 16, 24, 32, 40], prem);
  for (const H of [25, 28, 30, 32]) assert.equal(due(c, H, before), null);
  const x = due(c, 31, before);
  assert.equal(x.cycle, 8);
  near(x.est, -(1 + 4 + 9 + 16 + 25 + 36 + 49) / 28 / 1000, 1e-8);
});

test('a missing premium hour is left out, not counted as zero', () => {
  const prem = flat(48); for (let k = 0; k < 7; k++) prem[24 + k] = -0.01; prem[27] = NaN;
  near(due(coin([8, 16, 24], prem), 31, before).est, -0.01, 1e-8);
});

test('a four-hour payment is scaled only after the change of 18 September 2025, 08:00', () => {
  const c = coin([20, 24, 28], flat(48, -0.01));
  near(due(c, 31, before).est, -0.01, 1e-8);
  near(due(c, 31, Date.UTC(2025, 8, 18, 7)).est, -0.01, 1e-8);
  near(due(c, 31, Date.UTC(2025, 8, 18, 11)).est, -0.005, 1e-8);
});

test('hourly payments are left out, and the first 24 hours of a coin too', () => {
  assert.equal(due(coin([25, 26, 27, 28, 29, 30], flat(48, -0.03)), 30, before), null);
  assert.equal(due(coin([8, 16], flat(48, -0.03)), 23, before), null);
});

test('payments an odd number of hours apart are left alone', () => {
  assert.equal(due(coin([20, 25], flat(48, -0.01)), 29, before), null);
});

test('in at the first price of minute 2, out at the first price of minute 59', () => {
  const bars = new Map([[2, [100, 101]], [58, [104, 105]], [59, [106, 107]]]), at = (t) => bars.get(t / 60_000);
  near(trip(at, 0).ret, 0.06);
  bars.delete(59); near(trip(at, 0).ret, 0.05);               // no trade in the last minute: the last price before it
  bars.delete(2); assert.equal(trip(at, 0), null);            // nothing traded in minutes 2 to 5: no trade
  bars.set(4, [50, 50]); near(trip(at, 0).ret, 1.1);
  bars.delete(58); assert.equal(trip(at, 0).ret, -1);         // trading stopped long before the exit: everything is lost
});

test('T33 is registered with its own files and periods', () => {
  const [t] = theories;
  assert.equal(t.id, 'T33');
  assert.ok(t.files.includes('lab/crypto/payday.js') && t.periods.find[1] === t.periods.confirm[0]);
});
