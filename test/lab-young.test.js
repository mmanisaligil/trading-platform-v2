import test from 'node:test';
import assert from 'node:assert/strict';
import { Panel, HOUR } from '../lab/crypto/panel.js';
import { youngAgainstOld } from '../lab/crypto/young.js';

const HOUR0 = Date.UTC(2019, 8, 1), D = 24, N = 500 * D;
const coin = (sym, first, qv = 1e6) => {
  const n = N - first, c = { sym, first, n, paid: new Float64Array(n + 1), funded: new Int32Array(n + 1).fill(-1) };
  for (const f of ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb', 'prem']) c[f] = new Float32Array(n).fill(1);
  c.qv.fill(qv);
  for (let i = 0; i <= n; i += 8) c.funded[i] = i;
  return c;
};
const many = (name, k, first, qv) => Array.from({ length: k }, (_, i) => coin(`${name}${i}USDT`, first, qv));
const weights = (coins) => youngAgainstOld()(new Panel(coins).at(HOUR0 + 490 * D * HOUR));

test('young coins: old ones long, young ones short, nothing else', () => {
  const w = weights([...many('OLD', 12, 0), ...many('NEW', 10, 300 * D), ...many('FRESH', 5, 480 * D), ...many('SMALL', 5, 300 * D, 1e5)]);
  assert.equal(Object.keys(w).length, 22);
  assert.ok(Math.abs(w.OLD0USDT.w - 0.5 / 12) < 1e-12 && Math.abs(w.NEW0USDT.w + 0.05) < 1e-12);
  assert.ok(Math.abs(Object.values(w).reduce((s, x) => s + x.w, 0)) < 1e-12);
});

test('young coins: no book with fewer than ten on a side', () => assert.equal(weights([...many('OLD', 12, 0), ...many('NEW', 9, 300 * D)]), null));
