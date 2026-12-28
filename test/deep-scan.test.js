// ══════════════════════════════════════════════════════════════════
// TEST · Watchdog deep scan — what the result means, and how it fails
//
// The deep view renders this object as "the state of the pair on this bar".
// Pinned: it is the newest CLOSED bar, every registry scenario answers in
// registry order, it agrees with TradeRecon on the same bar, and anything that
// goes wrong rejects instead of returning a half-filled state.
// ══════════════════════════════════════════════════════════════════

import test, { mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { deepScan } from '../src/ui/watchdog/deep-scan.js';
import { createScanner } from '../src/ui/recon/scanner.js';
import { classifyPip } from '../src/ui/recon/pips.js';
import { barsNeeded } from '../src/live/evaluate.js';
import { SCENARIOS } from '../src/scenarios/registry.js';

const HOUR = 3_600_000;
const STEP = { '1h': HOUR, '4h': 4 * HOUR, '1d': 24 * HOUR };
const NOW = Date.UTC(2026, 8, 13, 13, 30);              // the 12:00 4h bar is still forming
mock.timers.enable({ apis: ['Date'], now: NOW });

const DAY = 24 * HOUR;
const PATHS = {
  rising:  (t) => 100 + (t - NOW) / DAY * 0.1 + 0.4 * Math.sin(t / HOUR / 9),
  falling: (t) => 100 - (t - NOW) / DAY * 0.1 + 0.4 * Math.sin(t / HOUR / 9),
  // Long squeezes broken by sharp moves, so scenarios do become eligible.
  bursts:  (t) => { const p = t / DAY / 12, k = Math.floor(p), f = p - k; return 100 + 6 * ((k % 5) + Math.max(0, f - 0.85) / 0.15) + 0.5 * Math.sin(t / HOUR / 5); },
};
let calls, exchange;
beforeEach(() => { calls = []; exchange = { path: PATHS.rising, history: {}, status: {}, down: false }; mock.timers.setTime(NOW); });

function bar(t, step, path) {
  const o = path(t), c = path(t + step);
  return [t, String(o), String(Math.max(o, c) + 0.3), String(Math.min(o, c) - 0.3), String(c), '1000', t + step - 1, '100000', 500, '500', '50000', '0'];
}
globalThis.fetch = async (url) => {
  const q = new URL(url).searchParams;
  const symbol = q.get('symbol'), interval = q.get('interval'), limit = Number(q.get('limit'));
  calls.push({ symbol, interval, limit });
  if (exchange.down) throw new TypeError('fetch failed');
  const status = exchange.status[interval] ?? 200;
  const step = STEP[interval], n = Math.min(limit, exchange.history[interval] ?? Infinity);
  const forming = Math.floor(Date.now() / step) * step;
  const rows = Array.from({ length: n }, (_, i) => bar(forming - (n - 1 - i) * step, step, exchange.path));
  rows[rows.length - 1][4] = '999999';                  // the forming bar's price must never be seen
  return { ok: status === 200, status, json: async () => rows, headers: { get: () => null } };
};

test('the result describes the newest closed bar, with the klines behind it', async () => {
  const r = await deepScan('BTCUSDT', '4h');
  const lastClosed = Date.UTC(2026, 8, 13, 8, 0);
  assert.deepEqual([r.symbol, r.tf, r.scannedAt], ['BTCUSDT', '4h', NOW]);
  assert.equal(r.barOpen, lastClosed);
  assert.equal(r.klines.length, barsNeeded('4h'));
  assert.equal(r.klines.at(-1)[0], lastClosed);
  assert.equal(r.state.bar, r.klines.at(-1));
  assert.ok(r.klines.every(k => k[4] !== '999999'));
  assert.equal(r.state.d.price, PATHS.rising(lastClosed + STEP['4h']));
});

test('every registry scenario answers, in registry order; only an eligible one carries a geometry', async () => {
  exchange.path = PATHS.bursts;
  let eligible = 0, refused = 0;
  for (let i = 0; i < 90; i++) {                        // 15 days of 4h bars
    mock.timers.setTime(NOW + i * STEP['4h']);
    const { results } = await deepScan('BTCUSDT', '4h');
    assert.deepEqual(results.map(r => r.id), SCENARIOS.map(s => s.scenario.id));
    for (const r of results) {
      if (r.eligible) { eligible++; assert.equal(r.reason, null); assert.ok(['LONG', 'SHORT'].includes(r.dir)); }
      else { refused++; assert.ok(r.reason); assert.equal(r.geo, null); }
      if (!r.geo) continue;
      assert.equal(r.geo.dir, r.dir);
      assert.ok(r.dir === 'LONG' ? r.geo.sl < r.geo.tp2 : r.geo.sl > r.geo.tp2, `${r.id} stop and target on the wrong sides`);
    }
  }
  assert.ok(eligible > 0 && refused > 0, `the path must exercise both outcomes (eligible ${eligible}, refused ${refused})`);
});

test('TradeRecon and the Watchdog say the same thing about the same bar', async () => {
  exchange.path = PATHS.bursts;
  const scanner = createScanner({ queue: { push: (fn) => fn() } });
  for (let i = 0; i < 12; i++) {
    mock.timers.setTime(NOW + i * STEP['4h']);
    const deep = await deepScan('BTCUSDT', '4h');
    const { rec } = await scanner.scan('BTCUSDT', '4h');
    assert.equal(rec.barOpen, deep.barOpen);
    assert.deepEqual(rec.regime, { vol: deep.state.regime, trend: deep.trend });
    assert.deepEqual(rec.pips, SCENARIOS.map((s, k) => classifyPip(deep.results[k], s)));
  }
});

test('trend is the direction of the market, not a label', async () => {
  assert.equal((await deepScan('BTCUSDT', '4h')).trend, 'BULL');
  exchange.path = PATHS.falling;
  assert.equal((await deepScan('BTCUSDT', '4h')).trend, 'BEAR');
});

test('the higher timeframe is read under its own key, and 1d has none', async () => {
  const h4 = await deepScan('BTCUSDT', '4h');
  assert.deepEqual(calls.map(c => c.interval).sort(), ['1d', '4h']);
  assert.ok(calls.every(c => c.symbol === 'BTCUSDT'));
  assert.deepEqual(Object.keys(h4.state.htfData), ['1d']);
  assert.equal(h4.state.htfData['1d'].bullEMA, true);
  calls.length = 0;
  const d1 = await deepScan('BTCUSDT', '1d');
  assert.deepEqual(calls.map(c => c.interval), ['1d']);
  assert.equal(d1.state.htfData, null);
});

test('too little higher-timeframe history reads as "not assessed", never as neutral', async () => {
  exchange.history = { '1d': 40 };
  const r = await deepScan('NEWUSDT', '4h');
  assert.equal(r.state.htfData, null);
  assert.equal(r.results.length, SCENARIOS.length);
});

test('too little primary history rejects instead of analysing a short window', async () => {
  exchange.history = { '4h': 400 };                     // 399 closed + 1 forming: one short
  await assert.rejects(deepScan('NEWUSDT', '4h'), /need 400 bars.*have 399/);
  exchange.history = { '4h': 401 };
  assert.equal((await deepScan('NEWUSDT', '4h')).klines.length, 400);
});

test('an HTTP error on either timeframe, or no network, rejects', async () => {
  exchange.status = { '4h': 400 };
  await assert.rejects(deepScan('NOPEUSDT', '4h'), /HTTP 400/);
  exchange.status = { '1d': 503 };
  await assert.rejects(deepScan('BTCUSDT', '4h'), /HTTP 503/);
  exchange.down = true;
  await assert.rejects(deepScan('BTCUSDT', '4h'), /fetch failed/);
});

test('an unknown timeframe rejects before any request', async () => {
  await assert.rejects(deepScan('BTCUSDT', '7m'), /timeframe/);
  assert.equal(calls.length, 0);
});
