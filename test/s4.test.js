// ══════════════════════════════════════════════════════════════════
// TEST · S4 liquidity sweep reversal — sweep detection, vetoes, geometry
//
//   node --test test/
//
// Pins the structural core of S4: direction resolves from WHICH pool was
// swept-and-reclaimed (not a trend, a release, or a boundary), the two
// vetoes fire on the conditions they name, and the geometry places the stop
// just beyond the sweep WICK with an opposite-pool target — the tight-stop /
// far-target shape that makes S4 the best-in-set geometry. The engine is
// exercised through synthetic `d` objects.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { checkEligibility, evaluate, INELIGIBLE, SIGNAL_MODEL } from '../src/scenarios/contract.js';
import { S4, S4_PARAMS, detectSweepReclaim } from '../src/scenarios/s4-liquidity-sweep.js';
import { s4Geometry, MIN_REWARD_R } from '../src/scenarios/s4-geometry.js';

// A LONG sweep-and-reclaim: support at 100 is wicked to `sweepLow` on a recent
// bar, price closes back above at 101. Resistance at 110 is the far pool.
const makeD = (over = {}) => {
  const { sweepLow = 98, ...rest } = over;
  const highs = Array(30).fill(105);
  const lows  = Array(30).fill(101);
  highs[28] = 101; lows[28] = sweepLow;        // the sweep wick (within reclaimBars)
  highs[29] = 102; lows[29] = 100.5;           // the reclaim bar
  return {
    price: 101, atr: 2,
    highs, lows,
    sr: { sup: [{ price: 100, strength: 3 }], res: [{ price: 110, strength: 2 }] },
    volRatio: 2.0,
    choch: { chochBull: true, chochBear: false, chochPrice: 100 },
    absorption: { absorptionBull: true, absorptionBear: false, ratio: 2, bars: 1 },
    cvd: { cvd: 5, cvdDir: 'up', cvdDivBull: true, cvdDivBear: false },
    fvg: { bullFVGs: [{ dir: 'bull', top: 101.5, bottom: 100.2, midpoint: 100.85, age: 2, mitigated: false }],
           bearFVGs: [], nearest: null, priceInFVG: false, all: [] },
    ...rest,
  };
};

// A SHORT sweep: resistance at 100 wicked to 102, price closes back below at 99.
const makeShortD = (over = {}) => {
  const highs = Array(30).fill(99);
  const lows  = Array(30).fill(95);
  highs[28] = 102; lows[28] = 98;              // sweep above resistance
  highs[29] = 99.5; lows[29] = 98;             // reclaim below
  return {
    price: 99, atr: 2,
    highs, lows,
    sr: { sup: [{ price: 90, strength: 2 }], res: [{ price: 100, strength: 3 }] },
    volRatio: 2.0,
    choch: { chochBull: false, chochBear: true, chochPrice: 100 },
    absorption: { absorptionBull: false, absorptionBear: true, ratio: 2, bars: 1 },
    cvd: { cvd: -5, cvdDir: 'down', cvdDivBull: false, cvdDivBear: true },
    fvg: { bullFVGs: [], bearFVGs: [{ dir: 'bear', top: 99.8, bottom: 98.5, midpoint: 99.15, age: 1, mitigated: false }],
           nearest: null, priceInFVG: false, all: [] },
    ...over,
  };
};

const base = (d) => ({
  d, cfg: { atrMult: 1.0 }, tf: '15m', regime: 'NORMAL',
  assetClass: 'crypto_perp', available: new Set(['klines', 'htfKlines']),
});

// ── wiring ────────────────────────────────────────────────────────
test('S4 is veto-only, both directions, and PARKED (not tradeable)', () => {
  assert.equal(S4.signalModel, SIGNAL_MODEL.VETO_ONLY);
  assert.equal(S4.directions, null);
  assert.equal(S4.gates, null);
  // Parked: no gate clears the tradeable bar (docs/S4-FINDINGS.md). Distinct
  // from S3's retirement in intent, identical in effect — no live signals.
  assert.equal(S4.tradeable, false);
});

// ── direction from which pool was swept ───────────────────────────
test('a swept-and-reclaimed support resolves LONG', () => {
  assert.equal(checkEligibility(S4, base(makeD())).dir, 'LONG');
});

test('a swept-and-reclaimed resistance resolves SHORT', () => {
  assert.equal(checkEligibility(S4, base(makeShortD())).dir, 'SHORT');
});

test('no wick beyond any level resolves no direction', () => {
  // sweepLow 100.5 never dips below the 100 support: no sweep, no signal.
  const r = checkEligibility(S4, base(makeD({ sweepLow: 100.5 })));
  assert.equal(r.eligible, false);
  assert.equal(r.reason, INELIGIBLE.NO_DIRECTION);
});

test('a reclaim that does not clear the level is not a reclaim', () => {
  // price exactly at the level = zero reclaim margin < minReclaimAtr.
  assert.equal(detectSweepReclaim(makeD({ price: 100 })), null);
});

// ── vetoes ────────────────────────────────────────────────────────
const vetoIds = (d) => checkEligibility(S4, base(d)).vetoed.map(v => v.id);

test('V1 vetoes a sweep on no volume', () => {
  assert.ok(vetoIds(makeD({ volRatio: 1.2 })).includes('V1'));
  assert.ok(!vetoIds(makeD({ volRatio: 1.8 })).includes('V1'));
});

test('V2 vetoes a sweep too deep to be a grab', () => {
  // sweepLow 94 → depth (100-94)/2 = 3.0 ATR > maxSweepAtr (1.5).
  assert.ok(vetoIds(makeD({ sweepLow: 94 })).includes('V2'));
  assert.ok(!vetoIds(makeD({ sweepLow: 98 })).includes('V2'));
});

test('a clean sweep reclaim is eligible with no vetoes', () => {
  const r = checkEligibility(S4, base(makeD()));
  assert.equal(r.eligible, true);
  assert.deepEqual(r.vetoed, []);
});

// ── geometry — tight stop past the wick, far opposite-pool target ─
test('geometry stops just beyond the sweep wick and targets the opposite pool', () => {
  const ctx = S4.prepare(base(makeD()), 'LONG');
  const geo = s4Geometry(ctx, { atrMult: 1.0 });
  assert.ok(geo, 'geometry should build');
  assert.equal(geo.slSource, 'sweep-wick');
  assert.ok(geo.sl < 98, 'stop sits beyond the 98 sweep low');
  assert.equal(geo.tp2, 110, 'target is the opposite resistance pool');
  assert.equal(geo.tp1, null);
  assert.ok(geo.tp2R >= MIN_REWARD_R, 'reward clears the floor');
});

test('geometry refuses when there is no opposite-pool target on side', () => {
  // remove the resistance and flatten the highs so no target exists above.
  const d = makeD({ sr: { sup: [{ price: 100, strength: 3 }], res: [] } });
  for (let i = 0; i < 30; i++) d.highs[i] = Math.min(d.highs[i], 101);
  const ctx = S4.prepare(base(d), 'LONG');
  assert.equal(s4Geometry(ctx, { atrMult: 1.0 }), null);
});

// ── parked: eligible + scored, but RETIRED state (no live signal) ─
test('an eligible S4 signal is RETIRED (parked), with score telemetry intact', () => {
  const r = evaluate(S4, base(makeD()), { score: true });
  assert.equal(r.eligible, true);
  assert.equal(r.state, 'RETIRED');           // parked — measurable, not live
  assert.equal(r.gated, false);
  assert.equal(typeof r.score, 'number');
  assert.ok(r.buckets.absorptionAtLevel > 0, 'the absorption bucket fired');
  assert.ok(r.buckets.chochConfirm > 0);
});
