// ══════════════════════════════════════════════════════════════════
// TEST · what the Stock Watchdog says about a day
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionStats, SLOT_MS } from '../src/stocks/strategies.js';
import { dayUntil } from '../src/stocks/days.js';
import { VERDICTS } from '../src/stocks/verdicts.js';
import { candidateViews, coverage, dayLevels, lastPrice, watchAnswer } from '../src/ui/stocks/watch-view.js';
import { candlesSvg, slotAt } from '../src/ui/charts/session-candles.js';

const OPEN = Date.UTC(2024, 6, 10, 13, 30);
function session(bars = {}, over = {}) {
  const day = { date: '2024-07-10', open: OPEN, n: 78, o: [], h: [], l: [], c: [], v: [] };
  for (let i = 0; i < 78; i++) { const [o, h, l, c, v = 1000] = bars[i] ?? [100, 100.1, 99.9, 100]; day.o.push(o); day.h.push(h); day.l.push(l); day.c.push(c); day.v.push(v); }
  Object.assign(day, { prevClose: 100, prevHigh: 101.5, prevLow: 98.5, atr: 3, volMean: Array.from({ length: 78 }, (_, i) => (i + 1) * 500) }, over);
  day.stats = sessionStats(day);
  return day;
}
const BREAKOUT = { 0: [100, 100.8, 99.4, 100], 4: [100, 101.2, 100, 101] };
const at = (day, slots) => dayUntil(day, OPEN + slots * SLOT_MS);
const states = (day, slots = 78) => candidateViews(at(day, slots), at(session(), slots)).map(v => v.state);
const failed = { E1: { status: 'failed', text: 'Failed its test.' }, E2: { status: 'failed', text: 'Failed its test.' }, E3: { status: 'failed', text: 'Failed its test.' } };

test('a candidate waits, then is a setup, or its window closes', () => {
  assert.deepEqual(states(session(BREAKOUT), 4), ['waiting', 'waiting', 'waiting']);
  assert.deepEqual(states(session(BREAKOUT), 5), ['setup', 'waiting', 'waiting']);
  assert.deepEqual(states(session(BREAKOUT), 6), ['setup', 'waiting', 'over'], 'E3 is decided at 30 minutes');
  assert.deepEqual(states(session(), 23), ['waiting', 'waiting', 'over']);
  assert.deepEqual(states(session(), 24), ['over', 'waiting', 'over'], 'E1 ends at 120 minutes');
  assert.equal(states(session(), 53)[1], 'waiting');
  assert.equal(states(session(), 54)[1], 'over', 'E2 ends 120 minutes before the close');
});

test('a setup shows every rule with its number, and its levels', () => {
  const [e1] = candidateViews(at(session(BREAKOUT), 5), at(session(), 5));
  assert.deepEqual(e1.rules.map(r => r.ok), [true, true, true]);
  assert.deepEqual(e1.levels, { risk: 101 - 99.4, tp1: 101 + (101 - 99.4), tp2: 101 + 2 * (101 - 99.4) });
  assert.equal(e1.at, OPEN + 5 * SLOT_MS);
  const quiet = candidateViews(at(session(BREAKOUT, { volMean: Array(78).fill(1e6) }), 5), null)[0];
  assert.equal(quiet.state, 'vetoed');
  assert.deepEqual(quiet.rules.filter(r => !r.ok).map(r => r.id), ['volume']);
});

test('the answer never calls an unproven setup a signal', () => {
  const setup = candidateViews(at(session(BREAKOUT), 5), at(session(), 5));
  const a = watchAnswer('NVDA', setup, failed, true);
  assert.equal(a.kind, 'refused');
  assert.match(a.head, /not a signal/);
  assert.equal(a.detail, 'Failed its test.');
  const paper = watchAnswer('NVDA', setup, { ...failed, E1: { status: 'paper', text: '' } }, true);
  assert.equal(paper.kind, 'signal');
  assert.match(watchAnswer('NVDA', candidateViews(at(session(), 3), at(session(), 3)), failed, true).head, /no setup yet/);
  assert.doesNotMatch(watchAnswer('NVDA', candidateViews(session(), session()), failed, false).head, /yet/);
});

test('every candidate has a dated verdict with words', () => {
  assert.deepEqual(Object.keys(VERDICTS), ['E1', 'E2', 'E3']);
  for (const v of Object.values(VERDICTS)) { assert.ok(['untested', 'failed', 'paper'].includes(v.status)); assert.ok(v.text.length > 5); }
});

test('levels: highest first, the opening range only once it exists', () => {
  assert.deepEqual(dayLevels(at(session(BREAKOUT), 5)).map(l => l.id).sort(), ['prev-close', 'prev-high', 'prev-low', 'range-high', 'range-low', 'vwap']);
  const early = dayLevels(at(session(BREAKOUT), 2));
  assert.ok(!early.some(l => l.id.startsWith('range')));
  assert.deepEqual(early.map(l => l.price), early.map(l => l.price).sort((a, b) => b - a));
  assert.ok(Number.isNaN(lastPrice(at(session(), 0))));
});

test('the chart draws missing bars as gaps, never as NaN', () => {
  const day = at(session({ 3: [NaN, NaN, NaN, NaN, 0], ...BREAKOUT }), 10);
  const svg = String(candlesSvg(day, { width: 800, height: 360, levels: dayLevels(day), plan: { stop: 99.4, tp1: 102.6, tp2: 104.2 }, label: 'x"y' }));
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
  assert.equal(svg.match(/class="sc-(up|down)"/g).length, 9);
  assert.match(svg, /x&quot;y/);
  assert.deepEqual([slotAt(8, 800, 78), slotAt(735, 800, 78), slotAt(790, 800, 78), slotAt(2, 800, 78)], [0, 77, -1, -1]);
});

test('missing bars are never read as "no setup"', () => {
  const holes = Object.fromEntries([3, 6, 9, 12, 15, 18, 21, 24].map(i => [i, [NaN, NaN, NaN, NaN, 0]]));
  const day = at(session(holes), 30), views = candidateViews(day, at(session(), 30));
  assert.deepEqual(views.map(v => v.state), ['thin', 'thin', 'thin']);
  const a = watchAnswer('IBM', views, failed, true, coverage(day));
  assert.match(a.head, /can't be judged/);
  assert.match(a.detail, /22 of the 30 bars/);
  assert.deepEqual(candidateViews(at(session(), 30), null).map(v => v.state), ['over', 'thin', 'over'], 'E2 needs SPY');
});
