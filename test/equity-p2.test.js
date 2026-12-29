// ══════════════════════════════════════════════════════════════════
// TEST · stock candidates E1–E3 and their backtest (docs/STOCKS-P2-SPEC.md)
// Every price path is written by hand, so every fill and every R can be too.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { TRIALS, FEES, SLOT_MS, minStopPct, sessionStats, tooThin } from '../src/stocks/strategies.js';
import { buildDays, dayUntil } from '../src/stocks/days.js';
import { resolve, matchedEntries, findTrades, replayAccount } from '../tools/harness/equity.js';
import { regularHours } from '../tools/lib/equity-rth.js';
import { clusterCI, deflatedSharpe, expectedMaxZ, normalCdf, normalInv } from '../tools/lib/significance.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const SLIP = 0.0003, COST = { slippage: SLIP };
const trial = (id) => TRIALS.find(t => t.id === id);

/** A flat session at 100 with 1000 volume a bar; `bars` overrides slots as [o, h, l, c, v?]. */
function session(bars = {}, over = {}) {
  const n = over.n ?? 78, day = { date: '2024-07-10', open: Date.UTC(2024, 6, 10, 13, 30), n, o: [], h: [], l: [], c: [], v: [] };
  for (let i = 0; i < n; i++) { const [o, h, l, c, v = 1000] = bars[i] ?? [100, 100.1, 99.9, 100]; day.o.push(o); day.h.push(h); day.l.push(l); day.c.push(c); day.v.push(v); }
  Object.assign(day, { prevClose: 100, atr: 3, volMean: Array.from({ length: 78 }, (_, i) => (i + 1) * 500) }, over);
  day.stats = sessionStats(day);
  return day;
}
const find = (id, day, market = null) => trial(id).find(day, day.stats, trial(id).p, SLIP, market);

test('the cost veto is four losing round trips: 64 bp at 3 bp slippage', () => near(minStopPct(SLIP), 0.0064));

test('E1: the first close outside the 15-minute range, stop on its other side', () => {
  const range = { 0: [100, 100.5, 99.5, 100], 1: [100, 100.8, 99.6, 100], 2: [100, 100.6, 99.4, 100.2] };
  const up = find('E1', session({ ...range, 3: [100.2, 101.2, 100.1, 100.7], 4: [100.7, 101.3, 100.6, 101] }));
  assert.deepEqual([up.slot, up.dir, up.close, up.stop, up.relVol, up.vetoes], [4, 'LONG', 101, 99.4, 2, []]);   // slot 3 only wicked out
  const down = find('E1', session({ ...range, 9: [100, 100, 99, 99.1] }));
  assert.deepEqual([down.slot, down.dir, down.stop], [9, 'SHORT', 100.8]);
  assert.equal(find('E1', session({ ...range, 24: [100, 101.5, 100, 101.4] })), null, 'later than 120 minutes');
  assert.ok(find('E1', session({ ...range, 23: [100, 101.5, 100, 101.4] })), 'the bar that closes at 120 minutes counts');
});

test('shared vetoes: quiet volume, a stop too tight for costs, a stop too wide', () => {
  const wide = { 0: [100, 100.8, 99.4, 100], 4: [100, 101.2, 100, 101] };
  assert.deepEqual(find('E1', session(wide, { volMean: Array.from({ length: 78 }, (_, i) => (i + 1) * 700) })).vetoes, ['volume']);
  assert.deepEqual(find('E1', session({ 4: [100, 100.3, 100, 100.3] })).vetoes, ['too-tight']);
  assert.deepEqual(find('E1', session(wide, { atr: 1.5 })).vetoes, ['too-wide']);
});

test('E2: leads SPY, dips to VWAP and closes back above it', () => {
  const bars = {};
  for (let i = 0; i < 12; i++) bars[i] = [100 + i * 0.25, 100.3 + i * 0.25, 99.9 + i * 0.25, 100.25 + i * 0.25];
  bars[0][0] = 100;
  for (let i = 12; i < 20; i++) bars[i] = [102.8, 102.9, 102.6, 102.8];
  bars[20] = [102, 102.7, 100.5, 102.5];                  // touches VWAP (~101.9), closes above it and its open
  const flat = session();
  const s = find('E2', session(bars), flat);
  assert.deepEqual([s.slot, s.dir], [20, 'LONG']);
  near(s.stop, 100.5 - 0.15);
  const strongMarket = session({ 20: [102, 102.1, 101.9, 102] });
  assert.equal(find('E2', session(bars), strongMarket), null, 'no lead over SPY, no signal');
  assert.equal(find('E2', session(bars), null), null);
  const mirror = Object.fromEntries(Object.entries(bars).map(([i, [o, h, l, c]]) => [i, [200 - o, 200 - l, 200 - h, 200 - c]]));
  const m = find('E2', session(mirror), flat);
  assert.deepEqual([m.slot, m.dir], [20, 'SHORT']);
  near(m.stop, 99.5 + 0.15);
});

test('E3: a held gap goes with the gap; half given back is vetoed; a small gap is nothing', () => {
  const gap = (lowOf) => { const b = {}; for (let i = 0; i < 78; i++) b[i] = [102, 102.4, i === 2 ? lowOf : 101.8, i === 5 ? 102.3 : 102.1]; return b; };
  const s = find('E3', session(gap(101.2)));
  assert.deepEqual([s.slot, s.dir, s.stop, s.vetoes], [5, 'LONG', 101.2, []]);
  assert.deepEqual(find('E3', session(gap(100.9))).vetoes, ['gap-given-back']);
  assert.equal(find('E3', session(gap(101.2), { atr: 4.1 })), null);
  assert.equal(find('E3b', session(gap(101.2))), null);
});

test('no signal ever reads a later bar', () => {
  let x = 7; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const walk = () => { const b = {}; let p = 100 + (rnd() - 0.5) * 6; for (let i = 0; i < 78; i++) { const c = p + (rnd() - 0.5) * 1.2, w = rnd() * 0.4; b[i] = [p, Math.max(p, c) + w, Math.min(p, c) - w, c, 500 + rnd() * 2500]; p = c; } return b; };
  let seen = 0;
  for (let k = 0; k < 300; k++) {
    const full = session(walk()), spy = session(walk());
    for (const t of TRIALS) {
      const a = t.find(full, full.stats, t.p, SLIP, spy);
      if (!a) continue;
      seen++;
      const cut = { ...full }; for (const f of 'ohlcv') cut[f] = full[f].slice(0, a.slot + 1);
      const cutSpy = { ...spy }; for (const f of 'ohlcv') cutSpy[f] = spy[f].slice(0, a.slot + 1);
      assert.deepEqual(t.find(cut, sessionStats(cut), t.p, SLIP, cutSpy), a, `${t.id} changed when the rest of the day was hidden`);
    }
  }
  assert.ok(seen > 300, `only ${seen} signals: the check is too weak`);
});

// A LONG read at slot 4: close 100, stop 99, so TP1 is 101 and TP2 102.
const LONG = { slot: 4, dir: 'LONG', close: 100, stop: 99 };
const T = FEES.taker + SLIP, M = FEES.maker;

test('stopped out: one taker leg each way, and the stop fills at the open after a gap', () => {
  const a = resolve(session({ 10: [100, 100.1, 98.9, 99] }), LONG, COST);
  assert.deepEqual([a.reason, a.entrySlot, a.exitSlot], ['SL', 5, 10]);
  near(a.ret, -0.01 - T - T * 0.99);
  near(a.R, a.ret / 0.01);
  near(resolve(session({ 10: [98, 98.5, 97.5, 98] }), LONG, COST).ret, -0.02 - T - T * 0.98);
});

test('TP1 then break-even, and TP1 then TP2', () => {
  const be = resolve(session({ 5: [100, 100.1, 99.9, 100.1], 6: [100.1, 101.2, 100.1, 101], 7: [101, 101.1, 99.8, 100] }), LONG, COST);
  assert.equal(be.reason, 'BE');
  near(be.ret, 0.5 * (0.01 - M * 1.01) + 0.5 * -T - T);
  const both = resolve(session({ 6: [100.1, 102.5, 100.1, 102] }), LONG, COST);
  assert.equal(both.reason, 'TP2');
  near(both.ret, 0.5 * (0.01 - M * 1.01) + 0.5 * (0.02 - M * 1.02) - T);
});

test('a bar that touches the stop and a target is a stop', () => {
  assert.equal(resolve(session({ 6: [100, 103, 98.5, 101] }), LONG, COST).reason, 'SL');
});

test('SHORT mirrors LONG, except for fees on the exit price', () => {
  const s = resolve(session({ 10: [100, 101.1, 100, 101] }), { slot: 4, dir: 'SHORT', close: 100, stop: 101 }, COST);
  assert.equal(s.reason, 'SL');
  near(s.ret, -0.01 - T - T * 1.01);
});

test('always flat at the open of the last bar, and nothing is entered into it', () => {
  const x = resolve(session({ 77: [100.4, 105, 90, 95] }), LONG, COST);
  assert.deepEqual([x.reason, x.exitSlot], ['CLOSE', 77]);
  near(x.ret, 0.004 - T - T * 1.004 - FEES.funding);      // in at 13:55 UTC, out after 16:00: one funding charge
  assert.equal(resolve(session(), { ...LONG, slot: 76 }, COST), null);
  assert.equal(resolve(session({}, { n: 42 }), LONG, COST).exitSlot, 41);
});

test('all costs scale together', () => {
  const day = session({ 10: [100, 100.1, 98.9, 99] });
  const base = resolve(day, LONG, COST).ret, half = resolve(day, LONG, { ...COST, mult: 1.5 }).ret;
  near(half + 0.01, (base + 0.01) * 1.5);
});

test('days: ATR and volume use only the 14 sessions before, and a reused ticker starts after its gap', () => {
  const calendar = [], rows = [];
  for (let d = 0; d < 40; d++) {
    const open = Date.UTC(2024, 0, 1 + d, 14, 30);
    calendar.push({ date: new Date(open).toISOString().slice(0, 10), open, close: open + 78 * SLOT_MS });
    for (let i = 0; i < 78; i++) rows.push(open + i * SLOT_MS, 100, 101 + (d === 20 ? 50 : 0), 99, 100, 10 * (d + 1));
  }
  const days = buildDays(Float64Array.from(rows), calendar);
  assert.equal(days[14], null);
  assert.deepEqual([days[15].atr, days[15].prevClose], [2, 100]);
  assert.equal(days[20].atr, 2, "today's range must not be in today's ATR");
  near(days[21].atr, 2 + 50 / 14);
  near(days[15].volMean[0], 10 * (2 + 15) / 2);
  near(days[15].volMean[2], 3 * 10 * (2 + 15) / 2);

  const cut = rows.slice(); for (let i = 0; i < 5 * 78; i++) cut[i * 6] -= 60 * 86_400_000;   // five old days, then a 60-day hole
  assert.equal(buildDays(Float64Array.from(cut), calendar)[19], null);
  assert.ok(buildDays(Float64Array.from(cut), calendar)[20]);
});

test('regular hours: the opening bar is in, the closing time is out', () => {
  const days = [{ open: 1000, close: 2000 }, { open: 5000, close: 6000 }];
  assert.deepEqual(regularHours([999, 1000, 1999, 2000, 4999, 5000, 6000].map(t => [t]), days).map(r => r[0]), [1000, 1999, 5000]);
});

test('random entries stay in range, skip the real day, and keep side, time and stop size', () => {
  const days = Array.from({ length: 200 }, () => session({ 77: [100, 100, 100, 100] }));
  days[100] = session({ 10: [100, 100.1, 90, 95] });
  days[101] = session({}, { atr: 0.5 });                  // the same stop in ATR is too tight for costs here
  const m = matchedEntries(days, { dayIndex: 105, slot: 4, dir: 'LONG', riskAtr: 1 / 3 }, COST, [80, 150]);
  assert.deepEqual([Math.min(...m.keys()), Math.max(...m.keys()), m.has(105), m.has(101)], [80, 150, false, false]);
  assert.ok(m.get(100) < -1);
  near(m.get(90), resolve(days[90], LONG, COST).R);
});

test('findTrades: a vetoed first signal ends the day; SPY never trades E2', () => {
  const day = session({ 0: [100, 100.2, 99.9, 100], 4: [100, 100.3, 100, 100.3], 5: [100.3, 102, 100.3, 102] });
  const r = findTrades('NVDA', [day], [null], trial('E1'), COST, [0, 0]);
  assert.deepEqual([r.signals, r.trades.length, r.vetoes], [1, 0, { 'too-tight': 1 }]);
  assert.equal(findTrades('SPY', [day], [day], trial('E2'), COST, [0, 0]).signals, 0);
});

test('account: five slots, higher relative volume first, a slot is free again once its trade ends', () => {
  const at = (entryTime, exitTime, relVol, ret = 0.01) => ({ entryTime, exitTime, relVol, ret });
  const six = [1, 2, 3, 4, 5, 6].map(v => at(0, 10, v, v === 1 ? -1 : 0.01));
  assert.deepEqual(replayAccount(six), { taken: 5, skipped: 1, end: 51.5, maxDrawdown: 0 });
  assert.equal(replayAccount([...six, at(10, 20, 1)]).taken, 6);
  assert.equal(replayAccount([at(0, 1, 1, -0.1)]).maxDrawdown, 3);
});

test('significance: the normal functions invert, clusters widen the interval, more trials raise the bar', () => {
  near(normalCdf(1.959964), 0.975, 1e-5);
  near(normalInv(0.975), 1.959964, 1e-5);
  assert.ok(expectedMaxZ(49) > expectedMaxZ(9) && expectedMaxZ(49) > 2.1 && expectedMaxZ(49) < 2.4);
  let x = 3; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647 - 0.5;
  const day = Array.from({ length: 200 }, () => rnd());
  const tied = clusterCI(day.map(v => Array(10).fill(v))), loose = clusterCI(day.flatMap(v => Array.from({ length: 10 }, () => [v])));
  assert.ok((tied.hi - tied.lo) > 2.5 * (loose.hi - loose.lo));
  const v = Array.from({ length: 1000 }, () => rnd() + 0.03);
  assert.ok(deflatedSharpe(v, { trials: 9, sdSharpe: 0.03 }).dsr > deflatedSharpe(v, { trials: 49, sdSharpe: 0.03 }).dsr);
});

test('a live day at any moment gives the tested signal once its bar has closed, and nothing before', () => {
  const day = session({ 0: [100, 100.8, 99.4, 100], 4: [100, 101.2, 100, 101] });
  const t = trial('E1'), at = (ms) => { const d = dayUntil(day, day.open + ms); return t.find(d, d.stats, t.p, SLIP, null); };
  assert.equal(at(5 * SLOT_MS - 1), null, 'the bar is still forming');
  assert.deepEqual(at(5 * SLOT_MS), find('E1', day));
  assert.deepEqual(at(200 * SLOT_MS), find('E1', day));
  assert.equal(dayUntil(day, day.open - 1).c.length, 0);
});

test('exactly 90% of the bars is enough, less is not', () => {
  assert.equal(tooThin(1, 10), false);
  assert.equal(tooThin(2, 20), false);
  assert.equal(tooThin(2, 19), true);
  assert.equal(tooThin(1, 9), true);
});
