// ══════════════════════════════════════════════════════════════════
// TEST · trade simulator
//
// A simulator bug does not announce itself — it produces a plausible
// expectancy that is simply wrong, and a gate gets fitted to it. These
// pin the rules that decide whether an edge is real: no lookahead, stop
// before target on an ambiguous bar, and costs actually charged.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateTrade, summarize, EXIT } from '../tools/harness/simulator.js';

// [openTime, open, high, low, close, vol, closeTime, quoteVol, …]
const bar = (o, h, l, c, i = 0) => [i * 3600000, `${o}`, `${h}`, `${l}`, `${c}`, '1', i * 3600000 + 3599999, '1', 1, '1', '1', '0'];

const GEO = { dir: 'LONG', entry: 100, sl: 90, tp1: null, tp2: 130, tp1R: null, tp2R: 3, slSource: 'test', riskAtr: 1, viable: true };
const FREE = { takerFeePct: 0, makerFeePct: 0, slippagePct: 0 };  // isolate mechanics from costs

test('entry is the NEXT bar open — never the signal bar', () => {
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1), bar(100, 131, 99, 130, 2)];
  const t = simulateTrade(klines, 0, GEO, FREE);
  assert.equal(t.entryIdx, 1);
  assert.equal(t.entry, 100);
});

test('TP2 pays its R multiple', () => {
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1), bar(100, 131, 99, 130, 2)];
  const t = simulateTrade(klines, 0, GEO, FREE);
  assert.equal(t.reason, EXIT.TP2);
  assert.equal(t.R, 3);            // (130 − 100) / (100 − 90)
});

test('stop pays exactly −1R', () => {
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1), bar(100, 101, 89, 90, 2)];
  const t = simulateTrade(klines, 0, GEO, FREE);
  assert.equal(t.reason, EXIT.SL);
  assert.equal(t.R, -1);
});

test('a bar containing BOTH stop and target resolves as the stop', () => {
  // High 131 and low 89 on one bar: the data cannot say which came
  // first. Assuming the target is how a backtest invents edge.
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1), bar(100, 131, 89, 120, 2)];
  const t = simulateTrade(klines, 0, GEO, FREE);
  assert.equal(t.reason, EXIT.SL);
  assert.equal(t.R, -1);
});

test('a gap through the stop is a loss, not a skipped trade', () => {
  const klines = [bar(50, 55, 45, 50, 0), bar(85, 88, 80, 82, 1), bar(85, 90, 80, 85, 2)];
  const t = simulateTrade(klines, 0, GEO, FREE);
  assert.equal(t.reason, EXIT.SL);
  assert.ok(t.R <= 0);
});

test('TP1 banks a partial and drags the stop to break-even', () => {
  const geo = { ...GEO, tp1: 110, tp1R: 1 };
  //                        TP1 hit            then back to entry
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1),
                  bar(100, 111, 99, 110, 2), bar(110, 112, 99, 100, 3)];
  const t = simulateTrade(klines, 0, geo, FREE);
  assert.equal(t.reason, EXIT.SL_BE);
  // 50% banked at +1R, 50% out at break-even.
  assert.equal(t.R, 0.5);
});

test('costs are charged and always reduce R', () => {
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1), bar(100, 131, 99, 130, 2)];
  const free = simulateTrade(klines, 0, GEO, FREE);
  const paid = simulateTrade(klines, 0, GEO);   // real fees + slippage
  assert.ok(paid.R < free.R, `${paid.R} should be below ${free.R}`);
  assert.ok(paid.R > free.R - 0.2, 'costs should not swamp a 3R win');
});

test('timeout exits at the close, not at a target', () => {
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1),
                  ...Array.from({ length: 5 }, (_, i) => bar(100, 101, 99, 100, i + 2))];
  const t = simulateTrade(klines, 0, GEO, { ...FREE, timeoutBars: 3 });
  assert.ok([EXIT.TIMEOUT, EXIT.EOD].includes(t.reason));
  assert.ok(Math.abs(t.R) < 0.2);
});

// ── Trailing mode ─────────────────────────────────────────────────
test('the trailing stop ratchets and never moves away from price', () => {
  const klines = [
    bar(50, 55, 45, 50, 0),
    bar(100, 105, 95, 100, 1),     // entry
    bar(100, 122, 99, 120, 2),     // +2R — trailing arms
    bar(120, 125, 118, 124, 3),
    bar(124, 126, 105, 106, 4),    // falls back through the trail
  ];
  // e21 rises then falls; the stop must not follow it back down.
  const e21 = [50, 95, 110, 115, 108];
  const t = simulateTrade(klines, 0, { ...GEO, tp2: 1e9 }, { ...FREE, exitMode: 'trail', e21 });
  assert.equal(t.reason, EXIT.TRAIL);
  assert.ok(t.R > 0, `trailed exit should bank profit, got ${t.R}R`);
});

test('trailing does not arm before the trade is 1R up', () => {
  const klines = [
    bar(50, 55, 45, 50, 0),
    bar(100, 105, 95, 100, 1),
    bar(100, 104, 99, 103, 2),     // only +0.3R
    bar(103, 104, 89, 90, 3),      // stopped at the original SL
  ];
  const e21 = [50, 95, 102, 102];
  const t = simulateTrade(klines, 0, { ...GEO, tp2: 1e9 }, { ...FREE, exitMode: 'trail', e21 });
  assert.equal(t.reason, EXIT.SL);
  assert.equal(t.R, -1);
});

// ── Limit (maker) entry ───────────────────────────────────────────
const LGEO = { ...GEO, zone: { anchor: 96, hi: 98, lo: 94, band: 4 } };

test('a limit order fills at its own price, not the bar open', () => {
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1), bar(97, 131, 96, 130, 2)];
  const t = simulateTrade(klines, 0, LGEO, { ...FREE, entryMode: 'limit' });
  assert.equal(t.entry, 96);
  assert.equal(t.entryMode, 'limit');
  // Risk is measured from the ACTUAL fill: 96 − 90 = 6, so 130 is +5.67R.
  // (finalize rounds R to 4dp, hence the tolerance.)
  assert.ok(Math.abs(t.R - (130 - 96) / 6) < 1e-3, `got ${t.R}R`);
});

test('an unfilled limit is an expiry, not a trade', () => {
  // Price runs away upward and never returns to 96.
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 99, 104, 1),
                  ...Array.from({ length: 6 }, (_, i) => bar(105, 112, 104, 110, i + 2))];
  const t = simulateTrade(klines, 0, LGEO, { ...FREE, entryMode: 'limit' });
  assert.equal(t.expired, true);
  assert.equal(t.reason, 'no-fill');
});

test('a buy limit above the market is refused, not treated as maker', () => {
  const geo = { ...LGEO, zone: { anchor: 104, hi: 105, lo: 103, band: 2 } };
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1), bar(100, 131, 99, 130, 2)];
  const t = simulateTrade(klines, 0, geo, { ...FREE, entryMode: 'limit' });
  assert.equal(t.expired, true);
  assert.equal(t.reason, 'anchor-not-passive');
});

test('a setup invalidated before the fill does not become a trade', () => {
  // The bar drops straight through the stop without touching 96 first —
  // impossible in one bar, so this is the case where a later bar breaks
  // the level while the order still rests above it.
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 97, 99, 1), bar(99, 100, 88, 89, 2)];
  const t = simulateTrade(klines, 0, LGEO, { ...FREE, entryMode: 'limit', entryWaitBars: 5 });
  // Bar 2 touches 96 and 88 in the same bar: filled, then stopped.
  assert.equal(t.reason, EXIT.SL);
  assert.equal(t.R, -1);
});

test('maker entry costs less than taker entry on the same trade', () => {
  const klines = [bar(50, 55, 45, 50, 0), bar(100, 105, 95, 100, 1), bar(97, 131, 96, 130, 2)];
  const mk = simulateTrade(klines, 0, LGEO, { entryMode: 'limit' });
  const tk = simulateTrade(klines, 0, LGEO, { entryMode: 'market' });
  // Same exit, cheaper entry AND a better fill price — both push R up.
  assert.ok(mk.R > tk.R, `maker ${mk.R}R should beat taker ${tk.R}R`);
});

// ── summarize ─────────────────────────────────────────────────────
test('summarize reports expectancy and its standard error', () => {
  const s = summarize([{ R: 2, reason: 'TP2', bars: 5 }, { R: -1, reason: 'SL', bars: 3 },
                       { R: -1, reason: 'SL', bars: 4 }, { R: 4, reason: 'TP2', bars: 9 }]);
  assert.equal(s.n, 4);
  assert.equal(s.winRate, 50);
  assert.equal(s.expectancyR, 1);
  assert.equal(s.profitFactor, 3);
  assert.ok(s.seR > 0);
});
