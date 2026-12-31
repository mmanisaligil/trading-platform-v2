// ══════════════════════════════════════════════════════════════════
// TOOLS · COMMAND-LINE OPTIONS   (tools/lib/args.js)
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { arg, argRaw } from '../tools/lib/args.js';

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
