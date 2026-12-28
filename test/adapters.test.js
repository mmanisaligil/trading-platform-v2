// ══════════════════════════════════════════════════════════════════
// TEST · market-data adapters and the app-wide state they feed
//
// What the panel does when the exchange says "slow down", "no", or nothing at
// all; that a bar still forming never leaves the adapter; and that app state
// keeps the last good data, marked stale, when a refresh fails.
// fetch, WebSocket, the clock and all timers are stubbed.
// ══════════════════════════════════════════════════════════════════

import test, { mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 9, 9, 15, 0);                 // a Friday, 11:00 in New York
mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: NOW });

const B = await import('../src/adapters/binance.js');
const A = await import('../src/adapters/alpaca.js');
const S = await import('../src/ui/app-state.js');

let calls, respond;
const reply = (body, { status = 200, headers = {} } = {}) => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: (h) => headers[h.toLowerCase()] ?? null },
  json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
});
globalThis.fetch = async (url, opts) => {
  const u = new URL(url, 'http://panel.local');
  const call = { host: u.host, path: u.pathname, q: Object.fromEntries(u.searchParams), at: Date.now(), opts };
  calls.push(call);
  return respond(call);
};
beforeEach(() => {
  mock.timers.setTime(Math.max(Date.now(), NOW) + 2 * HOUR);   // past every cache and weight window
  calls = []; respond = () => reply({});
});

const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r)); };
async function advance(ms, step = 250) { await flush(); for (let left = ms; left > 0; left -= step) { mock.timers.tick(Math.min(step, left)); await flush(); } }
/** Seconds between consecutive requests. */
const waits = () => calls.slice(1).map((c, i) => (c.at - calls[i].at) / 1000);

// ── Binance: rate limits and errors ───────────────────────────────
test('binance: 429 waits as long as Retry-After says, then the answer comes through', async () => {
  respond = () => (calls.length < 3 ? reply({}, { status: 429, headers: { 'retry-after': '7' } }) : reply({ ok: 1 }));
  const p = B.getJSON('/fapi/v1/time', { a: 1 });
  await advance(6750); assert.equal(calls.length, 1, 'asked again before Retry-After was over');
  await advance(10_000);
  assert.deepEqual(await p, { ok: 1 });
  assert.deepEqual(waits(), [7, 7]);
  assert.ok(calls.every(c => c.host === 'fapi.binance.com' && c.path === '/fapi/v1/time' && c.q.a === '1'));
});

test('binance: without Retry-After the back-off doubles, and it gives up after three retries', async () => {
  for (const status of [429, 418]) {
    calls = [];
    respond = () => reply({}, { status });
    const p = assert.rejects(B.getJSON('/fapi/v1/time'), new RegExp(`HTTP ${status}`));
    await advance(30_000);
    await p;
    assert.deepEqual(waits(), [1, 2, 4]);
  }
});

test('binance: any other error, or no network, fails at once without a retry', async () => {
  for (const status of [400, 403, 451, 500, 503]) {
    calls = [];
    respond = () => reply({}, { status });
    await assert.rejects(B.getJSON('/fapi/v1/time'), new RegExp(`/fapi/v1/time HTTP ${status}`));
    assert.equal(calls.length, 1);
  }
  calls = [];
  respond = () => { throw new TypeError('fetch failed'); };
  await assert.rejects(B.getJSON('/fapi/v1/time'), /fetch failed/);
  assert.equal(calls.length, 1);
});

test('binance: used weight is read from every answer, errors included, and ages out', async () => {
  assert.equal(B.usedWeight(), 0);
  respond = () => reply({}, { headers: { 'x-mbx-used-weight-1m': '1234' } });
  await B.getJSON('/fapi/v1/time');
  assert.equal(B.usedWeight(), 1234);
  respond = () => reply({}, { status: 500, headers: { 'x-mbx-used-weight-1m': '2000' } });
  await assert.rejects(B.getJSON('/fapi/v1/time'));
  assert.equal(B.usedWeight(), 2000);
  respond = () => reply({});                             // header hidden by CORS: keep the last reading
  await B.getJSON('/fapi/v1/time');
  assert.equal(B.usedWeight(), 2000);
  await advance(60_000, 10_000);
  assert.equal(B.usedWeight(), 0);
});

// ── Binance: closed bars only ─────────────────────────────────────
const H4 = 4 * HOUR;
const k = (openAt, step = H4) => [openAt, '1', '2', '0.5', '1.5', '10', openAt + step - 1, '15', 1, '5', '7', '0'];

test('klines: the bar still forming is dropped, right up to its last millisecond', async () => {
  const t = Date.UTC(2026, 8, 13, 0, 0);
  const rows = [0, 1, 2, 3].map(i => k(t + i * H4));
  respond = () => reply(rows);
  const closeOfLast = t + 4 * H4;
  const opens = async (now, count = 3) => (await B.fetchClosedKlines('BTCUSDT', '4h', count, now)).map(r => (r[0] - t) / H4);
  assert.deepEqual(await opens(closeOfLast - 1), [0, 1, 2]);
  assert.deepEqual(await opens(closeOfLast), [1, 2, 3]);    // closed: now the newest of the three asked for
  assert.deepEqual(await opens(closeOfLast - 1, 10), [0, 1, 2]);
  assert.deepEqual(calls[0].q, { symbol: 'BTCUSDT', interval: '4h', limit: '4' });
});

test('klines: the request stays inside the exchange limit, and a bad interval is never sent', async () => {
  respond = () => reply([]);
  assert.deepEqual(await B.fetchClosedKlines('BTCUSDT', '4h', 5000), []);
  assert.equal(calls[0].q.limit, '1500');
  await assert.rejects(B.fetchClosedKlines('BTCUSDT', '7m', 10), /7m/);
  assert.equal(calls.length, 1);
});

// ── Binance: universe and instruments ─────────────────────────────
test('universe: tradable USDT perpetuals only, ranked by volume, unknown funding stays unknown', async () => {
  const sym = (symbol, over = {}) => ({ symbol, contractType: 'PERPETUAL', quoteAsset: 'USDT', status: 'TRADING', ...over });
  const tick = (symbol, quoteVolume) => ({ symbol, quoteVolume, lastPrice: '110', openPrice: '100', priceChangePercent: '10' });
  respond = ({ path }) => reply({
    '/fapi/v1/exchangeInfo': { symbols: [sym('LOWUSDT'), sym('TOPUSDT'), sym('Q_260925', { contractType: 'CURRENT_QUARTER' }), sym('OLDUSDT', { status: 'SETTLING' }), sym('ETHUSDC', { quoteAsset: 'USDC' }), sym('NVDAUSDT', { contractType: 'TRADIFI_PERPETUAL' })] },
    '/fapi/v1/ticker/24hr': ['LOWUSDT', 'Q_260925', 'OLDUSDT', 'ETHUSDC', 'NVDAUSDT', 'GONEUSDT'].map(s => tick(s, '9')).concat(tick('TOPUSDT', '1000')),
    '/fapi/v1/premiumIndex': [{ symbol: 'TOPUSDT', lastFundingRate: '-0.0001', nextFundingTime: 77 }],
  }[path]);
  assert.deepEqual(await B.fetchUniverse(), [
    { rank: 1, symbol: 'TOPUSDT', price: 110, open: 100, chgPct: 10, quoteVol: 1000, funding: -0.0001, nextFundingAt: 77 },
    { rank: 2, symbol: 'LOWUSDT', price: 110, open: 100, chgPct: 10, quoteVol: 9, funding: null, nextFundingAt: null },
  ]);
});

test('equity perps: contract facts joined with live prices; contracts re-read hourly, prices every time', async () => {
  const eq = (symbol, over = {}) => ({ symbol, baseAsset: symbol.replace('USDT', ''), quoteAsset: 'USDT', status: 'TRADING', contractType: 'TRADIFI_PERPETUAL', underlyingType: 'EQUITY', maintMarginPercent: '5', filters: [{ filterType: 'LOT_SIZE', stepSize: '0.1', minQty: '0.1' }, { filterType: 'PRICE_FILTER', tickSize: '0.05' }, { filterType: 'MIN_NOTIONAL', notional: '6' }], ...over });
  let last = '200', infoDown = true;
  respond = ({ path }) => {
    if (path === '/fapi/v1/exchangeInfo' && infoDown) return reply({}, { status: 500 });
    return reply({
      '/fapi/v1/exchangeInfo': { symbols: [eq('NVDAUSDT'), eq('NEWUSDT'), eq('HALTUSDT', { status: 'PENDING_TRADING' }), eq('BTCUSDT', { contractType: 'PERPETUAL', underlyingType: 'COIN' })] },
      '/fapi/v1/ticker/24hr': [{ symbol: 'NVDAUSDT', lastPrice: last, priceChangePercent: '-1.5', quoteVolume: '10' }],
      '/fapi/v1/premiumIndex': [{ symbol: 'NVDAUSDT', markPrice: '201', indexPrice: '202', lastFundingRate: '0.0003', nextFundingTime: 88 }],
      '/fapi/v1/ticker/bookTicker': [{ symbol: 'NVDAUSDT', bidPrice: '199', askPrice: '201' }],
    }[path]);
  };
  await assert.rejects(B.fetchEquityPerps(), /exchangeInfo HTTP 500/);
  await flush();
  infoDown = false;                                      // the failure must not be cached for an hour
  const m = await B.fetchEquityPerps();
  assert.deepEqual([...m.keys()], ['NVDAUSDT', 'NEWUSDT']);
  const { ticker, stepSize, tickSize, minNotional, maintPct, price, mark, index, chgPct, funding, nextFundingAt, bid, ask } = m.get('NVDAUSDT');
  assert.deepEqual([ticker, stepSize, tickSize, minNotional, maintPct], ['NVDA', 0.1, 0.05, 6, 0.05]);
  assert.deepEqual([price, mark, index, chgPct, funding, nextFundingAt, bid, ask], [200, 201, 202, -1.5, 0.0003, 88, 199, 201]);
  assert.equal(m.get('NEWUSDT').price, null);            // listed, never traded: no price, not zero

  const infoCalls = () => calls.filter(c => c.path === '/fapi/v1/exchangeInfo').length;
  const before = infoCalls();
  last = '205';
  assert.equal((await B.fetchEquityPerps()).get('NVDAUSDT').price, 205);
  assert.equal(infoCalls(), before);
  await advance(HOUR, HOUR);
  await B.fetchEquityPerps();
  assert.equal(infoCalls(), before + 1);
});

test('REST fallbacks return the same shapes as the streams they stand in for', async () => {
  respond = ({ path }) => reply({
    '/fapi/v1/depth': { bids: [['1', '2']], asks: [['3', '4']], T: 5 },
    '/fapi/v1/aggTrades': [{ a: 1, p: '10', q: '2', m: true, T: 9 }],
    '/fapi/v1/ticker/24hr': [{ symbol: 'X', lastPrice: '3', openPrice: '2', quoteVolume: '8' }],
  }[path]);
  assert.deepEqual(await B.fetchDepth('X'), { bids: [['1', '2']], asks: [['3', '4']], time: 5 });
  assert.deepEqual(await B.fetchAggTrades('X'), [{ id: 1, price: 10, qty: 2, buyerIsMaker: true, time: 9 }]);
  assert.deepEqual(await B.fetchTickers24h(), [{ symbol: 'X', price: 3, open: 2, quoteVol: 8 }]);

  respond = () => reply([]);
  assert.equal(await B.fetchFormingKline('X', '4h'), null);
  respond = ({ path }) => reply({
    '/fapi/v1/ticker/24hr': { lastPrice: '3', openPrice: '2', highPrice: '4', lowPrice: '1', quoteVolume: '8' },
    '/fapi/v1/premiumIndex': { markPrice: '3.1', indexPrice: '3.2', lastFundingRate: '0.01', nextFundingTime: 6 },
    '/fapi/v1/ticker/bookTicker': { bidPrice: '2.9', askPrice: '3.3' },
  }[path]);
  assert.deepEqual(await B.fetchSymbolSnapshot('X'), { last: 3, open: 2, high: 4, low: 1, quoteVol: 8, mark: 3.1, index: 3.2, funding: 0.01, nextFundingAt: 6, bid: 2.9, ask: 3.3 });
});

// ── Binance: streams ──────────────────────────────────────────────
class FakeWS {
  static all = [];
  constructor(url) { this.url = url; this.readyState = 0; FakeWS.all.push(this); }
  open() { this.readyState = 1; this.onopen?.(); }
  emit(data) { this.onmessage?.({ data: typeof data === 'string' ? data : JSON.stringify(data) }); }
  close() { this.readyState = 3; this.onclose?.({}); }
}
globalThis.WebSocket = FakeWS;
const sockets = () => ({ market: FakeWS.all.find(w => w.url.includes('/market/')), book: FakeWS.all.find(w => w.url.includes('/public/')) });

test('a dropped stream reconnects with a growing delay, resets once data flows, and close() ends it', async () => {
  FakeWS.all = [];
  const got = [];
  const close = B.openStream('wss://x', { onMessage: (m) => got.push(m) });
  const drops = async (n) => { FakeWS.all.at(-1).close(); const before = FakeWS.all.length; for (let ms = 0; ms <= n; ms += 250) { if (FakeWS.all.length > before) return ms; await advance(250); } return null; };
  assert.equal(await drops(5000), 1000);
  assert.equal(await drops(5000), 2000);
  assert.equal(await drops(5000), 4000);
  FakeWS.all.at(-1).open(); FakeWS.all.at(-1).emit('not json'); FakeWS.all.at(-1).emit({ a: 1 });
  assert.deepEqual(got, [{ a: 1 }]);
  assert.equal(await drops(5000), 1000);
  const n = FakeWS.all.length;
  close();
  await advance(60_000, 1000);
  assert.equal(FakeWS.all.length, n);
});

test('a pair\'s feed is live only while BOTH sockets deliver, and each message reaches its handler', () => {
  FakeWS.all = [];
  const seen = {}, statuses = [];
  const on = (name) => (v) => { seen[name] = v; };
  const close = B.openSymbolStream('BTCUSDT', '4h', { onTicker: on('ticker'), onBook: on('book'), onMark: on('mark'), onKline: on('kline'), onStatus: (s) => statuses.push(s) });
  const { market, book } = sockets();
  market.open(); book.open();
  market.emit({ data: { e: '24hrMiniTicker', c: '3', o: '2', h: '4', l: '1', q: '8' } });
  assert.notEqual(statuses.at(-1), 'live', 'one of two feeds is not live');
  book.emit({ data: { e: 'bookTicker', b: '2.9', a: '3.1' } });
  assert.equal(statuses.at(-1), 'live');
  market.emit({ data: { e: 'markPriceUpdate', p: '3.1', i: '3.2', r: '0.01', T: 6 } });
  market.emit({ data: { e: 'kline', k: { t: 1, T: 2, o: '1', h: '2', l: '0', c: '1.5', v: '10', q: '15', n: 3, V: '5', Q: '7', x: false } } });
  assert.deepEqual(seen.ticker, { last: 3, open: 2, high: 4, low: 1, quoteVol: 8 });
  assert.deepEqual(seen.book, { bid: 2.9, ask: 3.1 });
  assert.deepEqual(seen.mark, { mark: 3.1, index: 3.2, funding: 0.01, nextFundingAt: 6 });
  assert.equal(seen.kline.closed, false);
  assert.deepEqual(seen.kline.bar.slice(0, 7), [1, '1', '2', '0', '1.5', '10', 2]);   // REST kline order
  book.close();
  assert.notEqual(statuses.at(-1), 'live', 'losing the book must end LIVE');
  close();
});

test('order flow and all-market tickers are parsed to numbers', () => {
  FakeWS.all = [];
  const seen = {};
  const close = B.openOrderFlowStream('BTCUSDT', { onTrade: (v) => { seen.trade = v; }, onDepth: (v) => { seen.depth = v; }, onLiquidation: (v) => { seen.liq = v; } });
  const { market, book } = sockets();
  market.emit({ data: { e: 'aggTrade', a: 1, p: '10', q: '2', m: false, T: 9 } });
  market.emit({ data: { e: 'forceOrder', o: { S: 'SELL', p: '10', ap: '9.5', q: '4', z: '3', T: 9 } } });
  book.emit({ data: { e: 'depthUpdate', b: [['1', '2']], a: [['3', '4']], E: 5 } });
  assert.deepEqual(seen, {
    trade: { id: 1, price: 10, qty: 2, buyerIsMaker: false, time: 9 },
    liq: { side: 'SELL', price: 9.5, qty: 3, time: 9 },     // what was filled, at the average price
    depth: { bids: [['1', '2']], asks: [['3', '4']], time: 5 },
  });
  close();

  FakeWS.all = [];
  const batches = [];
  const closeAll = B.openMiniTickerStream({ onTickers: (v) => batches.push(v) });
  FakeWS.all[0].emit({ result: null });                  // a control message is not a price update
  FakeWS.all[0].emit([{ s: 'X', c: '3', o: '2', q: '8' }]);
  assert.deepEqual(batches, [[{ symbol: 'X', price: 3, open: 2, quoteVol: 8 }]]);
  closeAll();
});

// ── Alpaca ────────────────────────────────────────────────────────
test('alpaca: goes through the local proxy only, and never from the HTTP cache', async () => {
  respond = () => reply([]);
  await A.fetchCalendar('2026-10-01', '2026-10-31');
  const [c] = calls;
  assert.deepEqual([c.host, c.path, c.q], ['panel.local', '/alpaca/api/v2/calendar', { start: '2026-10-01', end: '2026-10-31' }]);
  assert.equal(c.opts.cache, 'no-store');
});

test('alpaca: no proxy, a refusal with a reason, and an error page are all errors', async () => {
  respond = () => reply({}, { status: 404 });
  await assert.rejects(A.fetchCalendar('a', 'b'), /proxy not available/);
  respond = () => reply({ message: 'subscription does not permit querying recent SIP data' }, { status: 403 });
  await assert.rejects(A.fetchSnapshots(['NVDA']), /HTTP 403.*recent SIP data/);
  respond = () => reply('<html>', { status: 502 });
  await assert.rejects(A.fetchSnapshots(['NVDA']), /HTTP 502/);
  assert.equal(calls.length, 3);                         // none of them retried
});

test('alpaca snapshots: batches of 100, unknown tickers left out, missing parts null', async () => {
  const tickers = Array.from({ length: 205 }, (_, i) => `T${i}`);
  const full = { latestTrade: { p: 10, t: '2026-10-09T15:00:00Z' }, latestQuote: { bp: 9.9, ap: 10.1 }, prevDailyBar: { c: 9 }, dailyBar: { t: '2026-10-09T04:00:00Z', o: 9.5, h: 11, l: 9.4, c: 10, v: 1000 } };
  respond = ({ q }) => reply(Object.fromEntries(q.symbols.split(',').map(t => [t, t === 'T0' ? full : t === 'T1' ? null : {}])));
  const m = await A.fetchSnapshots(tickers);
  assert.deepEqual(calls.map(c => c.q.symbols.split(',').length), [100, 100, 5]);
  assert.ok(calls.every(c => c.q.feed === 'iex'));       // the free tier refuses live SIP
  assert.equal(m.size, 204);
  assert.equal(m.has('T1'), false);
  assert.deepEqual(m.get('T0'), { last: 10, lastAt: Date.UTC(2026, 9, 9, 15), bid: 9.9, ask: 10.1, prevClose: 9, dayAt: Date.UTC(2026, 9, 9, 4), dayOpen: 9.5, dayHigh: 11, dayLow: 9.4, dayClose: 10, dayVol: 1000 });
  assert.ok(Object.values(m.get('T204')).every(v => v === null));

  calls = [];
  assert.equal((await A.fetchSnapshots([])).size, 0);
  assert.equal(calls.length, 0);
});

test('BUG: a 200 page that is not JSON must be an error, not an empty answer', { todo: 'alpaca getJSON() turns an unreadable body into {}; a static host that serves index.html for unknown paths then shows no data and no reason' }, async () => {
  respond = () => reply('<!doctype html>');
  await assert.rejects(A.fetchSnapshots(['NVDA']));
});

// ── App state ─────────────────────────────────────────────────────
const LEDGER = { book: { sleeves: [{ code: 'S2' }] } };
const CAL = [{ date: '2026-10-09', open: '09:30', close: '16:00', session_open: '0400', session_close: '2000' }];

test('exchange link: online with round-trip and clock skew, offline with the reason', async () => {
  respond = () => reply({ serverTime: Date.now() + 1500 });
  await S.refreshExchange();
  const on = S.appState.get().exchange;
  assert.deepEqual([on.status, on.skewMs, on.checkedAt, on.error], ['online', 1500, Date.now(), null]);
  assert.ok(Number.isFinite(on.rttMs));
  respond = () => reply({}, { status: 503 });
  await S.refreshExchange();
  assert.equal(S.appState.get().exchange.status, 'offline');
  assert.match(S.appState.get().exchange.error, /503/);
});

test('ledger: an error before the first load, ready after it, stale (with the data kept) when a refresh fails', async () => {
  const ledger = () => S.appState.get().ledger;
  for (const [res, why] of [[reply({}, { status: 404 }), /npm run paper/], [reply({}, { status: 500 }), /500/], [reply({ trades: [] }), /npm run paper/], [reply('<html>'), /JSON/]]) {
    respond = () => res;
    await S.refreshLedger();
    assert.deepEqual([ledger().status, ledger().data], ['error', null]);
    assert.match(ledger().error, why);
  }
  respond = () => reply(LEDGER);
  await S.refreshLedger();
  assert.deepEqual([ledger().status, ledger().data, ledger().error], ['ready', LEDGER, null]);
  assert.equal(calls.at(-1).opts?.method ?? 'GET', 'GET');   // the panel only ever reads it
  respond = () => { throw new TypeError('fetch failed'); };
  await S.refreshLedger();
  assert.deepEqual([ledger().status, ledger().data], ['stale', LEDGER]);
  assert.match(ledger().error, /fetch failed/);
});

test('US calendar: covers last week to next month, normalized to UTC; a failed refresh keeps the days', async () => {
  const market = () => S.appState.get().market;
  respond = () => reply({}, { status: 404 });
  await S.refreshMarket();
  assert.deepEqual([market().status, market().days], ['error', null]);
  respond = () => reply(CAL);
  await S.refreshMarket();
  const day = (offset) => new Date(Date.now() + offset * 24 * HOUR).toISOString().slice(0, 10);
  assert.deepEqual(calls.at(-1).q, { start: day(-10), end: day(45) });
  assert.equal(market().status, 'ready');
  assert.equal(market().days[0].open, Date.UTC(2026, 9, 9, 13, 30));
  respond = () => reply({}, { status: 500 });
  await S.refreshMarket();
  assert.deepEqual([market().status, market().days.length], ['stale', 1]);
});

test('one refresh touches only its own slice, and subscribers hear about it until they leave', async () => {
  const { ledger, market } = S.appState.get();
  const heard = [];
  const leave = S.appState.subscribe((s) => heard.push(s.exchange.status));
  respond = () => reply({ serverTime: Date.now() });
  await S.refreshExchange();
  assert.deepEqual(heard, ['online']);
  assert.equal(S.appState.get().ledger, ledger);
  assert.equal(S.appState.get().market, market);
  leave();
  await S.refreshExchange();
  assert.equal(heard.length, 1);
});

test('polling: everything at once, then 30 s / 1 min / 6 h, and stop() ends it', async () => {
  respond = ({ path }) => reply(path.endsWith('ledger.json') ? LEDGER : path.endsWith('calendar') ? CAL : { serverTime: Date.now() });
  const count = () => ['/fapi/v1/time', '/paper/ledger.json', '/alpaca/api/v2/calendar'].map(p => calls.filter(c => c.path === p).length);
  const stop = S.startPolling();
  await flush();
  assert.deepEqual(count(), [1, 1, 1]);
  await advance(60_000, 10_000);
  assert.deepEqual(count(), [3, 2, 1]);
  await advance(6 * HOUR - 60_000, 30_000);
  assert.deepEqual(count(), [721, 361, 2]);
  stop();
  calls = [];
  await advance(7 * HOUR, 10 * 60_000);                  // longer than the slowest poll
  assert.equal(calls.length, 0);
});
