// TEST · the Predictive Engine's 24-hour range
//
// The screen must show the range that passed the sealed test, and nothing else: same numbers, same windows, same
// judgement of a day. Compared here with the research code's own output on 2023 prices.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dayRange, coinRanks, WEIGHTS, FACTOR, TESTED, NOT_COINS, HOURS_NEEDED, RECORD_DAYS, MIN_AGE_DAYS } from '../src/ui/predictive/day-range.js';
import { createRangeLoader } from '../src/ui/predictive/range-loader.js';
import { createQueue, CancelledError } from '../src/adapters/queue.js';
import { NOT_COINS as LAB_NOT_COINS } from '../lab/crypto/not-coins.js';

const HOUR = 3_600_000, DAY = 24 * HOUR, FOLDER = '../docs/research/2027-01-01-range/';
const json = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)));
const saved = json('./day-range-2023.json');
const bars = (s) => s.close.map((c, i) => [s.first + i * HOUR, '', String(s.high[i]), String(s.low[i]), String(c), '1', s.first + (i + 1) * HOUR - 1]);
const near = (a, b, by) => assert.ok(Math.abs(a / b - 1) < by, `${a} against ${b}`);

test('the numbers are those of the sealed test', () => {
  const repair = json(`${FOLDER}repair.json`), sealed = json(`${FOLDER}result-sealed.json`);
  assert.deepEqual(WEIGHTS, repair.weights);
  assert.equal(FACTOR, repair.factorFitted);
  assert.equal(TESTED.held, sealed.shares.fitted.all);
  assert.equal(TESTED.days, sealed.days);
  assert.equal(TESTED.own.BTCUSDT, Math.round(sealed.shares.fitted.btc * sealed.days));
  assert.equal(TESTED.own.ETHUSDT, Math.round(sealed.shares.fitted.eth * sealed.days));
  assert.ok(sealed.pass);
});

test('same widths and same verdict on every day as the research code, on 2023 prices', () => {
  for (const [sym, s] of Object.entries(saved)) {
    const r = dayRange(bars(s));
    assert.equal(r.days.length, RECORD_DAYS);
    assert.equal(r.judged, RECORD_DAYS, sym);
    r.days.forEach((d, i) => {
      const t = s.days[i];
      assert.equal(d.at, t.at);
      near(d.width, t.width, 1e-4);
      assert.equal(d.state, t.up > t.width && t.down > t.width ? 'both' : t.up > t.width ? 'above' : t.down > t.width ? 'below' : 'held', `${sym} day ${i}`);
    });
    assert.equal(r.held, s.days.filter(t => Math.max(t.up, t.down) <= t.width).length);
  }
});

test('the current range starts at the newest close and runs 24 hours', () => {
  const s = saved.BTCUSDT, r = dayRange(bars(s)), end = s.first + s.close.length * HOUR;
  assert.equal(r.from, end);
  assert.equal(r.until, end + DAY);
  assert.equal(r.start, s.close.at(-1));
  near(Math.log(r.high / r.start), r.width, 1e-9);
  near(Math.log(r.start / r.low), r.width, 1e-9);
  near(r.high, r.start * (1 + r.upPct / 100), 1e-12);
  near(r.low, r.start * (1 - r.downPct / 100), 1e-12);
  assert.ok(r.upPct > r.downPct);
});

test('the range is the same formula at any hour: cut at a midnight it equals that day of the record', () => {
  const all = bars(saved.SOLUSDT), day = dayRange(all).days[20];
  const cut = dayRange(all.filter(k => k[0] < day.at));
  assert.equal(cut.from, day.at);
  assert.equal(cut.width, day.width);
});

test('a day of the record never sees what came after it began', () => {
  const all = bars(saved.BTCUSDT), before = dayRange(all), at = before.days[12].at;
  const changed = dayRange(all.map(k => (k[0] >= at ? [k[0], '', k[2] * 3, k[3] / 3, k[4] * (1 + (k[0] / HOUR) % 2), '1', k[6]] : k)));
  for (let i = 0; i <= 12; i++) assert.equal(changed.days[i].width, before.days[i].width);
  for (let i = 0; i < 12; i++) assert.equal(changed.days[i].state, before.days[i].state);
  assert.equal(changed.days[12].state, 'both');
  assert.notEqual(changed.days[14].width, before.days[14].width);
});

test('a missing hour shifts nothing, and a day with a hole is held only if that is known', () => {
  const all = bars(saved.BTCUSDT), full = dayRange(all), held = full.days.findIndex(d => d.state === 'held'), broke = full.days.findIndex(d => d.state === 'above' || d.state === 'below');
  const without = (i) => dayRange(all.filter(k => k[0] !== full.days[i].at + 5 * HOUR));
  const a = without(held);
  assert.equal(a.days[held].state, 'unknown');
  assert.equal(a.judged, full.judged - 1);
  a.days.forEach((d, i) => { assert.equal(d.at, full.days[i].at); near(d.width, full.days[i].width, 0.05); });
  // The day's widest hour is still there, so a break stays a break.
  const hours = all.filter(k => k[0] >= full.days[broke].at && k[0] < full.days[broke].at + DAY), side = full.days[broke].state;
  const calm = hours.toSorted((x, y) => (side === 'above' ? x[2] - y[2] : y[3] - x[3]))[0];
  assert.equal(dayRange(all.filter(k => k !== calm)).days[broke].state, side);
});

test('too little history gives no range and no invented days', () => {
  const all = bars(saved.BTCUSDT), short = dayRange(all.slice(-600)), gaps = dayRange(all.filter((k, i) => i < all.length - 200 || i % 5));
  assert.ok(Number.isNaN(short.width));
  assert.equal(short.judged, 0);
  assert.ok(Number.isNaN(gaps.width));                              // a fifth of the last day and week is missing
  assert.equal(dayRange(all.slice(-720 - 1)).judged, 0);
  assert.ok(dayRange(all.slice(-720 - 1)).width > 0);
});

test('only coins get a place, and the busiest first', () => {
  const ranks = coinRanks(['BTCUSDT', 'USDCUSDT', 'ETHUSDT', 'PAXGUSDT', 'SOLUSDT'].map((symbol, i) => ({ symbol, rank: i + 1 })));
  assert.deepEqual([...ranks], [['BTCUSDT', 1], ['ETHUSDT', 2], ['SOLUSDT', 3]]);
  for (const s of NOT_COINS) assert.ok(LAB_NOT_COINS.has(s), s);
});

// ── The loader ──
const setup = (answer) => {
  const clock = { now: saved.BTCUSDT.first + saved.BTCUSDT.close.length * HOUR + 60_000 }, asked = [];
  const queue = createQueue({ minGapMs: 0 });
  const loader = createRangeLoader({ queue, now: () => clock.now, fetchBars: async (...a) => { asked.push(a.slice(0, 3).join(' ')); return answer(...a); } });
  return { clock, asked, queue, loader };
};
const good = (sym, tf, n) => (tf === '1d' ? Array(n).fill([]) : bars(saved.BTCUSDT));

test('loader: one age check for good, one price request an hour, shared by callers', async () => {
  const { clock, asked, loader } = setup(good);
  const [a, b] = await Promise.all([loader.load('X'), loader.load('X')]);
  assert.equal(a, b);
  assert.equal(a.state, 'ready');
  assert.deepEqual(asked, [`X 1d ${MIN_AGE_DAYS}`, `X 1h ${HOURS_NEEDED}`]);
  await loader.load('X');
  assert.equal(asked.length, 2);
  assert.ok(loader.isFresh(loader.get('X')));
  clock.now += HOUR;
  assert.ok(!loader.isFresh(loader.get('X')));
  await loader.load('X');
  assert.deepEqual(asked.slice(2), [`X 1h ${HOURS_NEEDED}`]);
});

test('loader: a young coin gets no range and costs no price request', async () => {
  const { asked, loader } = setup((sym, tf) => (tf === '1d' ? Array(40).fill([]) : assert.fail()));
  const r = await loader.load('NEW');
  assert.deepEqual([r.state, r.age, asked.length], ['young', 40, 1]);
  assert.ok(loader.isFresh(r));
});

test('loader: too many holes say so', async () => {
  const { loader } = setup((sym, tf, n) => (tf === '1d' ? Array(n).fill([]) : bars(saved.BTCUSDT).slice(-300)));
  assert.equal((await loader.load('X')).state, 'gaps');
});

test('loader: a failure is passed on, keeps the older range and can be tried again', async () => {
  let down = false;
  const { clock, loader } = setup((...a) => { if (down) throw new Error('offline'); return good(...a); });
  const first = await loader.load('X');
  clock.now += HOUR; down = true;
  await assert.rejects(loader.load('X'), /offline/);
  assert.equal(loader.get('X'), first);
  down = false;
  assert.equal((await loader.load('X')).state, 'ready');
});

test('loader: STOP cancels what waits, and that is no failure of the coin', async () => {
  const { queue, loader } = setup(() => new Promise(() => {}));
  const jobs = ['A', 'B', 'C', 'D'].map(s => loader.load(s));
  await new Promise(r => setTimeout(r, 20));
  queue.clear();
  await assert.rejects(jobs[3], CancelledError);
  assert.equal(loader.get('D'), null);
});

test('one request is enough for the range and its record, at any hour of the day', () => {
  assert.ok(HOURS_NEEDED + 1 <= 1500);
  for (let hour = 0; hour < 24; hour++) {
    const end = Date.UTC(2023, 5, 1, hour);
    const made = Array.from({ length: HOURS_NEEDED }, (_, i) => { const c = 100 + (i % 7); return [end - (HOURS_NEEDED - i) * HOUR, '', c + 1, c - 1, c]; });
    assert.equal(dayRange(made).judged, RECORD_DAYS, `${hour}:00`);
  }
});
