import test from 'node:test';
import assert from 'node:assert/strict';
import { fitLogistic, fitTrees } from '../lab/core/learn.js';
import { seeded } from '../tools/lib/significance.js';

const make = (seed, n, chance) => {
  const rand = seeded(seed), X = [], y = [];
  for (let i = 0; i < n; i++) { const r = [2 * rand() - 1, 2 * rand() - 1]; X.push(r); y.push(rand() < chance(r) ? 1 : 0); }
  return { X, y };
};
const brier = (predict, { X, y }) => X.reduce((s, r, i) => s + (predict(r) - y[i]) ** 2, 0) / X.length;
const slope = (r) => 1 / (1 + Math.exp(-(0.4 + 1.5 * r[0])));
// The second input only matters when the first is high. A fully symmetric pattern (both high or both low) is a known
// blind spot of greedy trees: at 100 trees they recover about an eighth of it.
const nested = (r) => (r[0] > 0.3 ? (r[1] > 0 ? 0.7 : 0.5) : 0.45);

test('logistic regression finds a planted slope', () => {
  const p = fitLogistic(...Object.values(make(1, 6000, slope)));
  for (const x of [-0.8, 0, 0.8]) assert.ok(Math.abs(p([x, 0]) - slope([x])) < 0.03, `${x}: ${p([x, 0])}`);
});

test('trees find a nested pattern, and more of it than a straight line', () => {
  const train = make(2, 8000, nested), fresh = make(3, 8000, nested);
  const trees = brier(fitTrees(train.X, train.y), fresh), line = brier(fitLogistic(train.X, train.y), fresh), best = brier(nested, fresh);
  assert.ok(trees - best < 0.001, `trees miss ${trees - best}`);
  assert.ok(trees < line - 0.001, `line ${line}, trees ${trees}`);
});

test('on pure noise neither model beats the usual rate on fresh data by more than chance', () => {
  const train = make(4, 5000, () => 0.52), fresh = make(5, 5000, () => 0.52), usual = brier(() => 0.52, fresh);
  for (const fit of [fitLogistic, fitTrees]) assert.ok(brier(fit(train.X, train.y), fresh) > usual - 0.001);
});
