// ══════════════════════════════════════════════════════════════════
// TEST · Predictive Engine logic — compression view + order-flow book
//
// The compression view must read S2's own thresholds (never a copy) and the
// exact range S2 would measure if the next bar released; the order-flow book
// must bucket by wall clock (audit M-03), not by array position.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { compressionView } from '../src/ui/predictive/compression.js';
import { createFlowBook } from '../src/ui/predictive/orderflow.js';
import { S2_PARAMS } from '../src/scenarios/s2-compression-breakout.js';
import { SL_BUFFER_ATR } from '../src/scenarios/s2-geometry.js';

// 30 bars: the last 20 span 100–104; older bars are wider and must be ignored.
const d = (over = {}) => ({
  highs: [...Array(10).fill(120), ...Array(20).fill(104)],
  lows:  [...Array(10).fill(80),  ...Array(20).fill(100)],
  price: 102, atr: 2, volRatio: 0.8,
  squeeze: { squeeze: true, bars: 7, fired: false, momentumDir: 'up' },
  ...over,
});

test('compression: the range is exactly the S2 lookback window ending on this bar', () => {
  const c = compressionView(d());
  assert.equal(c.state, 'compressed');
  assert.equal(c.rangeHigh, 104);
  assert.equal(c.rangeLow, 100);
  assert.equal(c.heightAtr, 2);                                   // 4 / ATR 2
  assert.equal(c.toHighAtr, 1);
  assert.equal(c.toLowAtr, 1);
  assert.equal(c.lean, 'up');
});

test('compression: zones and V4 use S2_PARAMS, not local constants', () => {
  const c = compressionView(d());
  assert.deepEqual(c.longZone, [104, 104 + S2_PARAMS.maxBeyondAtr * 2]);
  assert.deepEqual(c.shortZone, [100 - S2_PARAMS.maxBeyondAtr * 2, 100]);
  assert.equal(c.volNeeded, S2_PARAMS.minVolRatio);
  assert.equal(c.depthOk, true);
  const shallow = compressionView(d({ atr: 10 }));               // 4 / 10 = 0.4 ATR < 0.5
  assert.equal(shallow.depthOk, false);
});

test('compression: conditional levels are s2Geometry’s (buffered edge stop, measured-move target)', () => {
  const c = compressionView(d());
  assert.equal(c.longTarget, 108);                                // 104 + height 4
  assert.equal(c.shortTarget, 96);
  assert.ok(Math.abs(c.longStop - (104 - SL_BUFFER_ATR * 2)) < 1e-12);
  assert.ok(Math.abs(c.shortStop - (100 + SL_BUFFER_ATR * 2)) < 1e-12);
});

test('compression: released and none states', () => {
  assert.equal(compressionView(d({ squeeze: { squeeze: false, bars: 0, fired: true, momentumDir: 'down' } })).state, 'released');
  assert.equal(compressionView(d({ squeeze: { squeeze: false, bars: 0, fired: false, momentumDir: 'flat' } })).state, 'none');
  assert.equal(compressionView(d({ squeeze: null })).state, 'none');
});

test('order flow: CVD windows are wall-clock minutes, not buffer positions', () => {
  const book = createFlowBook();
  const t0 = Date.UTC(2026, 8, 14, 12, 0, 30);
  book.addTrade({ price: 100, qty: 1, buyerIsMaker: false, time: t0 - 10 * 60_000 });  // 10 min ago: buy 100
  book.addTrade({ price: 100, qty: 2, buyerIsMaker: true,  time: t0 - 3 * 60_000 });   // 3 min ago: sell 200
  book.addTrade({ price: 100, qty: 5, buyerIsMaker: false, time: t0 });                // now: buy 500
  const m = book.metrics(t0);
  assert.equal(m.cvd1m.delta, 500);
  assert.equal(m.cvd5m.delta, 300);
  assert.equal(m.cvd15m.delta, 400);
  assert.equal(m.last.price, 100);
  assert.equal(m.coverageMs, 10 * 60_000);                       // data only reaches back 10 min: 15m is partial
  // Quiet minutes still roll the window: 20 minutes later, everything has aged out.
  assert.equal(book.metrics(t0 + 20 * 60_000).cvd15m.n, 0);
});

test('order flow: OBI from a depth snapshot (top levels, notional) and liquidation sides', () => {
  const book = createFlowBook({ topLevels: 2 });
  book.setDepth({ bids: [['100', '3'], ['99', '1'], ['98', '100']], asks: [['101', '1'], ['102', '1']], time: 1 });
  const { depth } = book.metrics(1);
  assert.equal(depth.bid, 399);                                   // 300 + 99; the third level is ignored
  assert.equal(depth.ask, 203);
  assert.ok(depth.obi > 0);
  const t = Date.now();
  book.addLiquidation({ side: 'SELL', price: 100, qty: 10, time: t });    // a long liquidated
  book.addLiquidation({ side: 'BUY', price: 100, qty: 1, time: t });      // a short liquidated
  const m = book.metrics(t);
  assert.equal(m.liqLongUsd, 1000);
  assert.equal(m.liqShortUsd, 100);
  assert.equal(m.liqs[0].liquidated, 'SHORT');                     // newest first
});
