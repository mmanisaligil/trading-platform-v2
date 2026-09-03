// ══════════════════════════════════════════════════════════════════
// TEST · S7 exhaustion reversal — the EXTENDED precondition, vetoes, geometry
//
//   node --test test/
//
// Pins S7's structural core: direction fades an ATR-extension from the mean
// (the EXTENDED precondition that is a STAND-DOWN in S1), the two vetoes
// (stacked divergence, volume anomaly) fire on their conditions, and the
// geometry fades with a stop beyond the exhaustion extreme toward the mean.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { checkEligibility, evaluate, INELIGIBLE, SIGNAL_MODEL } from '../src/scenarios/contract.js';
import { S7, S7_PARAMS } from '../src/scenarios/s7-exhaustion-reversal.js';
import { s7Geometry, MIN_REWARD_R } from '../src/scenarios/s7-geometry.js';

// Extended UP: price 120 sits 4 ATR above e21 (100), two bearish divergences,
// volume anomaly. The mean (POC 105) is the SHORT fade's target.
const makeD = (over = {}) => {
  const highs = Array(25).fill(121);
  const lows  = Array(25).fill(100);
  highs[24] = 122; lows[24] = 118;
  return {
    price: 120, e21: 100, atr: 5,
    highs, lows,
    volRatio: 2.0,
    rsiDiv:  { regBull: false, regBear: true,  hidBull: false, hidBear: false },
    macdDiv: { regBull: false, regBear: true,  hidBull: false, hidBear: false },
    cvd:     { cvd: -2, cvdDir: 'down', cvdDivBull: false, cvdDivBear: false },
    absorption: { absorptionBull: false, absorptionBear: true, ratio: 2, bars: 1 },
    poc: { value: 105, migrating: 'down', pocBull: false, pocBear: true },
    bb:  { mid: 108, upper: 122, lower: 94 }, e50: 110,
    premDisc: { equilibrium: 110, inDiscount: false, inPremium: true, distFromEQ: 10 },
    wyckoff:  { phase: 'distribution', spring: false, confidence: 0.7 },
    ...over,
  };
};

const base = (d) => ({
  d, cfg: { atrMult: 1.0 }, tf: '4h', regime: 'NORMAL',
  assetClass: 'crypto_perp', available: new Set(['klines', 'htfKlines']),
});

// ── wiring ────────────────────────────────────────────────────────
test('S7 is veto-only, both directions, RETIRED (proven anti-edge)', () => {
  assert.equal(S7.signalModel, SIGNAL_MODEL.VETO_ONLY);
  assert.equal(S7.directions, null);
  assert.equal(S7.gates, null);
  assert.equal(S7.tradeable, false);   // fading extended crypto moves is an anti-edge
});

// ── direction fades the extension; EXTENDED is a precondition ─────
test('extended above the mean fades SHORT; extended below fades LONG', () => {
  assert.equal(checkEligibility(S7, base(makeD())).dir, 'SHORT');
  assert.equal(checkEligibility(S7, base(makeD({ price: 80 }))).dir, 'LONG');   // 4 ATR below e21
});

test('not extended enough resolves no direction (the S1/S7 inversion)', () => {
  // price 101 is 0.2 ATR from e21 — a stand-down for S7, no signal.
  const r = checkEligibility(S7, base(makeD({ price: 101 })));
  assert.equal(r.eligible, false);
  assert.equal(r.reason, INELIGIBLE.NO_DIRECTION);
});

// ── vetoes ────────────────────────────────────────────────────────
const vetoIds = (d) => checkEligibility(S7, base(d)).vetoed.map(v => v.id);

test('V1 vetoes fewer than 2 divergences', () => {
  // only the RSI divergence present → 1 < 2.
  assert.ok(vetoIds(makeD({ macdDiv: { regBull: false, regBear: false, hidBull: false, hidBear: false } })).includes('V1'));
  assert.ok(!vetoIds(makeD()).includes('V1'));
});

test('V2 vetoes no volume anomaly', () => {
  assert.ok(vetoIds(makeD({ volRatio: 1.1 })).includes('V2'));
});

test('a stacked, high-volume exhaustion is eligible with no vetoes', () => {
  const r = checkEligibility(S7, base(makeD()));
  assert.equal(r.eligible, true);
  assert.deepEqual(r.vetoed, []);
});

// ── geometry — fade with stop beyond the exhaustion extreme ───────
test('geometry stops beyond the exhaustion extreme and targets the mean', () => {
  const ctx = S7.prepare(base(makeD()), 'SHORT');
  const geo = s7Geometry(ctx, { atrMult: 1.0 });
  assert.ok(geo, 'geometry should build');
  assert.equal(geo.slSource, 'exhaustion-extreme');
  assert.ok(geo.sl > 122, 'stop sits beyond the 122 recent high');
  assert.equal(geo.tp2, 105, 'target is the POC mean');
  assert.ok(geo.tp2R >= MIN_REWARD_R, 'reward clears the 2.0R floor');
});

test('geometry refuses when no mean sits on the reversion side', () => {
  const d = makeD({ poc: { value: 130 }, bb: { mid: 131, upper: 135, lower: 128 }, e50: 132 });
  const ctx = S7.prepare(base(d), 'SHORT');
  assert.equal(s7Geometry(ctx, { atrMult: 1.0 }), null);
});

// ── scoring is telemetry only ─────────────────────────────────────
test('an eligible S7 signal is RETIRED (proven anti-edge) with divergence stack scored', () => {
  const r = evaluate(S7, base(makeD()), { score: true });
  assert.equal(r.eligible, true);
  assert.equal(r.state, 'RETIRED');
  assert.ok(r.buckets.divergenceStack > 0, 'the divergence stack scores');
  assert.ok(r.buckets.premDiscExtreme > 0, 'premium location scores');
});
