// TEST · a setup's target and stop against the 24-hour range
//
// Pinned: levels are measured from the range's own start, never from the setup's entry; long and short use opposite edges;
// and a pair without a range gives no comparison.

import test from 'node:test';
import assert from 'node:assert/strict';
import { place, placeText, rangeCheck } from '../src/ui/watchdog/range-check.js';
import { noRange } from '../src/ui/predictive/range-text.js';

const width = Math.log(1.1), range = { state: 'ready', start: 100, width, high: 110, low: 100 / 1.1 };
const places = (c) => [c.target.place, c.target.side, c.stop.place, c.stop.side];

test('a long looks up for its target and down for its stop, a short the other way', () => {
  assert.deepEqual(places(rangeCheck({ entry: 103, sl: 97, tp2: 115 }, 'LONG', range)), ['beyond', 'upper', 'inside', 'lower']);
  assert.deepEqual(places(rangeCheck({ entry: 97, sl: 112, tp2: 95 }, 'SHORT', range)), ['inside', 'lower', 'beyond', 'upper']);
});

test('the distance is the range’s own: 0 at its start, 1 at either edge, whatever the entry was', () => {
  assert.ok(Math.abs(place(110, 'upper', range).share - 1) < 1e-12);
  assert.ok(Math.abs(place(100 / 1.1, 'lower', range).share - 1) < 1e-12);
  assert.ok(Math.abs(place(Math.sqrt(100 * 110), 'upper', range).share - 0.5) < 1e-12);
  const a = rangeCheck({ entry: 101, sl: 97, tp2: 108 }, 'LONG', range), b = rangeCheck({ entry: 107, sl: 97, tp2: 108 }, 'LONG', range);
  assert.deepEqual(a, b);
});

test('a level the price had already crossed is neither inside nor beyond', () => {
  const c = rangeCheck({ entry: 95, sl: 90, tp2: 99 }, 'LONG', range);
  assert.equal(c.target.place, 'passed');
  assert.equal(rangeCheck({ entry: 105, sl: 101, tp2: 120 }, 'LONG', range).stop.place, 'passed');
  assert.match(placeText(c.target), /already passed/);
});

test('TP1 is compared only when the plan has one', () => {
  assert.equal(rangeCheck({ sl: 97, tp2: 115 }, 'LONG', range).tp1, null);
  assert.equal(rangeCheck({ sl: 97, tp1: null, tp2: 115 }, 'LONG', range).tp1, null);
  assert.equal(rangeCheck({ sl: 97, tp1: 105, tp2: 115 }, 'LONG', range).tp1.place, 'inside');
});

test('no range, no plan or no direction gives no comparison', () => {
  const geo = { sl: 97, tp2: 115 };
  for (const r of [null, { state: 'young' }, { state: 'gaps', start: 100, width: NaN }]) assert.equal(rangeCheck(geo, 'LONG', r), null);
  assert.equal(rangeCheck(null, 'LONG', range), null);
  assert.equal(rangeCheck(geo, null, range), null);
});

test('the words never contradict the place at an edge', () => {
  const near = (share) => placeText(place(100 * Math.exp(width * share), 'upper', range));
  assert.equal(near(0.999), 'inside, 99% of the way to the upper edge');
  assert.equal(near(1.001), 'beyond, 101% of the way to the upper edge');
  assert.equal(near(1.4), 'beyond, 140% of the way to the upper edge');
});

test('every pair without a range says why', () => {
  const say = (x) => noRange('XUSDT', { isCoin: true, ...x });
  assert.match(say({ isCoin: false }), /isn’t a coin/);
  assert.match(say({ busy: true }), /Reading/);
  assert.match(say({ failed: 'offline' }), /could not be read: offline/);
  assert.match(say({}), /not read yet/);
  assert.match(say({ rec: { state: 'young', age: 40 } }), /40 days .* needs 121/);
  assert.match(say({ rec: { state: 'gaps' } }), /missing/);
  assert.equal(say({ rec: { state: 'ready' } }), null);
});
