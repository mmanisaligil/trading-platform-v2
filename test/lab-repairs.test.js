// The two repairs of 2026-12-30: the leak check changes dates too, and a result near its mark gets more resamples.
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, futureLeaks } from '../lab/core/clock.js';
import { leakCheck } from '../lab/core/run.js';
import { against, verdict } from '../lab/core/judge.js';
import { seeded } from '../tools/lib/significance.js';

const DAY = 864e5, FROM = Date.UTC(2000, 0, 3), SEAL = Date.UTC(2004, 0, 1), iso = (t) => new Date(t).toISOString().slice(0, 10);
const weekdays = Array.from({ length: 1000 }, (_, i) => FROM + i * DAY).filter(t => ![0, 6].includes(new Date(t).getUTCDay()));
const HOUR = 36e5, noon = (d) => Date.parse(d) + 12 * HOUR;
const rows = weekdays.map((t, i) => ({ known: t + 21 * HOUR, date: iso(t), c: 100 + Math.sin(i) }));
/** The entry of the last three sessions of each month, counted back over the list of dates it is given. */
const threeBefore = (dates) => dates.flatMap((d, i) => (i >= 3 && i + 1 < dates.length && d.slice(0, 7) !== dates[i + 1].slice(0, 7) ? [noon(dates[i - 3])] : []));
const range = [Date.UTC(2000, 1, 1), Date.UTC(2002, 6, 1)];

test('a rule that counts its days back over the finished prices is caught by the dates, not by the values', () => {
  const world = new World({ sealedFrom: SEAL }).add('p', rows), last = Date.UTC(2003, 0, 1);
  const plan = (w) => threeBefore(w.at(last).tail('p', 1e6).map(r => r.date)), times = plan(world), make = () => () => [{ key: 'X', side: 1 }];
  const leaks = leakCheck({ world, times, plan, make }, range);
  assert.ok(leaks.length > 0);
  assert.deepEqual([...new Set(leaks.map(l => l.how))].sort(), ['moment moved', 'moment removed']);
});

test('the same rule on a calendar published in advance passes', () => {
  const calendar = weekdays.map(t => ({ known: t - 365 * DAY, date: iso(t) }));
  const world = new World({ sealedFrom: SEAL }).add('p', rows).add('calendar', calendar), last = Date.UTC(2002, 6, 1);
  const plan = () => threeBefore(calendar.map(r => r.date)).filter(t => t < last);
  // The decision itself reads the calendar it was given, as it stood at that moment.
  const make = () => (v) => [{ key: 'X', side: Math.sign(v.last('p').c - 100), planned: v.last('calendar').date }];
  assert.deepEqual(leakCheck({ world, times: plan(), plan, make }, range), []);
});

test('a decision that asks when the next session is gets caught when that session disappears', () => {
  const world = new World({ sealedFrom: SEAL }).add('p', rows);
  const make = (w) => (v) => w.at(v.now + 5 * DAY).tail('p', 1e6).find(r => r.known > v.now).date;
  const t = noon('2001-06-13'), leaks = futureLeaks({ world, make, times: [t], cuts: [t], rand: seeded(1) });
  assert.deepEqual(leaks.map(l => l.how), ['removed', 'moved']);
});

test('changed dates: nothing up to the cut moves, and the first day after it is gone from every series', () => {
  const world = new World({ sealedFrom: SEAL }).add('a', rows).add('b', rows.map(r => ({ ...r, c: 1 }))), cut = noon('2001-06-13');
  const gone = world.withFutureDates(cut, 'removed', seeded(3)), moved = world.withFutureDates(cut, 'moved', seeded(3));
  for (const s of ['a', 'b']) {
    assert.deepEqual(gone.at(cut).tail(s, 9), world.at(cut).tail(s, 9));
    assert.equal(gone.at(cut + 9 * HOUR).last(s).date, '2001-06-12');
    assert.deepEqual(moved.at(cut + 33 * HOUR).last(s).date, '2001-06-14');
  }
  assert.deepEqual(gone.at(cut + 90 * DAY).tail('a', 40).map(r => r.date), gone.at(cut + 90 * DAY).tail('b', 40).map(r => r.date));
});

test('a rule has to say where its dates come from', () => {
  const world = new World({ sealedFrom: SEAL }).add('p', rows), times = rows.map(r => r.known);
  assert.throws(() => leakCheck({ world, times, make: () => () => null }, range), /where the dates come from/);
  assert.deepEqual(leakCheck({ world, times, datesKnown: 'a clock', make: () => () => null }, range), []);
});

test('resamples: more of them near the mark, few of them far from it, and a tie is no pass', () => {
  const rand = seeded(5), x = Array.from({ length: 300 }, () => rand() - 0.45), p = against(x, 1e-9, { iters: 200_000, most: 200_000 }).p;
  assert.equal(against(x, 0.5, { iters: 2000 }).draws, 2000);
  assert.equal(against(x, 0.5, { iters: 2000 }).good, true);
  const near = against(x, p * 1.15, { iters: 2000, most: 128_000 });
  assert.ok(near.draws > 2000, `${near.draws} draws`);
  const tie = against(x, p, { iters: 200_000, most: 200_000 });
  assert.deepEqual([tie.good, tie.tie], [false, true]);
  const bets = x.map((v, t) => ({ t, side: 1, ret: v, cost: 0 }));
  assert.equal(verdict({ find: bets, confirm: null }, { tests: 1, confirms: 1 }).find.tie, false);
});
