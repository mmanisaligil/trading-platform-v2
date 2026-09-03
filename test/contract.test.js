// ══════════════════════════════════════════════════════════════════
// TEST · scenario contract — signal model & traded directions
//
//   node --test test/
//
// Covers the two capabilities added when S1 was decided veto-only,
// LONG-only (docs/S1-SCORING-DECISION.md): the `signalModel` /
// `directions` declarations, their validation, and the eligibility /
// scoring behaviour they produce. The invariant under test is that a
// veto-only scenario triggers on eligibility ALONE and can never carry a
// gate, and that an off-direction signal is refused before any scoring.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildScenario, checkEligibility, scoreScenario, evaluate,
  INELIGIBLE, SIGNAL_MODEL,
} from '../src/scenarios/contract.js';

// A minimal scenario factory. Direction is whatever base.dir says, one
// veto reads base.veto, and a single T1/T2/T3 bucket each keeps the
// contract's derived-denominator machinery happy.
const make = (over = {}) => buildScenario({
  id: 'test-scn',
  label: 'Test',
  timeframes: ['1h', '4h'],
  assetClasses: ['crypto_perp'],
  requires: [],
  resolveDirection: (base) => base.dir ?? null,
  prepare: (base) => ({ ...base }),
  vetoes: [{ id: 'V1', label: 'flagged', test: (c) => c.veto === true }],
  buckets: [
    { id: 'b1', tier: 1, max: 10, sign: 'positive-only', score: () => 10 },
    { id: 'b2', tier: 2, max: 10, sign: 'positive-only', score: () => 5 },
    { id: 'b3', tier: 3, max: 10, sign: 'positive-only', score: () => 0 },
  ],
  ...over,
});

const baseFor = (dir, veto = false) => ({
  d: {}, cfg: {}, tf: '4h', dir, veto, assetClass: 'crypto_perp', available: new Set(),
});

// ── signalModel: default ──────────────────────────────────────────
test('signalModel defaults to score-gated', () => {
  assert.equal(make().signalModel, SIGNAL_MODEL.SCORE_GATED);
});

test('score-gated with no gates stays UNCALIBRATED', () => {
  const scn = make();
  const el = checkEligibility(scn, baseFor('LONG'));
  assert.equal(el.eligible, true);
  assert.equal(scoreScenario(scn, el.ctx).state, 'UNCALIBRATED');
});

// ── signalModel: veto-only ────────────────────────────────────────
test('veto-only triggers on eligibility alone, score is telemetry', () => {
  const scn = make({ signalModel: 'veto-only' });
  const r = evaluate(scn, baseFor('LONG'), { score: true });
  assert.equal(r.eligible, true);
  assert.equal(r.state, 'TRIGGERED');
  assert.equal(r.gated, true);
  assert.equal(r.gateValue, null);
  assert.ok(typeof r.score === 'number');   // still computed
});

test('veto-only respects a firing veto — no trigger when ineligible', () => {
  const scn = make({ signalModel: 'veto-only' });
  const r = evaluate(scn, baseFor('LONG', /*veto*/ true), { score: true });
  assert.equal(r.eligible, false);
  assert.equal(r.reason, INELIGIBLE.VETOED);
  assert.equal(r.state, undefined);         // scoring never ran
});

test('veto-only with gates is rejected at build time', () => {
  assert.throws(
    () => make({ signalModel: 'veto-only', gates: { '1h': 30, '4h': 30 } }),
    /must not declare gates/,
  );
});

test('an unknown signalModel is rejected at build time', () => {
  assert.throws(() => make({ signalModel: 'sometimes' }), /signalModel must be one of/);
});

// ── directions allowlist ──────────────────────────────────────────
test('no directions declared trades both sides', () => {
  const scn = make();
  assert.equal(checkEligibility(scn, baseFor('LONG')).eligible, true);
  assert.equal(checkEligibility(scn, baseFor('SHORT')).eligible, true);
});

test('directions:[LONG] makes a resolved SHORT ineligible with its own reason', () => {
  const scn = make({ directions: ['LONG'] });
  const long = checkEligibility(scn, baseFor('LONG'));
  const short = checkEligibility(scn, baseFor('SHORT'));
  assert.equal(long.eligible, true);
  assert.equal(short.eligible, false);
  assert.equal(short.reason, INELIGIBLE.DIRECTION_OFF);
  assert.equal(short.dir, 'SHORT');         // direction WAS resolved, just not traded
});

test('direction gate fires before vetoes (off-direction never scores)', () => {
  const scn = make({ directions: ['LONG'] });
  // SHORT + veto set: the direction refusal should win, and no veto work runs.
  const r = checkEligibility(scn, baseFor('SHORT', /*veto*/ true));
  assert.equal(r.reason, INELIGIBLE.DIRECTION_OFF);
  assert.deepEqual(r.vetoed, []);
});

test('a bad directions declaration is rejected at build time', () => {
  assert.throws(() => make({ directions: ['UP'] }), /directions entries must be/);
  assert.throws(() => make({ directions: [] }), /non-empty array/);
});

// ── tradeable flag (retirement) ───────────────────────────────────
test('tradeable defaults to true', () => {
  assert.equal(make().tradeable, true);
});

test('a not-tradeable veto-only scenario reports RETIRED, not TRIGGERED', () => {
  const scn = make({ signalModel: 'veto-only', tradeable: false });
  const r = evaluate(scn, baseFor('LONG'), { score: true });
  assert.equal(r.eligible, true);            // eligibility + geometry still compute
  assert.equal(r.state, 'RETIRED');          // …but it never claims a tradeable state
  assert.equal(r.gated, false);
  assert.ok(typeof r.score === 'number');    // score still there as telemetry
});

test('a non-boolean tradeable is rejected at build time', () => {
  assert.throws(() => make({ tradeable: 'no' }), /tradeable, if declared, must be a boolean/);
});

test('S3 is declared retired (not tradeable)', async () => {
  const { S3 } = await import('../src/scenarios/s3-range-mean-reversion.js');
  assert.equal(S3.tradeable, false);
  assert.equal(S3.signalModel, SIGNAL_MODEL.VETO_ONLY);
});

// ── S1 itself is wired the way the decision says ──────────────────
test('S1 is declared veto-only and LONG-only', async () => {
  const { S1 } = await import('../src/scenarios/s1-trend-continuation.js');
  assert.equal(S1.signalModel, SIGNAL_MODEL.VETO_ONLY);
  assert.deepEqual(S1.directions, ['LONG']);
  assert.equal(S1.gates, null);
});
