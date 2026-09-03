// ══════════════════════════════════════════════════════════════════
// TEST · S6 structure break & retest — the scenario-layer BoS primitive
//
//   node --test test/
//
// Pins S6's structural core: a swing broken with conviction and RETESTED
// resolves direction (the engine's bar-age-less BoS is bypassed — S6 detects
// its own bar-indexed break-retest from OHLC), the three vetoes fire on their
// conditions, and the geometry stops just beyond the flipped level toward a
// measured-move target.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { checkEligibility, evaluate, INELIGIBLE, SIGNAL_MODEL } from '../src/scenarios/contract.js';
import { S6, S6_PARAMS, detectBreakRetest } from '../src/scenarios/s6-break-retest.js';
import { s6Geometry, MIN_REWARD_R } from '../src/scenarios/s6-geometry.js';

// A bullish break & retest: a pivot high at 105 (index 16) is broken up at
// index 20 (close 107), price holds above, and the current bar retests 105
// from above (low 105.3, close 106). Consolidation floor ~100 → measured
// move target 110.
const makeD = (over = {}) => {
  const highs = [], lows = [], closes = [];
  for (let i = 0; i < 30; i++) { highs[i] = 103; lows[i] = 100; closes[i] = 101.5; }
  highs[16] = 105;                                  // the pivot high (resistance)
  closes[20] = 107; highs[20] = 107.5; lows[20] = 104;   // the break bar
  for (let i = 21; i < 30; i++) { closes[i] = 106; highs[i] = 107; lows[i] = 105.7; }  // hold above
  lows[29] = 105.3;                                 // the retest dips to the level
  const d = {
    price: 106, atr: 2,
    highs, lows, closes,
    volRatio: 2.0,
    fvg: { bullFVGs: [{ dir: 'bull', top: 106, bottom: 105.2, midpoint: 105.6, age: 3, mitigated: false }],
           bearFVGs: [], nearest: null, priceInFVG: false, all: [] },
    premDisc: { equilibrium: 103, inDiscount: false, inPremium: true, distFromEQ: 3 },
    absorption: { absorptionBull: true, absorptionBear: false, ratio: 2, bars: 1 },
  };
  return { ...d, ...over };
};

const base = (d) => ({
  d, cfg: { atrMult: 1.0 }, tf: '1h', regime: 'NORMAL',
  assetClass: 'crypto_perp', available: new Set(['klines', 'htfKlines']),
});

// ── wiring ────────────────────────────────────────────────────────
test('S6 is veto-only, both directions, PARKED (positive-leaning on 4h, not confirmed)', () => {
  assert.equal(S6.signalModel, SIGNAL_MODEL.VETO_ONLY);
  assert.equal(S6.directions, null);
  assert.equal(S6.gates, null);
  assert.equal(S6.tradeable, false);   // 4h +0.074 (CI touches zero), 1h negative
});

// ── the scenario-layer break-retest primitive ────────────────────
test('a broken-and-retested swing high resolves LONG', () => {
  const br = detectBreakRetest(makeD());
  assert.ok(br, 'a break-retest should be detected');
  assert.equal(br.dir, 'LONG');
  assert.equal(br.level, 105);
  assert.ok(br.ageBars <= S6_PARAMS.maxBreakBars);
  assert.equal(checkEligibility(S6, base(makeD())).dir, 'LONG');
});

test('no break-retest resolves no direction', () => {
  // flat series: no pivot is broken.
  const flat = { price: 101.5, atr: 2, volRatio: 2,
    highs: Array(30).fill(103), lows: Array(30).fill(100), closes: Array(30).fill(101.5) };
  const r = checkEligibility(S6, base(flat));
  assert.equal(r.eligible, false);
  assert.equal(r.reason, INELIGIBLE.NO_DIRECTION);
});

// ── vetoes ────────────────────────────────────────────────────────
const vetoIds = (d) => checkEligibility(S6, base(d)).vetoed.map(v => v.id);

test('V2 vetoes a retest that already failed once', () => {
  // drop a post-break close back below the level → the flip did not hold.
  const d = makeD();
  d.closes[24] = 104;                              // closed back below 105
  assert.ok(vetoIds(d).includes('V2'));
});

test('V3 vetoes a break on no volume', () => {
  assert.ok(vetoIds(makeD({ volRatio: 1.1 })).includes('V3'));
  assert.ok(!vetoIds(makeD({ volRatio: 1.8 })).includes('V3'));
});

test('a clean, high-volume break-retest is eligible with no vetoes', () => {
  const r = checkEligibility(S6, base(makeD()));
  assert.equal(r.eligible, true);
  assert.deepEqual(r.vetoed, []);
});

// ── geometry — best-in-set: stop just beyond the flipped level ────
test('geometry stops just beyond the flipped level toward a measured move', () => {
  const ctx = S6.prepare(base(makeD()), 'LONG');
  const geo = s6Geometry(ctx, { atrMult: 1.0 });
  assert.ok(geo, 'geometry should build');
  assert.equal(geo.slSource, 'flipped-level');
  assert.ok(geo.sl < 105 && geo.sl > 104, 'stop sits just below the flipped 105 level');
  assert.equal(geo.tp2, 110, 'target is the measured move (level + range height)');
  assert.ok(geo.tp2R >= MIN_REWARD_R);
});

// ── scoring is telemetry only ─────────────────────────────────────
test('an eligible S6 signal is RETIRED (parked) with break quality scored', () => {
  const r = evaluate(S6, base(makeD()), { score: true });
  assert.equal(r.eligible, true);
  assert.equal(r.state, 'RETIRED');   // parked — measurable, not live
  assert.ok(r.buckets.breakConviction > 0, 'break conviction scores');
});
