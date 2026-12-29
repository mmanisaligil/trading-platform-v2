import test from 'node:test';
import assert from 'node:assert/strict';
import { fitRidge, fitBoost } from '../lab/core/gbt.js';
import { seeded } from '../tools/lib/significance.js';

function make(seed, n, signal, k = 4) {
  const rand = seeded(seed), cols = Array.from({ length: k }, () => new Float32Array(n)), y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (const c of cols) c[i] = 2 * rand() - 1;
    y[i] = signal(cols.map(c => c[i])) + (rand() + rand() + rand() - 1.5);
  }
  return { cols, y, row: (i) => cols.map(c => c[i]) };
}
/** Share of the target's variance explained on fresh data. */
function skill(predict, d) {
  const n = d.y.length, m = d.y.reduce((a, b) => a + b, 0) / n;
  let e = 0, v = 0;
  for (let i = 0; i < n; i++) { e += (d.y[i] - predict(d.row(i))) ** 2; v += (d.y[i] - m) ** 2; }
  return 1 - e / v;
}

test('ridge finds planted weights', () => {
  const d = make(1, 20_000, r => 0.2 * r[0] - 0.1 * r[2]), p = fitRidge(d.cols, d.y);
  assert.ok(Math.abs(p([1, 0, 0, 0]) - p([0, 0, 0, 0]) - 0.2) < 0.02);
  assert.ok(Math.abs(p([0, 0, 1, 0]) - p([0, 0, 0, 0]) + 0.1) < 0.02);
  assert.ok(Math.abs(p([0, 1, 0, 0]) - p([0, 0, 0, 0])) < 0.02);
});

test('trees find a pattern a line cannot, and name the inputs that carry it', () => {
  const f = (r) => (r[0] > 0.2 ? (r[1] > 0 ? 0.3 : -0.3) : 0), a = make(2, 30_000, f), b = make(3, 20_000, f);
  const p = fitBoost(a.cols, a.y, { trees: 100, minLeaf: 200 }), truth = skill(f, b);
  assert.ok(skill(p, b) > 0.8 * truth, `${skill(p, b)} of ${truth}`);
  assert.ok(skill(fitRidge(a.cols, a.y), b) < 0.4 * truth);
  assert.ok(p.gain[0] + p.gain[1] > 0.9);
});

test('on pure noise neither learner claims skill on fresh data', () => {
  const a = make(4, 30_000, () => 0), b = make(5, 20_000, () => 0);
  assert.ok(skill(fitRidge(a.cols, a.y), b) < 0.001);
  assert.ok(skill(fitBoost(a.cols, a.y, { trees: 100 }), b) < 0.001);
});
