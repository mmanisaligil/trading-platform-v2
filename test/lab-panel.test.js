import test from 'node:test';
import assert from 'node:assert/strict';
import { Panel, HOUR } from '../lab/crypto/panel.js';
import { scramble } from '../lab/core/clock.js';
import { seeded } from '../tools/lib/significance.js';

const HOUR0 = Date.UTC(2019, 8, 1), at = (h) => HOUR0 + h * HOUR;
/** A coin whose open in hour i is 100 + i and whose close is 100 + i + 1. */
function coin(sym, first, n, funding = {}) {
  const c = { sym, first, n, paid: new Float64Array(n + 1), funded: new Int32Array(n + 1).fill(-1) };
  for (const f of ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb', 'prem']) c[f] = new Float32Array(n);
  for (let i = 0; i < n; i++) { c.o[i] = 100 + i; c.c[i] = 101 + i; c.qv[i] = 1; c.tb[i] = 0.5; c.trades[i] = 1; c.prem[i] = 0.001 * i; }
  for (const [h, rate] of Object.entries(funding)) { c.paid[h] = rate; c.funded[h] = +h; }
  return c;
}

test('panel: a view knows the bars that have closed, and nothing newer', () => {
  const p = new Panel([coin('A', 10, 50)]), v = p.at(at(30)), [a] = v.live(0);
  assert.equal(v.price(a), 120);                         // bar 19 of the coin closed at hour 30
  assert.equal(v.price(a, 5), 115);
  assert.ok(Math.abs(v.move(a, 10) - (120 / 110 - 1)) < 1e-6);
  assert.equal(v.sum(a, 'qv', 24), 20);                  // only 20 hours old
  assert.equal(v.age(a), 20);
  assert.throws(() => v.price(a, -1), /only looks back/);
  assert.equal(p.at(at(30)).live(21).length, 0);
  assert.equal(p.at(at(10)).live(0).length, 0);
  assert.equal(p.at(at(61)).live(0).length, 0);          // dead
});

test('panel: funding is billed on the price at the time, inside the hold only', () => {
  const p = new Panel([coin('A', 0, 50, { 10: 0.01, 18: 0.02, 26: 0.03 })]);
  const got = p.held('A', at(10), at(26));               // enters after the settlement of hour 10
  assert.ok(Math.abs(got - (126 / 110 - 1 - (0.02 * 118 + 0.03 * 126) / 110)) < 1e-6);
  assert.equal(p.held('A', at(60), at(70)), null);
});

test('panel: a coin that dies during the hold leaves at its last price', () => {
  const p = new Panel([coin('A', 0, 30)]);
  assert.ok(Math.abs(p.held('A', at(20), at(90)) - (130 / 120 - 1)) < 1e-6);
});

test('panel: a settlement on the hour of the decision is not known yet', () => {
  const p = new Panel([coin('A', 0, 50, { 16: 0.01, 24: 0.02 })]), v = p.at(at(24)), [a] = v.live(0);
  assert.ok(Math.abs(v.funding(a, 24) - 0.01) < 1e-12);
  assert.equal(v.fundingAge(a), 7);
  assert.equal(p.at(at(12)).fundingAge(a), Infinity);
});

test('panel: the premium needs nine tenths of its hours', () => {
  const c = coin('A', 0, 100);
  assert.ok(Math.abs(new Panel([c]).at(at(50)).premium(c, 10) - 0.0445) < 1e-6);
  c.prem.fill(NaN, 44, 47);
  assert.ok(Number.isNaN(new Panel([c]).at(at(50)).premium(c, 10)));
});

test('panel: changing the future leaves every earlier view as it was', () => {
  const p = new Panel([coin('A', 0, 100, { 8: 0.01, 60: 0.01 })]), q = p.withFutureChanged(at(50), scramble(seeded(4)));
  const look = (panel, h) => { const v = panel.at(at(h)), [a] = v.live(0); return [v.price(a), v.move(a, 24), v.sum(a, 'tb', 24), v.funding(a, 48), v.premium(a, 24)]; };
  assert.deepEqual(look(q, 50), look(p, 50));
  assert.notDeepEqual(look(q, 60), look(p, 60));
});
