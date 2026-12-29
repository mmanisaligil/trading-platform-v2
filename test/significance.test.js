import test from 'node:test';
import assert from 'node:assert/strict';
import { clusterCI, clusterP, combinations, seeded, selectionTest } from '../tools/lib/significance.js';

test('trades that move together widen the interval', () => {
  const rand = seeded(7), weeks = Array.from({ length: 100 }, () => (rand() < 0.4 ? 2 : -1));
  const together = weeks.map(r => Array(9).fill(r)), apart = together.flat().map(r => [r]);
  const width = c => { const { lo, hi } = clusterCI(c); return hi - lo; };
  assert.ok(width(together) > 2.5 * width(apart), 'nine copies of a week are one observation, not nine');
});

test('the one-sided p follows the sign of the mean', () => {
  assert.equal(clusterP([[1], [2], [1, 1]]), 0);
  assert.equal(clusterP([[-1], [-2], [-1, 1]]), 1);
  assert.equal(clusterP([[1]]), null, 'one block says nothing');
});

test('combinations are complete', () => {
  assert.deepEqual(combinations(4, 2), [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]]);
  assert.equal(combinations(10, 5).length, 252);
});

test('the selection test tells skill from luck', () => {
  const row = f => Array.from({ length: 10 }, (_, i) => ({ sum: f(i), n: 1 }));
  const skill = selectionTest([row(() => 1), row(() => -1), row(() => -2)]);
  assert.deepEqual([skill.pbo, skill.positive, skill.meanR, skill.picks], [0, 1, 1, [252, 0, 0]]);
  // Each looks best only in its own half, so the pick always disappoints.
  const luck = selectionTest([row(i => (i < 5 ? 1 : -1)), row(i => (i < 5 ? -1 : 1))]);
  assert.ok(luck.pbo > 0.9 && luck.meanR < 0);
});
