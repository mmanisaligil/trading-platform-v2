import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR } from '../lab/crypto/panel.js';
import { HedgedPanel, addSpot, spotName, spotVolume } from '../lab/crypto/carry.js';
import { scramble } from '../lab/core/clock.js';
import { seeded } from '../tools/lib/significance.js';

const HOUR0 = Date.UTC(2019, 8, 1), at = (h) => HOUR0 + h * HOUR;
/** Contract 1000AUSDT and its coin AUSDT, a thousandth of the price. path(i) is the open of hour i. */
function market(path, funding = {}, n = 200) {
  const c = { sym: '1000AUSDT', first: 0, n, paid: new Float64Array(n + 1), funded: new Int32Array(n + 1).fill(-1) };
  for (const f of ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb', 'prem']) c[f] = new Float32Array(n).fill(1);
  const spot = new Float64Array(n * 8);
  for (let i = 0; i < n; i++) { c.o[i] = path(i); c.c[i] = path(i + 1); spot.set([at(i), path(i) / 1000, 0, 0, path(i + 1) / 1000, 2e6, 5, 1], i * 8); }
  for (const [h, r] of Object.entries(funding)) { c.paid[h] = r; c.funded[h] = +h; }
  const p = new HedgedPanel([c]);
  addSpot(p.coins, (s) => (s === 'AUSDT' ? spot : null));
  return p;
}
const near = (a, b, e = 1e-5) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test('carry: names of the spot markets', () => {
  assert.deepEqual(spotName('1000PEPEUSDT'), ['1000PEPEUSDT', 'PEPEUSDT']);
  assert.deepEqual(spotName('1000000MOGUSDT')[1], 'MOGUSDT');
  assert.deepEqual(spotName('LUNA2USDT')[0], 'LUNAUSDT');
  assert.deepEqual(spotName('BNXUSDT#2'), ['BNXUSDT', 'BNXUSDT']);
});

test('carry: price moves cancel and the funding stays', () => {
  const p = market(i => 100 + i / 4, { 8: 0.01, 16: 0.02 }), r = p.hedged('1000AUSDT', at(8), at(48));
  near(r.ret, 0.02 * 104 / 102);                          // the settlement of hour 8 came before the entry
  near(r.spot, 112 / 102); near(r.perp, 112 / 102);
  assert.equal(r.squeezed, false);
});

test('carry: a squeeze closes both legs at that hour', () => {
  const p = market(i => (i < 20 ? 100 : 100 + 10 * (i - 19))), r = p.hedged('1000AUSDT', at(0), at(60));
  assert.equal(r.squeezed, true);
  near(r.ret, -0.01); near(r.perp, 1.8);
});

test('carry: spot volume looks back only, and changing the future leaves it alone', () => {
  const p = market(() => 100, {}, 1000), v = p.at(at(800));
  near(spotVolume(v, p.coins[0]), 48e6, 1);
  const q = p.withFutureChanged(at(800), scramble(seeded(2)));
  near(spotVolume(q.at(at(800)), q.coins[0]), 48e6, 1);
  assert.ok(Math.abs(spotVolume(q.at(at(900)), q.coins[0]) - 48e6) > 1);
  assert.notEqual(q.hedged('1000AUSDT', at(700), at(900)).ret, p.hedged('1000AUSDT', at(700), at(900)).ret);
});
