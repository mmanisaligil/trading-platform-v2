// ══════════════════════════════════════════════════════════════════
// TEST · S5 positioning unwind — funding direction, null-hard-fail, geometry
//
//   node --test test/
//
// Pins S5's structural core: direction is the crowd inverted (from funding
// sign), a NULL funding hard-fails to no signal (the doc's note #2 — the one
// scenario that must not degrade on missing data), the vetoes fire on their
// conditions, and the geometry fades with a stop beyond the crowd's extreme
// toward the mean. Funding is supplied via base.funding (it lives outside
// analyze()); everything else is a synthetic `d`.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { checkEligibility, evaluate, INELIGIBLE, SIGNAL_MODEL } from '../src/scenarios/contract.js';
import { S5, S5_PARAMS } from '../src/scenarios/s5-positioning-unwind.js';
import { s5Geometry, MIN_REWARD_R } from '../src/scenarios/s5-geometry.js';

// Crowded LONGS (positive funding) near the top of a 100–112 range, price
// 110. The mean (POC 104) sits below — the SHORT fade's target.
const makeD = (over = {}) => {
  const highs = Array(25).fill(111);
  const lows  = Array(25).fill(100);
  highs[24] = 112; lows[24] = 109;
  return {
    price: 110, atr: 2,
    highs, lows,
    adx: 18, bullEMA: false, bearEMA: false,
    rsi: 78,
    poc: { value: 104 }, bb: { mid: 105, upper: 112, lower: 98 }, e50: 106,
    bollingerPctB: 0.95,
    cvd: { cvd: -3, cvdDir: 'down', cvdDivBull: false, cvdDivBear: true },
    ...over,
  };
};

const base = (d, funding = 0.0006) => ({
  d, cfg: { atrMult: 1.0 }, tf: '4h', regime: 'NORMAL', funding,
  assetClass: 'crypto_perp', available: new Set(['klines', 'htfKlines']),
});

// ── wiring ────────────────────────────────────────────────────────
test('S5 is veto-only, both directions, PARKED (untestable in full), perps-only', () => {
  assert.equal(S5.signalModel, SIGNAL_MODEL.VETO_ONLY);
  assert.equal(S5.directions, null);
  assert.equal(S5.gates, null);
  // Parked: only the funding subset is backtestable and it shows no edge
  // (docs/S5-FINDINGS.md). Real evaluation is live/forward.
  assert.equal(S5.tradeable, false);
  assert.deepEqual(S5.assetClasses, ['crypto_perp']);
});

// ── direction is the crowd, inverted ──────────────────────────────
test('positive funding (crowded longs) fades SHORT; negative fades LONG', () => {
  assert.equal(checkEligibility(S5, base(makeD(), 0.0006)).dir, 'SHORT');
  assert.equal(checkEligibility(S5, base(makeD(), -0.0006)).dir, 'LONG');
});

// ── null must DISABLE (the doc's note #2) ─────────────────────────
test('null funding hard-fails to no direction — not a degraded signal', () => {
  const r = checkEligibility(S5, base(makeD(), null));
  assert.equal(r.eligible, false);
  assert.equal(r.reason, INELIGIBLE.NO_DIRECTION);
});

// ── vetoes ────────────────────────────────────────────────────────
const vetoIds = (d, f) => checkEligibility(S5, base(d, f)).vetoed.map(v => v.id);

test('V1 vetoes funding that is not extreme', () => {
  assert.ok(vetoIds(makeD(), 0.0002).includes('V1'));       // 0.02% < 0.04%
  assert.ok(!vetoIds(makeD(), 0.0006).includes('V1'));
});

test('V2 vetoes fading into a strong trend in the crowd’s favour', () => {
  // crowded longs (SHORT fade) + strong uptrend (adx>25, bullEMA) = run-over risk
  assert.ok(vetoIds(makeD({ adx: 30, bullEMA: true }), 0.0006).includes('V2'));
  assert.ok(!vetoIds(makeD({ adx: 30, bullEMA: false }), 0.0006).includes('V2'));
});

test('a crowded, non-trending setup is eligible with no vetoes', () => {
  const r = checkEligibility(S5, base(makeD(), 0.0006));
  assert.equal(r.eligible, true);
  assert.deepEqual(r.vetoed, []);
});

// ── geometry — fade with stop beyond the crowd's extreme ──────────
test('geometry stops beyond the crowd extreme and targets the mean', () => {
  const ctx = S5.prepare(base(makeD(), 0.0006), 'SHORT');
  const geo = s5Geometry(ctx, { atrMult: 1.0 });
  assert.ok(geo, 'geometry should build');
  assert.equal(geo.slSource, 'crowd-extreme');
  assert.ok(geo.sl > 112, 'stop sits beyond the 112 recent high');
  assert.equal(geo.tp2, 104, 'target is the POC mean');
  assert.ok(geo.tp2R >= MIN_REWARD_R, 'reward clears the 2.0R floor');
});

test('geometry refuses when no mean sits on the reversion side', () => {
  // all value candidates above price on a SHORT fade → no target below.
  const d = makeD({ poc: { value: 120 }, bb: { mid: 121, upper: 125, lower: 118 }, e50: 122 });
  const ctx = S5.prepare(base(d, 0.0006), 'SHORT');
  assert.equal(s5Geometry(ctx, { atrMult: 1.0 }), null);
});

// ── scoring is telemetry only ─────────────────────────────────────
test('an eligible S5 signal is RETIRED (parked) with funding as a scored driver', () => {
  const r = evaluate(S5, base(makeD(), 0.0012), { score: true });
  assert.equal(r.eligible, true);
  assert.equal(r.state, 'RETIRED');           // parked — measurable, not live
  assert.ok(r.buckets.fundingMagnitude > 0, 'funding scores as a primary bucket');
});
