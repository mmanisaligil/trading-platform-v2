// The rule for "a session was compared from open to close" (tools/stock-trial.js).

import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionsOf } from '../tools/stock-trial.js';

const MIN = 60_000, open = 1_798_641_000_000, close = open + 390 * MIN;
const round = (minute, more = {}) => ({ at: open + minute * MIN, state: 'RTH', session: '2026-12-30', open, close, unanswered: 0, different: 0, ...more });
const every = (step, from = 0, to = 390) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => round(from + i * step));

test('a session counts when no half hour went by without a comparison', () => {
  const whole = (log) => sessionsOf(log).map(s => s.whole);
  assert.deepEqual(whole(every(5, 2, 388)), [true]);
  assert.deepEqual(whole(every(30, 30, 360)), [true]);
  assert.deepEqual(whole(every(5, 31, 388)), [false], 'started late');
  assert.deepEqual(whole(every(5, 2, 355)), [false], 'stopped early');
  assert.deepEqual(whole([...every(5, 2, 100), ...every(5, 135, 388)]), [false], 'a gap in the middle');
  assert.deepEqual(whole(every(5, 2, 388).map((r, i) => (i > 20 && i < 30 ? { ...r, unanswered: 1 } : r))), [false], 'rounds without an answer');
  assert.deepEqual(sessionsOf([]), []);
});

test('differences are counted per session, and only in regular hours', () => {
  const log = [round(2, { different: 1 }), round(7, { different: 2 }), round(-60, { state: 'PRE', different: 9 }), round(5, { session: '2026-12-31', different: 0 })];
  assert.deepEqual(sessionsOf(log).map(s => [s.date, s.rounds, s.different]), [['2026-12-30', 2, 3], ['2026-12-31', 1, 0]]);
});
