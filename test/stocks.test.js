// ══════════════════════════════════════════════════════════════════
// TEST · Stock track P0 — session model, sizing, ticket, instruments, proxy
//
// The money arithmetic is pinned with hand-computed numbers, the session
// model across a DST change and an early close, and the Alpaca proxy's
// allowlist so an order path can't open through it by accident.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { nyOffsetMinutes, nyToUtcMs, normalizeCalendar, sessionAt, rthDayAt } from '../src/markets/us-session.js';
import { planSize, ticket, liquidationPrice, slots, ACCOUNT } from '../src/stocks/sizing.js';
import { isLeveragedName, usTickerFor, isUsEquityPerp, parseEquityPerp } from '../src/stocks/instruments.js';
import { UNIVERSE } from '../src/stocks/universe.js';
import { resolveAlpaca } from '../tools/vite-alpaca-proxy.js';
import { parseEnv } from '../tools/lib/env.js';
import { barIntegrity } from '../tools/lib/alpaca.js';
import { referenceClose } from '../src/ui/screens/stock-recon.js';
import { levelsFromR } from '../src/ui/screens/order-ticket.js';
import { longCountdown } from '../src/ui/stocks/session-view.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const iso = (s) => Date.parse(s);

// Alpaca calendar rows: a summer day (EDT), the day after Thanksgiving (EST, early close), a Monday.
const CAL = normalizeCalendar([
  { date: '2026-10-09', open: '09:30', close: '16:00', session_open: '0400', session_close: '2000' },
  { date: '2026-10-12', open: '09:30', close: '16:00', session_open: '0400', session_close: '2000' },
  { date: '2026-11-27', open: '09:30', close: '13:00', session_open: '0400', session_close: '1700' },
]);

test('New York offset follows DST, and wall clock maps to UTC', () => {
  assert.equal(nyOffsetMinutes('2026-10-09'), -240);
  assert.equal(nyOffsetMinutes('2026-11-27'), -300);
  assert.equal(nyToUtcMs('2026-10-09', '09:30'), iso('2026-10-09T13:30:00Z'));
  assert.equal(nyToUtcMs('2026-11-27', '0930'), iso('2026-11-27T14:30:00Z'));
});

test('calendar rows normalize to UTC, early close flagged', () => {
  const fri = CAL[0], bf = CAL[2];
  assert.equal(fri.preOpen, iso('2026-10-09T08:00:00Z'));
  assert.equal(fri.close, iso('2026-10-09T20:00:00Z'));
  assert.equal(fri.postClose, iso('2026-10-10T00:00:00Z'));
  assert.equal(fri.earlyClose, false);
  assert.equal(bf.close, iso('2026-11-27T18:00:00Z'));
  assert.equal(bf.earlyClose, true);
});

test('sessionAt: PRE, RTH, POST, CLOSED over a weekend, and the next boundaries', () => {
  assert.equal(sessionAt(iso('2026-10-09T12:00:00Z'), CAL).state, 'PRE');
  const rth = sessionAt(iso('2026-10-09T15:00:00Z'), CAL);
  assert.equal(rth.state, 'RTH');
  assert.equal(rth.nextClose, iso('2026-10-09T20:00:00Z'));
  assert.equal(sessionAt(iso('2026-10-09T21:00:00Z'), CAL).state, 'POST');
  const sun = sessionAt(iso('2026-10-11T12:00:00Z'), CAL);
  assert.equal(sun.state, 'CLOSED');
  assert.equal(sun.day, null);
  assert.equal(sun.nextOpen, iso('2026-10-12T13:30:00Z'));
  assert.equal(sessionAt(iso('2026-11-27T18:30:00Z'), CAL).state, 'POST');     // after a 13:00 ET close
  assert.equal(rthDayAt(iso('2026-11-27T17:59:00Z'), CAL)?.date, '2026-11-27');
  assert.equal(rthDayAt(iso('2026-11-27T18:00:00Z'), CAL), null);
});

test('planSize: rounds DOWN to the step, splits with the odd step on TP1', () => {
  const nvda = planSize({ price: 230.78, stepSize: 0.01, minNotional: 5 });
  assert.equal(nvda.qty, 0.12);
  assert.equal(nvda.tp1Qty, 0.06); assert.equal(nvda.tp2Qty, 0.06);
  assert.ok(nvda.feasible && nvda.splitExact);
  near(nvda.notional, 27.6936);

  const spy = planSize({ price: 779.99, stepSize: 0.01, minNotional: 5 });
  assert.equal(spy.qty, 0.03);
  assert.equal(spy.tp1Qty, 0.02); assert.equal(spy.tp2Qty, 0.01);
  assert.ok(spy.feasible && !spy.splitExact);

  const sndk = planSize({ price: 1591.7, stepSize: 0.01, minNotional: 5 });
  assert.equal(sndk.qty, 0.01);
  assert.equal(sndk.feasible, false);
  assert.match(sndk.reasons[0], /cannot be split/);

  const asml = planSize({ price: 3100, stepSize: 0.01, minNotional: 5 });
  assert.equal(asml.qty, 0);
  assert.equal(asml.feasible, false);
});

test('ticket: dollars per path with fees, by hand', () => {
  const size = planSize({ price: 100, stepSize: 0.01, minNotional: 5 });   // 0.30 → 0.15 / 0.15
  const t = ticket({ side: 'LONG', entry: 100, sl: 99, tp1: 101, tp2: 102, size });
  assert.ok(t.ok);
  const entryFee = 100 * 0.30 * ACCOUNT.takerFee;                          // 0.015
  near(t.usd.stop, -(1 * 0.30) - 99 * 0.30 * ACCOUNT.takerFee - entryFee);
  const tp1 = 1 * 0.15 - 101 * 0.15 * ACCOUNT.makerFee;
  near(t.usd.tp1ThenBE, tp1 - 100 * 0.15 * ACCOUNT.takerFee - entryFee);
  near(t.usd.tp1ThenTp2, tp1 + (2 * 0.15 - 102 * 0.15 * ACCOUNT.makerFee) - entryFee);
  near(t.r.tp1ThenTp2, t.usd.tp1ThenTp2 / -t.usd.stop);
  assert.ok(t.stopInsideLiquidation);
  near(t.stopDistPct, 1);
});

test('ticket: SHORT mirrors, and bad geometry is refused', () => {
  const size = planSize({ price: 100, stepSize: 0.01, minNotional: 5 });
  const s = ticket({ side: 'SHORT', entry: 100, sl: 101, tp1: 99, tp2: 98, size });
  assert.ok(s.ok);
  assert.ok(s.usd.stop < 0 && s.usd.tp1ThenTp2 > 0);
  const bad = ticket({ side: 'LONG', entry: 100, sl: 101, tp1: 102, tp2: 103, size });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0], /LONG needs/);
});

test('liquidation (isolated 3x, 2.5% maintenance) and slots', () => {
  near(liquidationPrice({ side: 'LONG', entry: 100 }), 100 * (2 / 3) / 0.975);
  near(liquidationPrice({ side: 'SHORT', entry: 100 }), 100 * (4 / 3) / 1.025);
  assert.deepEqual(slots(2), { used: 2, free: 3, marginFreeUsd: 30 });
  assert.equal(slots(9).free, 0);
});

test('levelsFromR snaps to the tick', () => {
  assert.deepEqual(levelsFromR({ side: 'LONG', entry: 230.92, slPct: 1, tp1R: 1, tp2R: 2, tick: 0.01 }), { sl: 228.61, tp1: 233.23, tp2: 235.54 });
  assert.deepEqual(levelsFromR({ side: 'SHORT', entry: 100, slPct: 0.5, tp1R: 1, tp2R: 3 }), { sl: 100.5, tp1: 99.5, tp2: 98.5 });
});

test('instruments: equity perps only, tickers mapped, leveraged ETPs caught by name', () => {
  assert.equal(usTickerFor('BRKB'), 'BRK.B');
  assert.equal(usTickerFor('NVDA'), 'NVDA');
  assert.ok(isUsEquityPerp({ contractType: 'TRADIFI_PERPETUAL', underlyingType: 'EQUITY', quoteAsset: 'USDT' }));
  assert.ok(!isUsEquityPerp({ contractType: 'PERPETUAL', underlyingType: 'COIN', quoteAsset: 'USDT' }));
  assert.ok(!isUsEquityPerp({ contractType: 'TRADIFI_PERPETUAL', underlyingType: 'HK_EQUITY', quoteAsset: 'USDT' }));
  for (const n of ['Direxion Daily Semiconductor Bull 3X ETF', 'ProShares UltraPro QQQ', 'ProShares UltraPro Short QQQ', 'Tradr 2X Long SNDK Daily ETF', 'Direxion Daily MSCI South Korea Bull 3X ETF']) assert.ok(isLeveragedName(n), n);
  for (const n of ['NVIDIA Corporation Common Stock', 'Invesco QQQ Trust, Series 1', 'State Street SPDR S&P 500 ETF Trust', 'Roundhill Memory ETF', 'Bloom Energy Corporation']) assert.ok(!isLeveragedName(n), n);
  const p = parseEquityPerp({ symbol: 'NVDAUSDT', baseAsset: 'NVDA', maintMarginPercent: '2.5000', filters: [{ filterType: 'LOT_SIZE', stepSize: '0.01', minQty: '0.01' }, { filterType: 'PRICE_FILTER', tickSize: '0.01' }, { filterType: 'MIN_NOTIONAL', notional: '5' }] });
  assert.deepEqual([p.ticker, p.stepSize, p.tickSize, p.minNotional, p.maintPct], ['NVDA', 0.01, 0.01, 5, 0.025]);
});

test('universe v1 is frozen: 60 unique tickers, each with its USDT perp', () => {
  assert.equal(UNIVERSE.length, 60);
  assert.equal(new Set(UNIVERSE.map(u => u.ticker)).size, 60);
  assert.ok(UNIVERSE.every(u => u.perp === `${u.ticker.replace('.', '')}USDT`));
  assert.ok(Object.isFrozen(UNIVERSE) && Object.isFrozen(UNIVERSE[0]));
});

test('Alpaca proxy: market data, clock, calendar and assets pass; orders and positions never do', () => {
  assert.equal(resolveAlpaca('/alpaca/data/v2/stocks/snapshots?symbols=NVDA&feed=iex'), 'https://data.alpaca.markets/v2/stocks/snapshots?symbols=NVDA&feed=iex');
  assert.equal(resolveAlpaca('/alpaca/api/v2/calendar?start=2026-10-01'), 'https://paper-api.alpaca.markets/v2/calendar?start=2026-10-01');
  assert.equal(resolveAlpaca('/alpaca/api/v2/assets/BRK.B'), 'https://paper-api.alpaca.markets/v2/assets/BRK.B');
  for (const bad of ['/alpaca/api/v2/orders', '/alpaca/api/v2/positions', '/alpaca/api/v2/account', '/alpaca/api/v2/assets', '/alpaca/data/v2/../../v2/orders', '/alpaca/other/v2/clock', '/alpaca/api/v2/clock/extra']) {
    assert.equal(resolveAlpaca(bad), null, bad);
  }
});

test('referenceClose: Sunday measures from Friday, a running session from the previous close', () => {
  const snap = { prevClose: 100, dayClose: 110, dayAt: iso('2026-10-09T04:00:00Z') };
  assert.equal(referenceClose(snap, sessionAt(iso('2026-10-11T12:00:00Z'), CAL)), 110);   // weekend → Friday
  assert.equal(referenceClose(snap, sessionAt(iso('2026-10-09T15:00:00Z'), CAL)), 100);   // Friday RTH → Thursday
  assert.equal(referenceClose(snap, sessionAt(iso('2026-10-12T15:00:00Z'), CAL)), 110);   // Monday, today's bar not in yet
  assert.equal(referenceClose(null, null), null);
});

test('env parsing, bar integrity, countdown', () => {
  assert.deepEqual(parseEnv('# c\nA=1\nB="two words"\n  C = \'x\'\nbad\n'), { A: '1', B: 'two words', C: 'x' });
  const day = 86_400_000;
  const rows = [[0], [300_000], [300_000], [20 * day]];
  const g = barIntegrity(rows);
  assert.equal(g.duplicates, 1);
  assert.equal(g.longGaps.length, 1);
  assert.equal(longCountdown(90_061_000), '1d 01:01:01');
  assert.equal(longCountdown(59_000), '00:00:59');
});

test('fundingExposure: longs pay a positive rate inside the hold, nothing after the close', async () => {
  const { fundingExposure } = await import('../src/ui/screens/order-ticket.js');
  const base = { qty: 0.12, entry: 250, rate: 0.01, nextAt: 1000, closeAt: 2000 };     // 1% (a capped print)
  near(fundingExposure({ ...base, side: 'LONG' }).usd, -0.3);
  near(fundingExposure({ ...base, side: 'SHORT' }).usd, 0.3);
  assert.deepEqual(fundingExposure({ ...base, side: 'LONG', nextAt: 3000 }), { crosses: false, usd: 0 });
  assert.equal(fundingExposure({ ...base, side: 'LONG', rate: NaN }).crosses, false);
});
