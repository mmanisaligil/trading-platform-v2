// ══════════════════════════════════════════════════════════════════
// TEST · Watchdog board + verdict
//
// The deep view's verdict is the one sentence an operator reads. Pinned: a
// veto is only "passed" when the contract actually evaluated it, a signal off
// the book's timeframe or universe is never called a paper signal, and a
// parked scenario's eligibility never becomes one.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoard, focusOf, verdictOf, noSetupReasons, STAGE } from '../src/ui/watchdog/board.js';
import { INELIGIBLE } from '../src/scenarios/contract.js';

const vetoes = [{ id: 'V1', label: 'no squeeze release' }, { id: 'V2', label: 'break on no participation' }];
const S2 = { code: 'S2', status: 'paper', role: 'core', scenario: { label: 'Compression Breakout', vetoes } };
const S1 = { code: 'S1', status: 'paper', role: 'overlay', scenario: { label: 'Trend Continuation', vetoes } };
const S4 = { code: 'S4', status: 'parked', scenario: { label: 'Liquidity Sweep', vetoes } };
const geo = { dir: 'SHORT', entry: 100, sl: 104, tp2: 90, tp2R: 2.5, viable: true, zone: { anchor: 101 } };

const eligible = (dir = 'SHORT') => ({ eligible: true, reason: null, dir, vetoed: [], geo: { ...geo, dir }, score: 40, tiers: { t1Norm: 0.5, t2Norm: 0.2, t3Norm: 0.1 }, buckets: { a: 1 } });
const vetoed = (ids) => ({ eligible: false, reason: INELIGIBLE.VETOED, dir: 'LONG', vetoed: ids.map(id => ({ id, label: vetoes.find(v => v.id === id).label })), geo: null });
const ineligible = (reason, dir = null) => ({ eligible: false, reason, dir, vetoed: [], geo: null });

test('board: vetoes are passed/fired only when evaluated, not-reached otherwise', () => {
  const [a, b, c] = buildBoard([vetoed(['V2']), ineligible(INELIGIBLE.NO_DIRECTION), ineligible(INELIGIBLE.TIMEFRAME)], [S2, S1, S4]);
  assert.equal(a.stage, STAGE.EVALUATED);
  assert.deepEqual(a.vetoes.map(v => v.state), ['passed', 'fired']);
  assert.equal(b.stage, STAGE.NODIR);
  assert.ok(b.vetoes.every(v => v.state === 'not-reached'));
  assert.equal(c.stage, STAGE.NA);
});

test('board: direction-off is its own stage, and telemetry rides along only when scored', () => {
  const [a, b] = buildBoard([ineligible(INELIGIBLE.DIRECTION_OFF, 'SHORT'), eligible()], [S1, S2]);
  assert.equal(a.stage, STAGE.DIR_OFF);
  assert.equal(a.tiers, null);
  assert.deepEqual(b.tiers, { t1: 0.5, t2: 0.2, t3: 0.1 });
  assert.equal(b.geo.anchor, 101);
});

test('verdict: a paper signal only on the book timeframe AND universe', () => {
  const board = buildBoard([eligible(), vetoed(['V1'])], [S2, S1]);
  assert.equal(verdictOf(board, { tf: '4h', inBook: true, bookRuns: true }).kind, 'signal');
  assert.equal(verdictOf(board, { tf: '1h', inBook: true, bookRuns: true }).kind, 'untested');
  assert.equal(verdictOf(board, { tf: '4h', inBook: false, bookRuns: true }).kind, 'untested');
  assert.match(verdictOf(board, { tf: '1h', inBook: false, bookRuns: true }).headline, /1h is untested · pair is outside the book/);
});

test('verdict: parked-only eligibility is research, and nothing is none', () => {
  assert.equal(verdictOf(buildBoard([vetoed(['V1']), eligible('LONG')], [S2, S4]), { tf: '4h', inBook: true, bookRuns: true }).kind, 'research');
  assert.equal(verdictOf(buildBoard([vetoed(['V1']), ineligible(INELIGIBLE.NO_DIRECTION)], [S2, S1]), { tf: '4h', inBook: true, bookRuns: true }).kind, 'none');
});

test('focus prefers a paper signal over research, and noSetupReasons names fired vetoes', () => {
  const board = buildBoard([eligible('LONG'), eligible('SHORT'), vetoed(['V1', 'V2'])], [S4, S2, S1]);
  assert.equal(focusOf(board).code, 'S2');
  assert.deepEqual(noSetupReasons(board), ['S1: LONG resolved · vetoed (no squeeze release; break on no participation)']);
  assert.equal(focusOf(buildBoard([vetoed(['V1'])], [S2])), null);
});
