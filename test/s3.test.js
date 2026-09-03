// ══════════════════════════════════════════════════════════════════
// TEST · S3 range mean reversion — direction, vetoes, geometry
//
//   node --test test/
//
// Pins the parts of S3 that are structural and must not drift: direction
// resolves from WHICH boundary price presses (bollingerPctB, not a trend or
// a release), the five vetoes fire on the conditions they name, and the
// geometry places the stop BEYOND the boundary with a value target — the
// mirror of S2. The engine is exercised through synthetic `d` objects so a
// case is a single readable fixture rather than a market replay.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { checkEligibility, evaluate, INELIGIBLE, SIGNAL_MODEL } from '../src/scenarios/contract.js';
import { S3, S3_PARAMS } from '../src/scenarios/s3-range-mean-reversion.js';
import { s3Geometry, MIN_REWARD_R } from '../src/scenarios/s3-geometry.js';

// A `d` for a clean LONG fade at the lower boundary of a 100–110 range,
// price pressing the low at 100. Bars before the last sit inside [100,110];
// the final bar tags the low.
const makeD = (over = {}) => {
  const highs = Array(30).fill(110);
  const lows  = Array(30).fill(100);
  highs[29] = 101; lows[29] = 99.5;          // the boundary-testing bar
  return {
    price: 100, atr: 2,
    highs, lows,
    bollingerPctB: 0.02,                      // bottom of the envelope → LONG
    bb: { upper: 110, lower: 100, mid: 105 },
    adx: 15,                                  // ranging, not trending
    squeeze: { fired: false },
    bos: { bosBull: false, bosBear: false },
    poc: { value: 105 },                      // value magnet, mid-range
    stoch: { k: 12, d: 18, bullCross: true, bearCross: false, preBullCross: false, preBearCross: false },
    rsi: 22,
    pat: { p: 'HAMMER', dir: 'bull', w: 10, detail: 'Hammer' },
    vwap: { value: 104, upper1: 107, upper2: 109, lower1: 101, lower2: 99 },
    ...over,
  };
};

const base = (d) => ({
  d, cfg: { atrMult: 1.0 }, tf: '1h', regime: 'NORMAL',
  assetClass: 'crypto_perp', available: new Set(['klines', 'htfKlines']),
});

// ── wiring ────────────────────────────────────────────────────────
test('S3 is veto-only and trades both directions by default', () => {
  assert.equal(S3.signalModel, SIGNAL_MODEL.VETO_ONLY);
  assert.equal(S3.directions, null);
  assert.equal(S3.gates, null);
});

// ── direction from the boundary being tested ──────────────────────
test('direction comes from bollingerPctB: low band → LONG, high band → SHORT', () => {
  assert.equal(checkEligibility(S3, base(makeD())).dir, 'LONG');
  const shortD = makeD({ bollingerPctB: 0.98, bos: { bosBull: false, bosBear: false } });
  assert.equal(checkEligibility(S3, base(shortD)).dir, 'SHORT');
});

test('mid-range resolves no direction', () => {
  const r = checkEligibility(S3, base(makeD({ bollingerPctB: 0.5 })));
  assert.equal(r.eligible, false);
  assert.equal(r.reason, INELIGIBLE.NO_DIRECTION);
});

// ── vetoes ────────────────────────────────────────────────────────
const vetoIds = (d) => checkEligibility(S3, base(d)).vetoed.map(v => v.id);

test('V1 vetoes a trending market (adx above the max)', () => {
  assert.ok(vetoIds(makeD({ adx: 30 })).includes('V1'));
  assert.ok(!vetoIds(makeD({ adx: 20 })).includes('V1'));
});

test('V2 vetoes a fresh squeeze release (that is a breakout, not a reversion)', () => {
  assert.ok(vetoIds(makeD({ squeeze: { fired: true } })).includes('V2'));
});

test('V3 vetoes when structure broke against the fade', () => {
  // long fade + bearish BoS = the range floor gave way
  assert.ok(vetoIds(makeD({ bos: { bosBull: false, bosBear: true } })).includes('V3'));
  // a bullish BoS does not veto a long fade
  assert.ok(!vetoIds(makeD({ bos: { bosBull: true, bosBear: false } })).includes('V3'));
});

test('V4 vetoes a volatile regime', () => {
  const r = checkEligibility(S3, { ...base(makeD()), regime: 'CHAOS' });
  assert.ok(r.vetoed.map(v => v.id).includes('V4'));
});

test('V5 vetoes a range too shallow to revert', () => {
  // a range height below minRangeAtr × atr: flatten the prior bars near price
  const d = makeD({ atr: 2 });
  for (let i = 0; i < 29; i++) { d.highs[i] = 100.5; d.lows[i] = 100; }
  assert.ok(vetoIds(d).includes('V5'));
});

test('a clean setup is eligible with no vetoes', () => {
  const r = checkEligibility(S3, base(makeD()));
  assert.equal(r.eligible, true);
  assert.deepEqual(r.vetoed, []);
});

// ── geometry — the mirror of S2 ───────────────────────────────────
test('geometry places the stop beyond the boundary and targets value', () => {
  const ctx = S3.prepare(base(makeD()), 'LONG');
  const geo = s3Geometry(ctx, { atrMult: 1.0 });
  assert.ok(geo, 'geometry should build');
  assert.equal(geo.dir, 'LONG');
  assert.equal(geo.slSource, 'range-boundary');
  // stop below entry, beyond the tested low (99.5) by a 0.25-ATR buffer
  assert.ok(geo.sl < geo.entry, 'stop below entry for a long');
  assert.ok(geo.sl < 99.5, 'stop sits beyond the tested low');
  assert.equal(geo.tp2, 105, 'target is the POC value');
  assert.equal(geo.tp1, null, 'no partial on a reversion');
  assert.ok(geo.tp2R >= MIN_REWARD_R, 'reward clears the reversion floor');
});

test('geometry refuses a target not on the reversion side', () => {
  // POC below price on a long fade = nothing to revert toward; BB mid also
  // below → no valid target.
  const d = makeD({ poc: { value: 99 }, bb: { upper: 110, lower: 100, mid: 99.5 } });
  const ctx = S3.prepare(base(d), 'LONG');
  assert.equal(s3Geometry(ctx, { atrMult: 1.0 }), null);
});

test('geometry falls back to the BB mid when the POC is off-side', () => {
  // POC off-side (below), but BB mid (105) is a valid reversion target.
  const d = makeD({ poc: { value: 98 } });
  const ctx = S3.prepare(base(d), 'LONG');
  const geo = s3Geometry(ctx, { atrMult: 1.0 });
  assert.ok(geo, 'geometry should build off the BB-mid fallback');
  assert.equal(geo.tp2, 105);
});

// ── retired: eligible + scored, but never a tradeable state ───────
test('S3 is declared not tradeable (proven a negative edge)', () => {
  assert.equal(S3.tradeable, false);
});

test('an eligible S3 signal is RETIRED, not TRIGGERED, but still carries telemetry', () => {
  const r = evaluate(S3, base(makeD()), { score: true });
  assert.equal(r.eligible, true);
  assert.equal(r.state, 'RETIRED');           // proven loser — never trades
  assert.equal(r.gated, false);
  assert.equal(typeof r.score, 'number');     // score still computed as telemetry
  // the depth + oscillator + candle buckets should all have fired here
  assert.ok(r.buckets.stochTurn > 0);
  assert.ok(r.buckets.boundaryDepth > 0);
});
