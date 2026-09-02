// ══════════════════════════════════════════════════════════════════
// TEST · S2 compression breakout — direction, vetoes, geometry
//
//   node --test test/
//
// Pins the parts of S2 that are structural and must not drift: direction
// resolves from the squeeze release (not a trend), the four vetoes fire on
// the conditions they name, and the geometry places the stop AT the broken
// level with a measured-move target — the shape that distinguishes S2 from
// S1. The engine is exercised through synthetic `d` objects so a case is a
// single readable fixture rather than a market replay.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { checkEligibility, evaluate, INELIGIBLE, SIGNAL_MODEL } from '../src/scenarios/contract.js';
import { S2, S2_PARAMS } from '../src/scenarios/s2-compression-breakout.js';
import { s2Geometry, MIN_REWARD_R } from '../src/scenarios/s2-geometry.js';

// A `d` for a clean upward break out of a 100–110 range, price at 111.
// Ranges are built so the bars BEFORE the last sit inside [100, 110] and
// the final bar is the breakout.
const makeD = (over = {}) => {
  const highs = Array(30).fill(110);
  const lows  = Array(30).fill(100);
  highs[29] = 112; lows[29] = 109;          // the break bar
  return {
    price: 111, atr: 2,
    highs, lows,
    squeeze: { fired: true, momentumDir: 'up', bars: 0, squeeze: false },
    volRatio: 2.4,
    bos: { bosBull: true, bosBear: false },
    ...over,
  };
};

const base = (d) => ({
  d, cfg: { atrMult: 1.0 }, tf: '1h', regime: 'NORMAL',
  assetClass: 'crypto_perp', available: new Set(['klines', 'htfKlines']),
});

// ── wiring ────────────────────────────────────────────────────────
test('S2 is veto-only and trades both directions by default', () => {
  assert.equal(S2.signalModel, SIGNAL_MODEL.VETO_ONLY);
  assert.equal(S2.directions, null);
  assert.equal(S2.gates, null);
});

// ── direction from the release ────────────────────────────────────
test('direction comes from the squeeze momentumDir at release', () => {
  assert.equal(checkEligibility(S2, base(makeD())).dir, 'LONG');
  assert.equal(checkEligibility(S2, base(makeD({ squeeze: { fired: true, momentumDir: 'down', bars: 0 } }))).dir, 'SHORT');
});

test('a flat release resolves no direction', () => {
  const el = checkEligibility(S2, base(makeD({ squeeze: { fired: true, momentumDir: 'flat', bars: 0 } })));
  assert.equal(el.eligible, false);
  assert.equal(el.reason, INELIGIBLE.NO_DIRECTION);
});

// ── vetoes ────────────────────────────────────────────────────────
test('V1 vetoes when no squeeze fired this bar', () => {
  const el = checkEligibility(S2, base(makeD({ squeeze: { fired: false, momentumDir: 'up', bars: 12 } })));
  // fired:false → resolveDirection returns null, so this fails at direction,
  // which is the same outcome (no trade) one bar-level up. The trigger and
  // the veto are the same condition by design.
  assert.equal(el.eligible, false);
});

test('V2 vetoes a break on weak volume', () => {
  const el = checkEligibility(S2, base(makeD({ volRatio: S2_PARAMS.minVolRatio - 0.1 })));
  assert.equal(el.eligible, false);
  assert.ok(el.vetoed.some(v => v.id === 'V2'));
});

test('V3 vetoes a break already extended past the level', () => {
  // price far above the 110 boundary: (125-110)/2 = 7.5 ATR beyond
  const el = checkEligibility(S2, base(makeD({ price: 125 })));
  assert.equal(el.eligible, false);
  assert.ok(el.vetoed.some(v => v.id === 'V3'));
});

test('V4 vetoes a range too shallow to project', () => {
  // Range height 0.5 (109.5–110) against ATR 2 → 0.25 ATR < minRangeAtr
  const highs = Array(30).fill(110); const lows = Array(30).fill(109.5);
  highs[29] = 112; lows[29] = 110.2;
  const el = checkEligibility(S2, base(makeD({ highs, lows, price: 111 })));
  assert.equal(el.eligible, false);
  assert.ok(el.vetoed.some(v => v.id === 'V4'));
});

test('a clean break passes every veto and is eligible', () => {
  const el = checkEligibility(S2, base(makeD()));
  assert.equal(el.eligible, true);
  assert.deepEqual(el.vetoed, []);
});

// ── geometry ──────────────────────────────────────────────────────
test('geometry stops at the broken level and targets the measured move', () => {
  const el = checkEligibility(S2, base(makeD()));
  const geo = s2Geometry(el.ctx, { atrMult: 1.0 });
  assert.ok(geo);
  assert.equal(geo.dir, 'LONG');
  assert.equal(geo.slSource, 'broken-level');
  // broken level 110, buffer 0.15*ATR(2)=0.3 → stop 109.7
  assert.equal(geo.sl, 109.7);
  // measured move: brokenLevel 110 + rangeHeight 10 = 120
  assert.equal(geo.tp2, 120);
  assert.equal(geo.tp1, null);
  // retest anchor sits at the broken level, below market (passive for a long)
  assert.equal(geo.zone.anchor, 110);
  assert.ok(geo.zone.anchor < geo.entry);
});

test('geometry refuses a break bar that closed back inside the range', () => {
  // price back below the broken level minus the buffer → the stop (109.7)
  // would sit ABOVE entry, i.e. on the wrong side. Not a break to trade.
  const el = checkEligibility(S2, base(makeD({ price: 109.5 })));
  assert.equal(el.eligible, true);                 // vetoes still pass
  const geo = s2Geometry(el.ctx, { atrMult: 1.0 });
  assert.equal(geo, null);
});

test('viable flags the reward floor honestly', () => {
  const el = checkEligibility(S2, base(makeD()));
  const geo = s2Geometry(el.ctx, { atrMult: 1.0 });
  // risk 111-109.7=1.3, reward 120-111=9 → ~6.9R, well above the floor
  assert.equal(geo.viable, true);
  assert.ok(geo.tp2R >= MIN_REWARD_R);
});

// ── score is telemetry, still computed ────────────────────────────
test('an eligible S2 signal triggers and carries a telemetry score', () => {
  const r = evaluate(S2, base(makeD()), { score: true });
  assert.equal(r.eligible, true);
  assert.equal(r.state, 'TRIGGERED');
  assert.equal(typeof r.score, 'number');
});
