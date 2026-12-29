import test from 'node:test';
import assert from 'node:assert/strict';
import { Panel, HOUR } from '../lab/crypto/panel.js';
import { FACTS, eventHours, factsOf, fitCut, leaving } from '../lab/crypto/rollout.js';
import { listed, placeOf } from '../lab/crypto/listed.js';
import { seeded } from '../tools/lib/significance.js';

const HOUR0 = Date.UTC(2019, 8, 1), at = (h) => HOUR0 + h * HOUR, RULE = { size: 0.1, volume: 1e6 };
/** Flat at 100 apart from the hours in `moves` (hour → return of that hour). */
const coin = (moves, n = 1000, sym = 'AUSDT') => {
  const c = { sym, first: 0, n, paid: new Float64Array(n + 1), funded: new Int32Array(n + 1).fill(-1) };
  for (const f of ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb', 'prem']) c[f] = new Float32Array(n).fill(1);
  let p = 100;
  for (let i = 0; i < n; i++) { c.o[i] = p; p *= 1 + (moves[i] ?? 0); c.c[i] = p; c.qv[i] = 2e6; c.tb[i] = 1e6; }
  return c;
};
const market = (moves, n) => new Panel([coin(moves, n)]);
const events = (p, rule = RULE) => { const out = []; for (let h = 725; h < 990; h++) for (const x of leaving(p.at(at(h)), rule)) out.push([h, x.side]); return out; };

test('rollout: a rise is sold exactly when it is 24 hours old, a fall is bought', () => {
  assert.deepEqual(events(market({ 800: 0.2 })), [[824, -1]]);      // hour 800 leaves the window during hour 824
  assert.deepEqual(events(market({ 800: -0.2 })), [[824, 1]]);
});

test('rollout: only the largest hour of its direction counts', () => {
  assert.deepEqual(events(market({ 800: 0.12, 810: 0.2 })), [[834, -1]]);
  assert.deepEqual(events(market({ 800: 0.12, 810: -0.2 })), [[824, -1], [834, 1]]);
});

test('rollout: small moves, quiet coins and young coins are left out', () => {
  assert.deepEqual(events(market({ 800: 0.09 })), []);
  assert.deepEqual(events(market({ 800: 0.2 }), { size: 0.1, volume: 1e9 }), []);
  const young = market({ 600: 0.2 });
  assert.deepEqual(leaving(young.at(at(624)), RULE), []);
});

test('listed: only coins among the ten largest gainers or losers are traded', () => {
  const crowd = (k, move) => Array.from({ length: k }, (_, i) => coin({ 805: move }, 1000, `B${i}USDT`)), decide = (coins) => listed()(new Panel(coins).at(at(824))).filter(x => x.key === 'AUSDT');
  assert.deepEqual(decide([coin({ 800: 0.2 }), ...crowd(9, 0.3)]).map(x => x.side), [-1]);
  assert.deepEqual(decide([coin({ 800: 0.2 }), ...crowd(10, 0.3)]), []);
  assert.deepEqual(decide([coin({ 800: -0.2 }), ...crowd(10, 0.3)]).map(x => x.side), [1]);   // the gainers don't push it off the losers' list
  assert.deepEqual(decide([coin({ 800: -0.2 }), ...crowd(10, -0.3)]), []);
  assert.equal(placeOf(new Map([['A', 0.1], ['B', 0.2], ['C', 0.1]]), 'A', true), 2);
});

test('rollout: the shortlist of hours holds every event', () => {
  assert.deepEqual(eventHours(market({ 800: 0.2, 850: -0.11, 900: 0.01 }), 0.1), [at(824), at(874)]);
});

test('rollout: facts are finite, one for each name, and mirror with the direction', () => {
  const f = (m) => { const v = market({ 800: m }).at(at(824)); return factsOf(v, leaving(v, RULE)[0]); }, up = f(0.2), down = f(-0.2);
  assert.equal(up.length, FACTS.length);
  assert.ok([...up, ...down].every(Number.isFinite));
  assert.equal(up[0], -1); assert.equal(down[0], 1);
  assert.ok(Math.abs(up[3] + 0.2) < 1e-5 && Math.abs(down[3] - 0.2) < 1e-5);
});

test('rollout: the model finds a planted effect and ignores a wild input', () => {
  const rand = seeded(3), rows = [], y = [];
  for (let i = 0; i < 3000; i++) { const r = FACTS.map(() => rand() - 0.5); rows.push(r); y.push(0.01 * r[1] + 0.002 * (rand() - 0.5)); }
  const m = fitCut(rows, y), probe = (j, v) => { const r = FACTS.map(() => 0); r[j] = v; return m(r); };
  assert.ok(Math.abs(probe(1, 0.4) - probe(1, -0.4) - 0.008 / 1.1) < 5e-4);
  assert.ok(Math.abs(probe(7, 1e9)) < 1e-3);
});
