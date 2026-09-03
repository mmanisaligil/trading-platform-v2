// ══════════════════════════════════════════════════════════════════
// TEST · S9 funding-carry simulator — the state machine
//
//   node --test test/
//
// S9 is not a contract scenario (no `d`, no geometry), so it is tested at its
// simulator: enter on elevated funding, accrue |funding| while favourable,
// exit on decay OR sign-flip WITHOUT accruing the adverse settlement, one
// round-trip cost per episode.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';

import { simulateCarry, summarizeCarry } from '../tools/harness/carry.js';

const rows = (rates) => rates.map((r, i) => ({ fundingTime: i * 8 * 3600_000, fundingRate: r }));
const opts = { enterAbs: 0.0003, exitAbs: 0.0001, cost: 0.0010 };
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('enters on elevated funding, accrues, exits on decay with one cost', () => {
  const { perPeriod, episodes } = simulateCarry(rows([0.0001, 0.0005, 0.0005, 0.0005, 0.00005]), opts);
  assert.equal(episodes.length, 1);
  assert.equal(episodes[0].holdN, 3);                       // accrued 3 favourable settlements
  assert.ok(near(episodes[0].gross, 0.0015), 'gross = 3 × 0.0005');
  assert.ok(near(episodes[0].net, 0.0005), 'net = gross − cost');
  assert.ok(near(perPeriod.reduce((a, b) => a + b, 0), 0.0005), 'perPeriod sums to net');
});

test('exits on a sign flip WITHOUT accruing the adverse settlement', () => {
  const { episodes } = simulateCarry(rows([0.0005, 0.0005, -0.0005]), opts);
  assert.equal(episodes.length, 1);
  assert.equal(episodes[0].holdN, 2);                       // the −0.0005 is NOT collected
  assert.ok(near(episodes[0].gross, 0.0010));
});

test('receives on the negative-funding side too (long perp collects)', () => {
  // shorts crowded (funding < 0): hold long perp, receive |funding|.
  const { episodes } = simulateCarry(rows([-0.0005, -0.0005, -0.00005]), opts);
  assert.equal(episodes.length, 1);
  assert.equal(episodes[0].holdN, 2);
  assert.ok(near(episodes[0].gross, 0.0010));
});

test('summary reports annualized return, Sharpe, deployment', () => {
  // a long steady positive-funding stretch → deployed most of the time.
  const { perPeriod, episodes } = simulateCarry(rows(Array(300).fill(0.0005)), opts);
  const s = summarizeCarry(perPeriod, episodes);
  assert.ok(s.annualReturnPct > 0, 'positive annualized carry');
  assert.ok(s.sharpe > 0, 'positive Sharpe');
  assert.ok(s.deployedPct > 90, 'deployed almost the whole time on steady funding');
});
