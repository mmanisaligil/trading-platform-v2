// TEST · the Macro screen: figures with their age, never a verdict.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { GROUPS, ROWS, rowView, byId, macroAnswer, linePath } from '../src/ui/macro/macro-model.js';
import { macroFigures } from '../src/adapters/host.js';

const DAY = 86_400_000, NOW = Date.UTC(2027, 0, 1, 12);
const day = (back) => new Date(NOW - back * DAY).toISOString().slice(0, 10);
/** 400 days that end `back` days ago and rise by `step` a day to `last`. */
const series = (last, step, back = 1) => Array.from({ length: 400 }, (_, i) => [day(back + 399 - i), last - step * (399 - i)]);
const IDS = [...ROWS.map(r => r.of ?? r.id), 'fed_low'];
const answer = (more = {}) => ({ now: NOW, figures: IDS.map(id => ({ id, points: series(50, 0.1), read: NOW, error: null, ...(['gold', 'dominance'].includes(id) ? { points: [...series(50, 0.1), [NOW, 50]] } : {}), ...more[id] })) });
const row = (id, data) => rowView(ROWS.find(r => r.id === id), byId(data), NOW);

test('a figure shows its value, its day, its changes in its own unit and the year’s range', () => {
  const y10 = row('y10', answer({ y10: { points: [...series(4, 0, 2), [day(1), 4.25]] } }));
  assert.deepEqual([y10.value, y10.at, y10.state, y10.changes, y10.range], ['4.25%', '2026-12-31', 'ok', { week: '+0.25 pts', month: '+0.25 pts', year: '+0.25 pts' }, ['4.00', '4.25']]);
  const gold = row('gold', answer({ gold: { points: [...series(4000, 0), [NOW, 3600]] } }));
  assert.deepEqual([gold.value, gold.at, gold.changes.week], ['3,600', '2027-01-01 12:00 UTC', '−10.0%']);
  const fed = row('fed', answer({ fed_high: { points: series(4.25, 0) }, fed_low: { points: series(4, 0) } }));
  assert.deepEqual([fed.value, fed.changes.year], ['4.00 to 4.25%', '0.00 pts']);
  assert.equal(row('curve', answer({ curve: { points: series(-0.4, 0) } })).value, '−0.40 pts');
  assert.equal(row('vix', answer({ vix: { points: [...series(20, 0, 2), [day(1), 16.8]] } })).changes.week, '−3.2');
});

test('what isn’t known stays unknown', () => {
  const short = row('mood', answer({ mood: { points: series(50, 0.1).slice(-20) } }));
  assert.deepEqual([short.changes.month, short.changes.year], [null, null]);
  assert.notEqual(short.changes.week, null);
  const dominance = row('dominance', answer());
  assert.deepEqual([dominance.value, dominance.line, dominance.range, dominance.changes.week], ['50.0%', null, null, null]);
  assert.equal(row('fed', answer({ fed_low: { points: [] } })).state, 'none', 'half a range is no range');
  assert.equal(row('gold', { figures: [] }).value, '—');
});

test('the answer line says what is missing or old, and never what to do', () => {
  const says = (data, error = null) => { const a = macroAnswer({ data, error }, NOW); return [a.kind, a.detail]; };
  assert.deepEqual(says(answer()), ['ok', 'All 9 figures are current']);
  assert.deepEqual(says(answer({ vix: { points: series(20, 0, 9) } })), ['stale', 'out of date: VIX']);
  assert.deepEqual(says(answer({ dollar: { points: series(120, 0, 9) } })), ['ok', 'All 9 figures are current'], 'the dollar comes once a week');
  assert.deepEqual(says(answer({ gold: { points: [], error: 'no connection to Binance' } })), ['stale', 'missing: Gold, dollars an ounce']);
  assert.deepEqual(says(answer({ mood: { error: 'no connection to Alternative.me' } })), ['stale', 'not refreshed: Fear & Greed index']);
  assert.deepEqual(says({ figures: IDS.map(id => ({ id, points: [], error: 'no connection' })) }), ['error', 'no connection']);
  assert.deepEqual(says(null, 'why'), ['error', 'why']);
  assert.equal(says(null)[0], 'loading');
  const screen = ['macro/macro-model.js', 'screens/macro.js'].map(f => fs.readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8')).join('');
  assert.doesNotMatch(screen, /signCls|\b(pos|neg)\b|\bbuy\b|\bsell\b|risk-(on|off)/i);
});

test('no scenario, and nothing outside the Macro screen, reads these figures', () => {
  const src = new URL('../src/', import.meta.url);
  const users = fs.readdirSync(src, { recursive: true }).filter(f => f.endsWith('.js')).map(f => f.replaceAll('\\', '/')).filter(f => /macro-model|macroFigures/.test(fs.readFileSync(new URL(f, src), 'utf8')));
  assert.deepEqual(users.sort(), ['adapters/host.js', 'ui/screens/macro.js']);
});

test('the program and the page name the same figures', () => {
  const rust = fs.readFileSync(new URL('../rust/crates/feeds/src/background.rs', import.meta.url), 'utf8');
  const list = rust.slice(rust.indexOf('const FIGURES'), rust.indexOf('/// More than a year of days'));
  const ids = [...list.matchAll(/fred\("(\w+)"|id: "(\w+)"/g)].map(m => m[1] ?? m[2]);
  assert.deepEqual(ids.sort(), [...IDS].sort());
  assert.equal(GROUPS.flatMap(g => g.rows).length, 9);
});

test('the line runs from the first day to the last, and a flat year is a flat line', () => {
  const { path, end } = linePath({ points: [[0, 1], [10, 3], [20, 2]], lowest: 1, highest: 3 }, 106, 26);
  assert.deepEqual([path, end], ['M3.0 23.0L53.0 3.0L103.0 13.0', ['103.0', '13.0']]);
  assert.equal(linePath({ points: [[0, 1], [10, 1]], lowest: 1, highest: 1 }, 106, 26).path, 'M3.0 13.0L103.0 13.0');
});

test('the browser version says that it has no source', async () => {
  delete globalThis.__TAURI__;
  await assert.rejects(macroFigures(), /desktop app reads these figures/);
});
