// ══════════════════════════════════════════════════════════════════
// TEST · S10 trend breakout — Donchian break, trend veto, trailing geometry
//
//   node --test test/
//
// Pins S10's core: direction is a close beyond the prior-N-bar channel, the
// trend veto (V1) refuses a break without an aligned EMA stack / ADX, the
// chase veto (V2) refuses an already-extended entry, and the geometry stops
// just inside the broken channel with a measured-move backstop (the run
// trails). Momentum family: this one trades WITH the break.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { checkEligibility, evaluate, INELIGIBLE, SIGNAL_MODEL } from '../src/scenarios/contract.js';
import { S10, S10_PARAMS } from '../src/scenarios/s10-trend-breakout.js';
import { s10Geometry, MIN_REWARD_R } from '../src/scenarios/s10-geometry.js';

// A clean bullish breakout: the prior 20-bar channel is 100–110; the current
// bar closes at 111 (a new high) in an uptrend (bullEMA, ADX 30, > e200).
const makeD = (over = {}) => {
  const highs = Array(25).fill(110);
  const lows  = Array(25).fill(100);
  highs[24] = 112; lows[24] = 109;
  return {
    price: 111, atr: 2,
    highs, lows,
    adx: 30, bullEMA: true, bearEMA: false, aboveE200: true,
    volRatio: 2.0, emaVelocity: { e9slope: 0.5, e21slope: 0.3, accelerating: true },
    ...over,
  };
};

const base = (d) => ({
  d, cfg: { atrMult: 1.0 }, tf: '4h', regime: 'NORMAL',
  assetClass: 'crypto_perp', available: new Set(['klines', 'htfKlines']),
});

// ── wiring ────────────────────────────────────────────────────────
test('S10 is veto-only, both directions, PARKED (marginal on 4h, negative on 1h)', () => {
  assert.equal(S10.signalModel, SIGNAL_MODEL.VETO_ONLY);
  assert.equal(S10.directions, null);
  assert.equal(S10.gates, null);
  assert.equal(S10.tradeable, false);
});

// ── direction is the channel break ────────────────────────────────
test('a new N-bar high resolves LONG; a new low resolves SHORT', () => {
  assert.equal(checkEligibility(S10, base(makeD())).dir, 'LONG');
  const shortD = makeD({ price: 99, bullEMA: false, bearEMA: true, aboveE200: false });
  assert.equal(checkEligibility(S10, base(shortD)).dir, 'SHORT');
});

test('price inside the channel resolves no direction', () => {
  const r = checkEligibility(S10, base(makeD({ price: 105 })));
  assert.equal(r.eligible, false);
  assert.equal(r.reason, INELIGIBLE.NO_DIRECTION);
});

// ── vetoes ────────────────────────────────────────────────────────
const vetoIds = (d) => checkEligibility(S10, base(d)).vetoed.map(v => v.id);

test('V1 vetoes a breakout without a trend (no EMA stack / weak ADX)', () => {
  assert.ok(vetoIds(makeD({ bullEMA: false })).includes('V1'));
  assert.ok(vetoIds(makeD({ adx: 15 })).includes('V1'));
  assert.ok(!vetoIds(makeD()).includes('V1'));
});

test('V2 vetoes an already-extended (chased) break', () => {
  assert.ok(vetoIds(makeD({ price: 114 })).includes('V2'));   // 2 ATR past the channel
  assert.ok(!vetoIds(makeD()).includes('V2'));
});

test('a clean trend breakout is eligible with no vetoes', () => {
  const r = checkEligibility(S10, base(makeD()));
  assert.equal(r.eligible, true);
  assert.deepEqual(r.vetoed, []);
});

// ── geometry — stop inside the broken channel, measured-move backstop ─
test('geometry stops just inside the broken channel toward a measured move', () => {
  const ctx = S10.prepare(base(makeD()), 'LONG');
  const geo = s10Geometry(ctx, { atrMult: 1.0 });
  assert.ok(geo, 'geometry should build');
  assert.equal(geo.slSource, 'trend-channel');
  assert.ok(geo.sl < 110 && geo.sl > 109, 'stop sits just below the broken 110 channel high');
  assert.equal(geo.tp2, 120, 'backstop target is the measured move (channel high + height)');
  assert.ok(geo.tp2R >= MIN_REWARD_R);
});

// ── scoring is telemetry only ─────────────────────────────────────
test('an eligible S10 signal is RETIRED (parked) with trend strength scored', () => {
  const r = evaluate(S10, base(makeD()), { score: true });
  assert.equal(r.eligible, true);
  assert.equal(r.state, 'RETIRED');
  assert.ok(r.buckets.trendStrength > 0, 'trend strength scores');
  assert.ok(r.buckets.momentum > 0, 'ema-velocity momentum scores');
});
