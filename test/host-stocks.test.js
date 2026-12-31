// ══════════════════════════════════════════════════════════════════
// TEST · who answers the stock hub, and what the page makes of Rust's answers (src/adapters/host.js)
//
// That Rust and JavaScript say the same is compared in rust/crates/stocks-live. The screens against late answers are
// checked on the finished program (rust/app/check/late.mjs), because they need a real page.
// ══════════════════════════════════════════════════════════════════

import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { fundingExposure, phasesOf, planOf } from '../src/ui/stocks/in-js.js';
import { lastPrice, stockRecon, stockWatch, ticketContract, ticketLevels, ticketPlan, tradingDays } from '../src/ui/stocks/answers.js';
import { phaseAt, sessionView } from '../src/ui/stocks/session-view.js';
import { normalizeCalendar, sessionAt } from '../src/markets/us-session.js';
import { appState, refreshMarket } from '../src/ui/app-state.js';

const { fetch: realFetch } = globalThis;
let asked, answer;
const inTheWindow = () => { globalThis.__TAURI__ = { core: { invoke: async (name, args) => { asked.push([name, args]); return answer(name, args); } } }; };
beforeEach(() => { asked = []; answer = () => ({}); globalThis.fetch = async (url) => { throw new TypeError(`fetched ${url}`); }; });
afterEach(() => { globalThis.fetch = realFetch; delete globalThis.__TAURI__; delete globalThis.__STOCKS_IN_JAVASCRIPT__; });

const QUESTIONS = [
  [tradingDays, { start: '2026-12-01', end: '2026-12-31' }, 'trading_days', { start: '2026-12-01', end: '2026-12-31' }],
  [stockRecon, { days: [], tape: { MU: { last: 1 } } }, 'stock_recon', { days: [], tape: { MU: { last: 1 } } }],
  [stockWatch, { ticker: 'MU' }, 'stock_watch', { ticker: 'MU' }],
  [ticketContract, { symbol: 'MUUSDT' }, 'ticket_contract', { symbol: 'MUUSDT' }],
  [lastPrice, { symbol: 'MUUSDT' }, 'last_price', { symbol: 'MUUSDT' }],
  [ticketLevels, { side: 'LONG', entry: 1 }, 'ticket_levels', { question: { side: 'LONG', entry: 1 } }],
  [ticketPlan, { side: 'LONG' }, 'ticket_plan', { question: { side: 'LONG' } }],
];

test('in the window each question is one command of the program, and nothing is fetched', async () => {
  inTheWindow();
  answer = (name, args) => ({ ...args, day: null, rows: null });
  for (const [ask, values] of QUESTIONS) await ask(values);
  assert.deepEqual(asked, QUESTIONS.map(([,, name, args]) => [name, args]));
});

test('in a browser, and in the window that was started for it, JavaScript answers', async () => {
  const contract = { stepSize: 0.01, minNotional: 5, maintPct: 0.025, funding: 0, nextFundingAt: null };
  const question = { side: 'LONG', entry: 100, sl: 99, tp1: 101, tp2: 102, open: 0, last: 100, contract, session: null, now: 0 };
  for (const start of [() => {}, () => { inTheWindow(); globalThis.__STOCKS_IN_JAVASCRIPT__ = true; }]) {
    start();
    assert.deepEqual(await ticketPlan(question), planOf(question));
    await assert.rejects(lastPrice({ symbol: 'MUUSDT' }), /fetched https:\/\/fapi\.binance\.com/);
    assert.deepEqual(asked, []);
  }
});

test('a missing number from Rust is NaN again, never a price of 0', async () => {
  inTheWindow();
  answer = () => ({ ticker: 'MU', day: { o: [1, null], h: [2, null], l: [1, null], c: [null, 3], v: [5, 0], atr: 1 } });
  const { day } = await stockWatch({ ticker: 'MU' });
  assert.deepEqual([day.o, day.h, day.l, day.c, day.v], [[1, NaN], [2, NaN], [1, NaN], [NaN, 3], [5, 0]]);
  answer = () => ({ rows: [{ ticker: 'MU', size: { qty: null, notional: 0 } }, { ticker: 'SPCX', size: null }] });
  const { rows } = await stockRecon({ days: null, tape: null });
  assert.deepEqual([rows[0].size.qty, rows[0].size.notional, rows[1].size], [NaN, 0, null]);
});

test('an answer about something else is refused', async () => {
  inTheWindow();
  answer = () => ({ ticker: 'NVDA', symbol: 'NVDAUSDT', day: null, price: 5 });
  await assert.rejects(stockWatch({ ticker: 'MU' }), /something other than MU$/);
  await assert.rejects(lastPrice({ symbol: 'MUUSDT' }), /something other than MUUSDT$/);
  await assert.rejects(ticketContract({ symbol: 'MUUSDT' }), /something other than MUUSDT$/);
  answer = () => null;
  await assert.rejects(stockWatch({ ticker: 'MU' }), /something other than MU$/);
});

test('the page learns whether the connection was lost', async () => {
  inTheWindow();
  answer = () => { throw { message: 'no connection to Binance', lost: true }; };
  await assert.rejects(ticketContract({ symbol: 'MUUSDT' }), (e) => e instanceof Error && e.message === 'no connection to Binance' && e.lost === true);
  answer = () => { throw { message: 'Binance refused the request (HTTP 403)', lost: false }; };
  await assert.rejects(ticketContract({ symbol: 'MUUSDT' }), (e) => e.message.includes('403') && e.lost === undefined);
});

const row = (date, close = '16:00') => ({ date, open: '09:30', close, session_open: '0400', session_close: close === '16:00' ? '2000' : '1700' });
test('looking a phase up is the same as asking for the session, at every change and a moment around it', () => {
  // The clock goes back on 1 November, Thanksgiving, an early close; then a March week in which it goes forward.
  const weeks = [['2026-10-30', '2026-11-02', '2026-11-25'].map(d => row(d)).concat(row('2026-11-27', '13:00')), ['2027-03-12', '2027-03-15'].map(d => row(d))];
  let compared = 0;
  for (const rows of weeks) {
    const days = normalizeCalendar(rows), phases = phasesOf(days);
    for (const at of [days[0].preOpen - 9e8, ...days.flatMap(d => [d.preOpen, d.open, d.close, d.postClose]).flatMap(t => [t - 1, t, t + 1, t + 1_800_000]), days.at(-1).postClose + 9e8]) {
      const { from, ...phase } = phaseAt(phases, at);
      assert.deepEqual(phase, sessionAt(at, days), new Date(at).toISOString());
      assert.ok(from === null || from <= at);
      compared++;
    }
  }
  assert.equal(compared, 100);
  assert.equal(phaseAt([], 0), null);
  assert.equal(phaseAt(null, 0), null);
  assert.equal(sessionView({ status: 'ready', phases: [], days: [] }).ready, false);
});

test('a slow calendar never replaces a newer one', async () => {
  inTheWindow();
  const waiting = [];
  answer = () => new Promise((ok, no) => waiting.push({ ok, no }));
  const old = refreshMarket(), fresh = refreshMarket(), older = { days: [1], phases: ['old'] }, newer = { days: [2], phases: ['new'] };
  waiting[1].ok(newer); await fresh;
  waiting[0].ok(older); await old;
  assert.deepEqual([appState.get().market.phases, appState.get().market.status], [['new'], 'ready']);
  const late = refreshMarket(), last = refreshMarket();
  waiting[3].ok(newer); await last;
  waiting[2].no({ message: 'too late' }); await late;
  assert.equal(appState.get().market.error, null);
});

test('funding is not counted without a rate', () => {
  assert.deepEqual(fundingExposure({ side: 'LONG', qty: 1, entry: 100, rate: null, nextAt: 5, closeAt: 9 }), { crosses: false, usd: 0 });
});
