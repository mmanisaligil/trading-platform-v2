// ══════════════════════════════════════════════════════════════════
// TOOLS · SHARED HELPERS   (tools/lib/args.js, tools/lib/stats.js)
//
// These replaced copies inside the tools. The statistics back published
// findings, so the pinned numbers below were computed with the ORIGINAL
// copies in decide-s1/s3/s4-score.js before they were removed. If one of them
// moves, the published numbers move too.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { arg, argRaw } from '../tools/lib/args.js';
import { mean, spearman, gateLiftCI } from '../tools/lib/stats.js';

const argv = (...words) => ['node', 'tool.js', ...words];

test('arg: value after the flag, fallback when absent, null by default', () => {
  assert.equal(arg('tf', '1h', argv('--tf', '4h')), '4h');
  assert.equal(arg('tf', '1h', argv('--dir', 'LONG')), '1h');
  assert.equal(arg('tf', undefined, argv()), null);
  assert.equal(arg('tf', '1h', argv('--tf', '0')), '0');            // a string, so not "empty"
  assert.equal(arg('tf', '1h', argv('--tf', '4h', '--tf', '1d')), '4h'); // first one wins
});

test('arg: a flag with a missing or empty value falls back', () => {
  assert.equal(arg('tf', '1h', argv('--tf')), '1h');
  assert.equal(arg('tf', '1h', argv('--tf', '')), '1h');
  assert.equal(arg('dir', null, argv('--dir', '--label', 'X')), '--label');  // the next word is not checked
});

test('argRaw: same lookup, but a flag without a value does not fall back', () => {
  assert.equal(argRaw('limit', 60, argv('--limit', '5')), '5');
  assert.equal(argRaw('limit', 60, argv()), 60);
  assert.equal(argRaw('limit', 60, argv('--limit')), undefined);
  assert.equal(argRaw('limit', 60, argv('--limit', '')), '');
});

test('arg and argRaw read process.argv by default', () => {
  const saved = process.argv;
  try {
    process.argv = argv('--tf', '4h');
    assert.equal(arg('tf'), '4h');
    assert.equal(argRaw('tf'), '4h');
  } finally { process.argv = saved; }
});

test('mean: 0 for an empty array', () => {
  assert.equal(mean([1, 2, 6]), 3);
  assert.equal(mean([]), 0);
});

test('spearman: order only, ties share the average rank, 0 when a side is constant', () => {
  assert.equal(spearman([1, 2, 3, 4], [1, 10, 100, 1000]), 1);
  assert.equal(spearman([1, 2, 3, 4], [9, 7, 5, -3]), -1);
  assert.equal(spearman([1, 1, 1], [1, 2, 3]), 0);
  assert.equal(spearman([], []), 0);
  // ranks [1, 2.5, 2.5, 4] vs [1, 2, 3, 4]: 4.5 / √(4.5 · 5)
  assert.ok(Math.abs(spearman([1, 2, 2, 3], [1, 2, 3, 4]) - 4.5 / Math.sqrt(22.5)) < 1e-12);
});

// 40 synthetic trades whose R rises a little with the score, with ties.
const scores = Array.from({ length: 40 }, (_, i) => (i * 7) % 11);
const R = Array.from({ length: 40 }, (_, i) => ((i * 13) % 17) / 5 - 1.4 + ((i * 7) % 11) / 10);

test('spearman and gateLiftCI: pinned to the original copies, per tool seed', () => {
  assert.equal(spearman(scores, R), 0.2892554570684598);
  const pinned = [
    [20260902, { lo: -0.072, hi: 0.552, mid: 0.238 }, { lo: -0.08,  hi: 0.9,   mid: 0.39 }],   // decide-s1
    [20260903, { lo: -0.08,  hi: 0.557, mid: 0.234 }, { lo: -0.143, hi: 0.882, mid: 0.385 }],  // decide-s3
    [20260904, { lo: -0.075, hi: 0.565, mid: 0.24 },  { lo: -0.115, hi: 1.005, mid: 0.421 }],  // decide-s4
  ];
  for (const [seed, half, quarter] of pinned) {
    assert.deepEqual(gateLiftCI(scores, R, 0.5, { seed }), half);
    assert.deepEqual(gateLiftCI(scores, R, 0.25, { seed, iters: 500 }), quarter);
  }
});

test('gateLiftCI: keeping everything lifts nothing, and the seed is required', () => {
  const all = gateLiftCI(scores, R, 1, { seed: 1, iters: 200 });
  assert.ok(Object.values(all).every(v => Math.abs(v) === 0));
  assert.throws(() => gateLiftCI(scores, R, 0.5, {}), /seed/);
});
