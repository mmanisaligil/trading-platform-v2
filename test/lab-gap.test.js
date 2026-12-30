import test from 'node:test';
import assert from 'node:assert/strict';
import { Panel, HOUR } from '../lab/crypto/panel.js';
import { addBybit, GapPanel, choose } from '../lab/crypto/gap.js';

const FIRST = Date.UTC(2019, 8, 1);
/** One coin, price 100 on both sides, 40 hours; longs pay 1% on Binance and 0.4% on Bybit at hour 8. */
function world() {
  const n = 40, c = { sym: 'AUSDT', first: 0, n, paid: new Float64Array(n + 1), funded: new Int32Array(n + 1).fill(-1) };
  for (const f of ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb', 'prem']) c[f] = new Float32Array(n).fill(f === 'prem' ? 0 : 100);
  c.paid[8] = 0.01; c.funded[8] = 8;
  const candles = [];
  for (let i = 0; i < 30; i++) candles.push(FIRST + i * HOUR, 100, 100, 100, 100, 1e6);
  const p = new Panel([c]);
  addBybit(p.coins, (kind) => Float64Array.from(kind === '1h' ? candles : [FIRST + 8 * HOUR, 0.004]));
  return Object.setPrototypeOf(p, GapPanel.prototype);
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('both legs: prices cancel, a long on the dearer side pays the difference', () => {
  const w = world(), at = (h) => FIRST + h * HOUR;
  near(w.pair('AUSDT', at(1), at(20)).ret, -0.006);
  near(w.pair('AUSDT', at(8), at(20)).ret, 0);             // the payment of hour 8 was over when it entered
  near(w.pair('AUSDT', at(9), at(20)).ret, 0);
  assert.deepEqual(w.pair('AUSDT', at(20), at(38)), { ret: 0, ended: true });      // Bybit stopped at hour 30
  assert.equal(w.pair('AUSDT', at(35), at(38)), null);
});

test('a coin comes in above the mark, stays on its side, and never turns while it is held', () => {
  const row = (sym, gap) => ({ sym, gap, fee: 0.002 });
  assert.deepEqual(choose([row('A', 0.004), row('B', -0.005), row('C', 0.001)], {}), { B: { side: 1, fee: 0.002 }, A: { side: -1, fee: 0.002 } });
  assert.deepEqual(Object.keys(choose([row('A', 0.001), row('C', 0.001)], { A: { side: -1 } })), ['A']);
  assert.deepEqual(choose([row('A', -0.001)], { A: { side: -1 } }), {});
  assert.deepEqual(choose([row('A', -0.004)], { A: { side: -1 } }).A.side, 1);      // out and in again on the other side
});
