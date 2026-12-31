// TEST · the Research screen: the recorder's status in words, and the map's results as they were judged.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { recorderView, SILENT_MS, LATE_MS, KEEP_FREE } from '../src/ui/research/recorder-model.js';
import { GROUPS, pick, summary, mapSentence, rowView, num } from '../src/ui/research/map-model.js';

const file = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const NOW = Date.UTC(2027, 0, 1, 12);
const feed = (name, more = {}) => ({ feed: name, state: 'watching', messages: 5, last_message: NOW, late: 0, thrifty: false, connections: 1, last_gap: null, ...more });
const status = (more = {}) => ({ process: 1, since: NOW - 3_600_000, now: NOW, stopped: null, feeds: [feed('liquidations'), feed('book1'), feed('iex')], bytes_today: 5e8, free: 400e9, contracts: ['BTCUSDT'], thinned: false, ...more });
const says = (data, now = NOW, error = null) => { const v = recorderView({ data, error }, now); return [v.kind, v.head, v.live]; };

test('the recorder is called recording only while it says so itself', () => {
  assert.deepEqual(says(status()), ['ok', 'RECORDING', true]);
  assert.deepEqual(says(status(), NOW + SILENT_MS), ['ok', 'RECORDING', true]);
  assert.deepEqual(says(status(), NOW + SILENT_MS + 1), ['error', 'NOT RECORDING', false]);
  // The file can't be read any more: the last word counts until it is too old.
  assert.deepEqual(says(status(), NOW + 1000, 'missing'), ['ok', 'RECORDING', true]);
  assert.deepEqual(says(status({ stopped: 'asked to stop' })), ['error', 'NOT RECORDING', false]);
  assert.match(recorderView({ data: status({ stopped: 'asked to stop' }) }, NOW).detail, /asked to stop/);
  assert.deepEqual(says(null), ['loading', 'READING THE RECORDER STATUS', false]);
  for (const bad of [null, {}, { feeds: 1, now: NOW }, { feeds: [] }]) assert.deepEqual(says(bad, NOW, 'no file'), ['error', 'RECORDER STATUS UNKNOWN', false]);
});

test('a gap, a late feed and a full disk are named, a planned rest is no fault', () => {
  const gap = { gap_since: NOW - 60_000, why: 'the connection broke', last_trouble: 'no route' };
  const one = recorderView({ data: status({ feeds: [feed('liquidations'), feed('book3', { state: gap })] }) }, NOW);
  assert.deepEqual([one.kind, one.head, one.detail, one.good], ['stale', 'RECORDING WITH A GAP', 'Order books, group 3', 1]);
  assert.match(one.feeds[1].note, /11:59 UTC: no route/);
  assert.deepEqual(says(status({ feeds: [feed('book1', { state: gap })] })), ['error', 'NOTHING IS RECORDED', true]);
  assert.deepEqual(says(status({ feeds: [feed('book1', { late: LATE_MS + 1 }), feed('book2')] })), ['stale', 'RECORDING, BUT LATE', true]);
  assert.deepEqual(says(status({ free: 60e9 })), ['stale', 'RECORDING, DISK NEARLY FULL', true]);
  const rest = recorderView({ data: status({ feeds: [feed('liquidations'), feed('iex', { state: 'the US market is closed' })] }) }, NOW);
  assert.deepEqual([rest.kind, rest.feeds[1].word, rest.feeds[1].note], ['ok', 'Resting', 'the US market is closed']);
});

test('the three limits are the recorder’s own', () => {
  const [words, pace] = [file('rust/crates/recorder/src/status.rs'), file('rust/crates/recorder/src/pace.rs')];
  assert.equal(Number(/now - shown > (\d+) \* SECOND/.exec(words)[1]) * 1000, SILENT_MS);
  assert.equal(Number(/late if late > (\d+) \* SECOND/.exec(words)[1]) * 1000, LATE_MS);
  assert.equal(Number(/keep_free: (\d+) \* GB/.exec(pace)[1]) * 1e9, KEEP_FREE);
});

test('every question of the map is shown once, with the verdict of the map’s own program', () => {
  const { questions } = JSON.parse(file('map/results.json'));
  const rows = summary(questions);
  assert.deepEqual(rows.map(r => [r.family, ...Object.values(r.counts)]), [['all', 88, 9, 0, 76, 3], ['money', 52, 0, 0, 50, 2], ['timing', 17, 9, 0, 8, 0], ['risk', 19, 0, 0, 18, 1]]);
  for (const r of rows) assert.equal(Object.keys(GROUPS).reduce((n, g) => n + r.counts[g], 0), r.counts.all);
  assert.equal(mapSentence(questions), 'Map: no trade found in 88 questions. 9 small real effects, all only for timing an order');
  const row = (id) => rowView(questions.find(q => q.id === id));
  assert.deepEqual([row('A01').gain, row('A01').error, row('A01').cost, row('A01').p, row('A01').quarters, row('A01').lastYear], ['+0.030', '± 0.0043 bp', '10.5 bp', '0.00037%', '12 of 12', '97%']);
  assert.match(row('A01').result, /^Real\. Only useful for timing an order\.$/);
  assert.match(row('F01').result, /^Not met: .*Too imprecise to rule out a tradable effect\.$/);
  assert.match(row('G03').result, /^Void: /);
  for (const q of pick(questions, { family: 'all', group: 'all' })) assert.doesNotMatch(JSON.stringify(rowView(q)), /undefined|NaN|null|no reason given|not named/, q.id);
});

test('numbers keep two digits that say something', () => {
  assert.deepEqual([0, 0.030140, 0.00425, 0.0999, 0.5, 38.26, 368.9, -3.3, NaN].map(num), ['0', '0.030', '0.0043', '0.10', '0.50', '38.3', '369', '−3.30', '—']);
});
