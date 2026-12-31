// ══════════════════════════════════════════════════════════════════
// TEST · forward paper book
//
// The paper book's value is that its history cannot be rewritten and its
// tail is labelled honestly. These pin: open/pending trades are never counted
// as closed, a logged outcome is never overwritten, the decision rule matches
// the protocol, and funding is charged over the right settlements.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSignals } from '../tools/paper/engine.js';
import { mergeLedger, bookState, classifyWindow, STATUS, PAPER_RULE } from '../tools/paper/ledger.js';
import { fundingForTrade } from '../tools/lib/funding.js';

const H = 3_600_000;
// [openTime, open, high, low, close, vol, closeTime, quoteVol, …]
const bar = (o, h, l, c, i = 0) => [i * H, `${o}`, `${h}`, `${l}`, `${c}`, '1', i * H + H - 1, '1', 1, '1', '1', '0'];
const GEO = { dir: 'LONG', entry: 100, sl: 90, tp1: null, tp2: 130, tp2R: 3, viable: true };
const FREE = { takerFeePct: 0, makerFeePct: 0, slippagePct: 0 };
const sig = (index, geo = GEO) => ({ index, openTime: index * H, score: 50, dir: geo.dir, geo });
const opts = (o = {}) => ({ code: 'S2', symbol: 'TEST', entryMode: 'market', exitMode: 'fixed', costs: FREE, ...o });

// ── resolveSignals: the forward tail ─────────────────────────────
test('signal on the newest closed bar is PENDING, not a trade', () => {
  const k = [bar(100, 101, 99, 100, 0), bar(100, 101, 99, 100, 1)];
  const [e] = resolveSignals(k, [sig(1)], opts());
  assert.equal(e.status, STATUS.PENDING);
  assert.equal(e.trade, null);
});

test('a filled trade still running at the last bar is OPEN (marked), not CLOSED', () => {
  const k = [bar(100, 101, 99, 100, 0), bar(100, 105, 95, 102, 1), bar(102, 108, 98, 104, 2)];
  const [e] = resolveSignals(k, [sig(0)], opts());
  assert.equal(e.status, STATUS.OPEN);
  assert.equal(e.trade.reason, 'MARK');
  assert.equal(e.trade.R, 0.4);                        // (104 − 100) / 10 at the last close
});

test('a trade that hits its target is CLOSED and blocks later signals on the symbol', () => {
  const k = [bar(100, 101, 99, 100, 0), bar(100, 105, 95, 100, 1), bar(100, 131, 99, 130, 2), bar(130, 131, 129, 130, 3)];
  const [a, b, c] = resolveSignals(k, [sig(0), sig(1), sig(2)], opts());
  assert.equal(a.status, STATUS.CLOSED);
  assert.equal(a.trade.R, 3);
  assert.equal(b.status, STATUS.SKIPPED);             // signal inside the open trade
  assert.equal(c.status, STATUS.SKIPPED);             // exit bar is still occupied (freeFrom = exitIdx)
});

test('a limit order still inside its wait window is PENDING; a full window unfilled is EXPIRED', () => {
  const geo = { ...GEO, zone: { anchor: 95 } };
  const quiet = (i) => bar(100, 101, 97, 100, i);     // never trades down to 95, never to the stop
  const short = [0, 1, 2].map(quiet);
  assert.equal(resolveSignals(short, [sig(0, geo)], opts({ entryMode: 'limit' }))[0].status, STATUS.PENDING);
  const full = [0, 1, 2, 3, 4, 5, 6, 7].map(quiet);
  const [e] = resolveSignals(full, [sig(0, geo)], opts({ entryMode: 'limit' }));
  assert.equal(e.status, STATUS.EXPIRED);
  assert.equal(e.note, 'no-fill');
});

test('a geometry below the reward floor is REJECTED and does not block', () => {
  const k = [bar(100, 101, 99, 100, 0), bar(100, 101, 99, 100, 1), bar(100, 101, 99, 100, 2)];
  const [a, b] = resolveSignals(k, [sig(0, { ...GEO, viable: false }), sig(1)], opts());
  assert.equal(a.status, STATUS.REJECTED);
  assert.notEqual(b.status, STATUS.SKIPPED);
});

test('funding is charged into netR; fee-only R is kept alongside', () => {
  const k = [bar(100, 101, 99, 100, 0), bar(100, 105, 95, 100, 1), bar(100, 131, 99, 130, 2)];
  const rows = [{ fundingTime: 1 * H + 1, fundingRate: 0.001 }];   // inside the hold
  const [e] = resolveSignals(k, [sig(0)], opts({ fundingRows: rows }));
  assert.equal(e.trade.R, 3);
  assert.equal(e.trade.fundingR, -0.01);             // LONG pays 0.1% × entry/risk (10)
  assert.equal(e.trade.netR, 2.99);
});

// ── funding charge boundaries ────────────────────────────────────
test('funding counts settlements strictly after entry and up to/at exit; SHORT receives', () => {
  const rows = [100, 200, 300, 400].map(t => ({ fundingTime: t, fundingRate: 0.001 }));
  const t = { dir: 'LONG', entry: 100, sl: 90, entryTime: 100, exitTime: 300 };
  const f = fundingForTrade(t, rows);
  assert.equal(f.settlements, 2);                    // 200 and 300, not 100
  assert.equal(f.fundingR, -0.02);
  assert.equal(fundingForTrade({ ...t, dir: 'SHORT', sl: 110 }, rows).fundingR, 0.02);
  assert.equal(fundingForTrade(t, null), null);
});

// ── merge: history is append-only ────────────────────────────────
const entry = (id, status, extra = {}) => ({
  id, sleeve: 'S2', symbol: 'TEST', dir: 'LONG', signalTime: 0,
  plan: { sl: 90, tp2: 130 }, status, note: null, trade: null, ...extra,
});

test('new signals are logged with firstSeenAt; open trades update freely', () => {
  const t0 = '2026-09-13T00:00:00Z', t1 = '2026-09-13T04:00:00Z';
  const first = mergeLedger({}, [entry('a', STATUS.OPEN, { trade: { R: 0.2 } })], t0);
  assert.equal(first.entries.a.firstSeenAt, t0);
  assert.deepEqual(first.events[0], { at: t0, id: 'a', from: null, to: STATUS.OPEN });
  const next = mergeLedger(first.entries, [entry('a', STATUS.CLOSED, { trade: { R: 3, exitTime: 5 } })], t1);
  assert.equal(next.entries.a.status, STATUS.CLOSED);
  assert.equal(next.entries.a.firstSeenAt, t0);
  assert.equal(next.drift.length, 0);
  assert.equal(next.events[0].from, STATUS.OPEN);
});

test('a changed FINAL outcome is drift — the logged record is kept', () => {
  const prev = { a: { ...entry('a', STATUS.CLOSED, { trade: { R: 3, exitTime: 5 } }), firstSeenAt: 'x' } };
  const m = mergeLedger(prev, [entry('a', STATUS.CLOSED, { trade: { R: -1, exitTime: 2 } })], 'now');
  assert.equal(m.entries.a.trade.R, 3);
  assert.equal(m.drift[0].kind, 'final-changed');
});

test('a changed plan or a vanished signal is drift', () => {
  const prev = { a: { ...entry('a', STATUS.OPEN), firstSeenAt: 'x' }, b: { ...entry('b', STATUS.PENDING), firstSeenAt: 'x' } };
  const m = mergeLedger(prev, [entry('a', STATUS.OPEN, { plan: { sl: 91, tp2: 130 } })], 'now');
  assert.deepEqual(m.drift.map(d => d.kind).sort(), ['plan-changed', 'vanished']);
  assert.equal(m.entries.a.plan.sl, 90);
  assert.ok(m.entries.b);
});

test('late funding fills in on a closed trade without counting as drift', () => {
  const prev = { a: { ...entry('a', STATUS.CLOSED, { trade: { R: 3, exitTime: 5, fundingR: null, netR: null } }), firstSeenAt: 'x' } };
  const m = mergeLedger(prev, [entry('a', STATUS.CLOSED, { trade: { R: 3, exitTime: 5, fundingR: -0.1, netR: 2.9 } })], 'now');
  assert.equal(m.drift.length, 0);
  assert.equal(m.entries.a.trade.netR, 2.9);
});

// ── decision rule ────────────────────────────────────────────────
test('classifyWindow matches the protocol thresholds', () => {
  const s = (n, e) => ({ n, expectancyR: e });
  assert.equal(classifyWindow(s(19, 1), 0.23), 'INSUFFICIENT');
  assert.equal(classifyWindow(s(20, -0.01), 0.23), 'KILL');
  assert.equal(classifyWindow(s(20, 0.1), 0.23), 'WATCH');       // < 0.115
  assert.equal(classifyWindow(s(20, 0.115), 0.23), 'GO');
  assert.equal(PAPER_RULE.minTrades, 20);
});

const DAY = 86_400_000;
const closedAt = (ms, R, i) => ({ id: `c${i}`, sleeve: 'S2', dir: 'LONG', status: STATUS.CLOSED, signalTime: ms, trade: { R, netR: R, bars: 3, reason: 'SL' } });

test('bookState stays COLLECTING before the horizon, whatever the reading', () => {
  const start = '2026-01-01', s0 = Date.parse('2026-01-01T00:00:00Z');
  const es = Array.from({ length: 25 }, (_, i) => closedAt(s0 + i * DAY, 1, i));
  const st = bookState(es, { start, asOf: s0 + 30 * DAY, reference: 0.23 });
  assert.equal(st.reading, 'GO');
  assert.equal(st.horizonMet, false);
  assert.equal(st.state, 'COLLECTING');
});

test('bookState RETIREs after two consecutive completed KILL windows', () => {
  const start = '2026-01-01', s0 = Date.parse('2026-01-01T00:00:00Z');
  const es = [
    ...Array.from({ length: 20 }, (_, i) => closedAt(s0 + (i + 1) * DAY, i % 2 ? -1 : 0.8, i)),          // window 1: E −0.1
    ...Array.from({ length: 20 }, (_, i) => closedAt(s0 + (181 + i) * DAY, i % 2 ? -1 : 0.8, 100 + i)),  // window 2: E −0.1
  ];
  const st = bookState(es, { start, asOf: s0 + 365 * DAY, reference: 0.23 });
  assert.deepEqual(st.windows.map(w => w.state), ['KILL', 'KILL']);
  assert.equal(st.state, 'RETIRE');
});
