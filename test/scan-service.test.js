// ══════════════════════════════════════════════════════════════════
// TEST · the shared scan service — cache, freshness, failures, pacing
//
// TradeRecon and the Predictive Engine read one cache and spend one request
// budget. Pinned: a pair is analysed once per closed bar, a new bar always
// rescans, a failure never becomes a cached record, and the queue keeps to
// the pace it was given. The clock, timers and fetch are all stubbed.
// ══════════════════════════════════════════════════════════════════

import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { barsNeeded, htfBarsNeeded } from '../src/live/evaluate.js';
import { SCENARIOS } from '../src/scenarios/registry.js';
import { CancelledError } from '../src/adapters/queue.js';

const MIN = 60_000, HOUR = 60 * MIN, H4 = 4 * HOUR, D1 = 24 * HOUR;
const STEP = { '1h': HOUR, '4h': H4, '1d': D1 };
const START = Date.UTC(2026, 8, 13, 13, 30);          // the 12:00 4h bar is still forming

// The queue captures Date.now when it is built, so the clock is stubbed before
// the service is imported, and stays stubbed for the whole file.
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START });
const { scanQueue, scanner } = await import('../src/ui/scan-service.js');

// ── A fake exchange: a price path that depends only on the bar's open time ──
const bar = (t, step) => {
  const at = (x) => 100 + 8 * Math.sin(x / D1 / 9) + 2 * Math.sin(x / HOUR / 7);
  const o = at(t), c = at(t + step);
  return [t, String(o), String(Math.max(o, c) + 0.6), String(Math.min(o, c) - 0.6), String(c), '1000', t + step - 1, '100000', 500, '500', '50000', '0'];
};
let calls, exchange;
function reset(over = {}) {
  calls = [];
  exchange = { status: () => 200, weight: null, lagBars: 0, history: Infinity, latencyMs: 0, ...over };
}
globalThis.fetch = async (url) => {
  const u = new URL(url), q = u.searchParams;
  const call = { symbol: q.get('symbol'), interval: q.get('interval'), limit: Number(q.get('limit')), at: Date.now() };
  calls.push(call);
  const { latencyMs, history, lagBars, weight } = exchange;
  const status = exchange.status(call);
  if (latencyMs) await new Promise(r => setTimeout(r, latencyMs));
  call.doneAt = Date.now();
  const step = STEP[call.interval], n = Math.min(call.limit, history);
  const forming = Math.floor(call.at / step) * step - lagBars * step;
  const rows = Array.from({ length: n }, (_, i) => bar(forming - (n - 1 - i) * step, step));
  return {
    ok: status === 200, status, json: async () => rows,
    headers: { get: (h) => (h === 'x-mbx-used-weight-1m' && weight != null ? String(weight) : null) },
  };
};

const flush = () => new Promise(r => setImmediate(r));
/** Run the stubbed clock forward by `ms`, letting promises settle on the way. */
async function advance(ms, step = 25) {
  await flush();
  for (let left = ms; left > 0; left -= step) { mock.timers.tick(Math.min(step, left)); await flush(); }
}
/** Drive the clock until the promise settles; returns { value } or { error }. */
async function settle(promise, maxMs = 5 * MIN) {
  let out = null;
  promise.then(value => { out = { value }; }, error => { out = { error }; });
  await flush();
  for (let t = 0; !out && t < maxMs; t += 25) await advance(25);
  assert.ok(out, `not settled after ${maxMs} ms of stubbed time`);
  return out;
}
const scan = async (...a) => { const r = await settle(scanner.scan(...a)); if (r.error) throw r.error; return r.value; };

test('a first scan asks for one live window per timeframe and records the newest CLOSED bar', async () => {
  reset();
  assert.equal(scanner.get('AAAUSDT', '4h'), null);
  const { rec, cached } = await scan('AAAUSDT', '4h');
  assert.equal(cached, false);
  assert.deepEqual(calls.map(c => c.interval).sort(), ['1d', '4h']);
  // One bar more than needed, because the newest one the exchange returns is still forming.
  assert.equal(calls.find(c => c.interval === '4h').limit, barsNeeded('4h') + 1);
  assert.equal(calls.find(c => c.interval === '1d').limit, htfBarsNeeded('4h') + 1);

  const lastClosed = Date.UTC(2026, 8, 13, 8, 0);
  assert.equal(rec.barOpen, lastClosed);
  assert.equal(rec.close, Number(bar(lastClosed, H4)[4]));
  assert.equal(rec.pips.length, SCENARIOS.length);
  assert.deepEqual([rec.symbol, rec.tf], ['AAAUSDT', '4h']);
  assert.ok(scanner.isFresh(rec));
});

test('a second scan on the same bar costs nothing and returns the same record', async () => {
  reset();
  const first = await scan('BBBUSDT', '4h');
  calls.length = 0;
  const again = await scan('BBBUSDT', '4h');
  assert.equal(again.cached, true);
  assert.equal(again.rec, first.rec);
  assert.equal(scanner.get('BBBUSDT', '4h'), first.rec);
  assert.equal(calls.length, 0);
});

test('the cache is per pair AND per timeframe; 1d has no higher timeframe to fetch', async () => {
  reset();
  await scan('CCCUSDT', '4h');
  calls.length = 0;
  assert.equal(scanner.get('CCCUSDT', '1d'), null);
  const day = await scan('CCCUSDT', '1d');
  assert.equal(day.cached, false);
  assert.deepEqual(calls.map(c => c.interval), ['1d']);
  assert.equal(scanner.get('CCCUSDT', '4h').tf, '4h');
  assert.equal((await scan('DDDUSDT', '4h')).cached, false);
});

test('force rescans a fresh pair and replaces its record', async () => {
  reset();
  const first = await scan('EEEUSDT', '4h');
  calls.length = 0;
  const forced = await scan('EEEUSDT', '4h', { force: true });
  assert.equal(forced.cached, false);
  assert.equal(calls.length, 2);
  assert.notEqual(forced.rec, first.rec);
  assert.equal(scanner.get('EEEUSDT', '4h'), forced.rec);
});

test('a new closed bar makes the record stale, and the next scan moves to it', async () => {
  reset();
  const { rec: old } = await scan('FFFUSDT', '4h');
  const boundary = old.barOpen + 2 * H4;                // when the bar after `old` closes
  mock.timers.setTime(boundary - 1);
  assert.ok(scanner.isFresh(old), 'still the newest closed bar 1 ms before the close');
  mock.timers.setTime(boundary);
  assert.ok(!scanner.isFresh(old), 'stale the moment the next bar closes');

  calls.length = 0;
  const { rec, cached } = await scan('FFFUSDT', '4h');
  assert.equal(cached, false);
  assert.equal(calls.length, 2);
  assert.equal(rec.barOpen, old.barOpen + H4);
  assert.ok(scanner.isFresh(rec));
});

test('when the exchange has not published the new bar yet, the record stays stale and is retried', async () => {
  reset({ lagBars: 2 });                               // neither the forming bar nor the one that just closed
  const { rec } = await scan('GGGUSDT', '4h');
  assert.ok(!scanner.isFresh(rec), 'a late bar must not pass as the current one');
  exchange.lagBars = 0;
  const next = await scan('GGGUSDT', '4h');
  assert.equal(next.cached, false);
  assert.equal(next.rec.barOpen, rec.barOpen + H4);
});

test('isFresh: no record is not fresh', () => {
  assert.equal(scanner.isFresh(null), false);
});

test('a failed scan rejects, caches nothing, and the next one works', async () => {
  for (const failing of ['4h', '1d']) {                 // primary, then higher timeframe
    const symbol = `HH${failing.toUpperCase()}USDT`;
    reset({ status: (c) => (c.interval === failing ? 500 : 200) });
    await assert.rejects(scan(symbol, '4h'), /HTTP 500/);
    assert.equal(scanner.get(symbol, '4h'), null);
    reset();
    assert.equal((await scan(symbol, '4h')).cached, false);
  }
});

test('a failed refresh keeps the last good record, still marked stale', async () => {
  reset();
  const { rec } = await scan('IIIUSDT', '4h');
  await advance(H4, H4);
  exchange.status = () => 500;
  await assert.rejects(scan('IIIUSDT', '4h'), /HTTP 500/);
  assert.equal(scanner.get('IIIUSDT', '4h'), rec);
  assert.ok(!scanner.isFresh(rec));
});

test('a pair listed too recently for a full window is an error, not a thin record', async () => {
  reset({ history: 120 });
  await assert.rejects(scan('NEWUSDT', '4h'), /need 400 bars/);
  assert.equal(scanner.get('NEWUSDT', '4h'), null);
});

test('scans of many pairs share one pace: at most 3 in flight, starts 150 ms apart', async () => {
  reset({ latencyMs: 1000 });
  await advance(1000);
  const all = Promise.all(['P1USDT', 'P2USDT', 'P3USDT', 'P4USDT'].map(s => scanner.scan(s, '4h')));
  const { value } = await settle(all);
  assert.equal(value.length, 4);
  assert.equal(calls.length, 8);
  for (let i = 1; i < calls.length; i++) assert.ok(calls[i].at - calls[i - 1].at >= 150, `gap ${calls[i].at - calls[i - 1].at}`);
  const inFlight = calls.map(c => calls.filter(o => o.at <= c.at && o.doneAt > c.at).length);
  assert.equal(Math.max(...inFlight), 3);
});

test('stopping cancels what is queued: those scans reject as cancelled and cache nothing', async () => {
  reset({ latencyMs: 1000 });
  await advance(1000);
  const scans = Promise.allSettled(['Q1USDT', 'Q2USDT', 'Q3USDT'].map(s => scanner.scan(s, '4h')));
  await advance(200);                                   // two requests are out, four still queued
  assert.equal(scanQueue.clear(), 4);
  const { value } = await settle(scans);
  assert.deepEqual(value.map(r => r.status), ['fulfilled', 'rejected', 'rejected']);
  assert.ok(value.slice(1).every(r => r.reason instanceof CancelledError));
  assert.ok(scanner.get('Q1USDT', '4h'));
  assert.equal(scanner.get('Q2USDT', '4h'), null);
  assert.equal(calls.length, 2);
});

/** Report `weight` half-way through a minute, then queue one more scan. */
async function scanOverBudget(symbol, weight) {
  await advance(2 * MIN, MIN);                          // let any earlier reading expire
  mock.timers.setTime(Math.ceil(Date.now() / MIN) * MIN + 30_000);
  reset({ weight });
  await scan(`${symbol}AUSDT`, '1d');
  calls.length = 0;
  exchange.weight = 10;                                 // what the next minute will report
  const minuteTurns = Math.ceil(Date.now() / MIN) * MIN;
  const pending = scanner.scan(`${symbol}BUSDT`, '1d');
  await flush();
  return { minuteTurns, pending };
}

test('over the weight ceiling nothing is sent for the rest of the minute; under it, scanning goes on', async () => {
  const over = await scanOverBudget('W1', 1801);
  await advance(over.minuteTurns - Date.now() - 1);
  assert.equal(calls.length, 0);
  assert.ok(!(await settle(over.pending)).error);
  assert.equal(calls.length, 1);

  const under = await scanOverBudget('W2', 1800);
  assert.ok(!(await settle(under.pending)).error);
  assert.ok(calls[0].at < under.minuteTurns);
});

test('BUG: the pause should end when the minute turns, but lasts up to a minute longer', { todo: 'usedWeight() keeps last minute\'s reading for 60 s, so the queue waits a second minute' }, async () => {
  const { minuteTurns, pending } = await scanOverBudget('W3', 1900);
  await settle(pending);
  assert.ok(calls[0].at - minuteTurns < 1000, `first request ${(calls[0].at - minuteTurns) / 1000} s after the minute turned`);
});

test('GAP: two screens scanning the same pair at once should share the requests', { todo: 'the scanner caches finished scans only; scans in flight are not shared' }, async () => {
  reset({ latencyMs: 500 });
  await settle(Promise.all([scanner.scan('SHAREUSDT', '4h'), scanner.scan('SHAREUSDT', '4h')]));
  assert.equal(calls.length, 2);
});
