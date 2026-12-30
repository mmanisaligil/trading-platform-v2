import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { World, futureLeaks } from '../lab/core/clock.js';
import { runAccount, fundingPaid } from '../lab/core/account.js';
import { byDate, meanTest, mergeOverlaps, verdict } from '../lab/core/judge.js';
import { TestList } from '../lab/core/register.js';
import { seeded } from '../tools/lib/significance.js';

const DAY = 864e5, SEAL = 5000 * DAY;
/** Student-t-like noise: normal divided by a random scale, so days are sometimes wild. */
function noise(rand, n, scale = 0.01) {
  const out = new Float64Array(n);
  let vol = 1;
  for (let i = 0; i < n; i++) {
    const z = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
    vol = 0.94 * vol + 0.06 * z * z;                      // calm and wild stretches
    out[i] = scale * z * Math.sqrt(0.3 + 0.7 * vol) * (rand() < 0.02 ? 4 : 1);
  }
  return out;
}
const prices = (r) => { let p = 100; return Array.from(r, (x, i) => ({ known: (i + 1) * DAY, c: (p *= 1 + x) })); };

test('clock: a view never returns a row known later, and sealed rows are dropped', () => {
  const w = new World({ sealedFrom: 10 }).add('a', [{ known: 5, v: 2 }, { known: 1, v: 1 }, { known: 10, v: 9 }]);
  assert.equal(w.at(4).last('a').v, 1);
  assert.equal(w.at(5).last('a').v, 2);
  assert.equal(w.at(0).last('a'), null);
  assert.deepEqual(w.at(9).tail('a', 5).map(r => r.v), [1, 2]);
  assert.deepEqual(w.at(9).since('a', 4.5).map(r => r.v), [2]);
  assert.throws(() => w.at(10), /sealed/);
  assert.throws(() => w.at(4).last('b'), /no series/);
  assert.throws(() => new World({ sealedFrom: 9 }).add('x', [{ v: 1 }]), /known time/);
});

test('change the future: an honest rule passes, and only later rows change', () => {
  const w = new World({ sealedFrom: SEAL }).add('p', prices(noise(seeded(3), 300)));
  const times = Array.from({ length: 250 }, (_, i) => (i + 30) * DAY), cuts = [60, 120, 200].map(d => d * DAY);
  const honest = (v) => Math.sign(v.last('p').c - v.tail('p', 11)[0].c);
  assert.deepEqual(futureLeaks({ world: w, make: () => honest, times, cuts, rand: seeded(5) }), []);
  const other = w.withFutureChanged(60 * DAY, (r) => ({ ...r, c: r.c * 2 }));
  assert.equal(other.at(60 * DAY).last('p').c, w.at(60 * DAY).last('p').c);
  assert.notEqual(other.at(61 * DAY).last('p').c, w.at(61 * DAY).last('p').c);
});

test('change the future: a value used before it was known shows up as a leak', () => {
  const w = new World({ sealedFrom: SEAL }).add('p', prices(noise(seeded(8), 200)));
  const make = (world) => (v) => world.at(v.now + DAY).last('p').c;      // reads tomorrow's bar
  const leaks = futureLeaks({ world: w, make, times: [58, 59, 60].map(d => d * DAY), cuts: [60 * DAY], rand: seeded(1) });
  assert.deepEqual(leaks.map(l => [l.t / DAY, l.how]), [[60, 'values'], [60, 'removed'], [60, 'moved']]);   // one fault, seen in each changed future
});

test('pure noise: false alarms stay near 5% per look, and nothing clears all three marks', () => {
  const rand = seeded(11), N = 400;
  let first = 0, all = 0;
  for (let k = 0; k < N; k++) {
    const r = noise(rand, 700), look = 1 + (k % 20);
    const bets = [];
    for (let i = look; i < r.length - 1; i++) {
      let s = 0;
      for (let j = i - look; j < i; j++) s += r[j];
      bets.push({ t: i, side: Math.sign(s) || 1, ret: r[i], cost: 0 });
    }
    const v = verdict({ find: bets.filter(b => b.t < 400), confirm: bets.filter(b => b.t >= 400) }, { tests: 20, confirms: 1, block: 10, iters: 400, most: 25_600 });
    if (v.find.pass) first++;
    if (v.pass) all++;
  }
  assert.ok(first / N > 0.02 && first / N < 0.085, `first-period false alarms ${first / N}`);
  assert.ok(all <= 2, `${all} noise theories cleared everything`);
});

test('pure noise with few dates: 60 event days do not inflate the false-alarm rate', () => {
  const rand = seeded(21);
  let hits = 0;
  for (let k = 0; k < 600; k++) if (meanTest(noise(rand, 60), { iters: 800 }).p <= 0.05) hits++;
  assert.ok(hits / 600 > 0.02 && hits / 600 < 0.08, `rate ${hits / 600}`);
});

test('planted signal: found, and at the right size after costs', () => {
  const rand = seeded(31), r = noise(rand, 3000), side = Array.from({ length: 3000 }, () => (rand() < 0.5 ? -1 : 1));
  const bets = side.map((s, t) => ({ t, side: s, ret: r[t] + s * 0.003, cost: 0.001 }));
  const v = verdict({ find: bets.slice(0, 1800), confirm: bets.slice(1800) }, { tests: 10, confirms: 2, block: 5 });
  assert.equal(v.pass, true);
  assert.ok(Math.abs(v.pooled.gross.mean - 0.003) < 2.5 * v.pooled.gross.se, `gross ${v.pooled.gross.mean}`);
  assert.ok(Math.abs(v.pooled.gross.mean - v.pooled.net.mean - 0.001) < 1e-12);
});

test('judge: names on one date count as one observation, and a loser never passes', () => {
  const rows = byDate([{ t: 1, side: 1, ret: 0.02, cost: 0.001 }, { t: 1, side: -1, ret: 0.04, cost: 0.001 }, { t: 2, side: 0, ret: 1, cost: 0 }]);
  assert.equal(rows.length, 1);
  assert.ok(Math.abs(rows[0].gross + 0.01) < 1e-12 && Math.abs(rows[0].net + 0.011) < 1e-12);
  assert.throws(() => byDate([{ t: 1, side: NaN, ret: 0, cost: 0 }]), /bad bet/);
  const losers = Array.from({ length: 200 }, (_, t) => ({ t, side: 1, ret: -0.01 + (t % 3) * 0.001, cost: 0 }));
  assert.equal(verdict({ find: losers, confirm: null }, { tests: 1, confirms: 1, sided: 2 }).find.pass, false);
});

test('judge: overlapping holds become one date, holds that only touch stay apart', () => {
  const b = (t, start, end) => ({ t, start, end, side: 1, ret: 0, cost: 0 });
  assert.deepEqual(mergeOverlaps([b(1, 1, 5), b(3, 3, 8), b(7, 8, 9), b(8, 9, 10)]).map(x => x.t), [1, 1, 7, 8]);
});

test('judge: resamples that miss the only bad day count as extreme', () => {
  const x = [...Array(19).fill(0.01), -0.18];             // 19 small gains and one loss that nearly undoes them
  assert.ok(meanTest(x, { iters: 4000 }).p > 0.3);
});

test('account: a resting order that never fills still holds its slot', () => {
  const rules = { start: 50, slots: 5, notional: 30, margin: 10, onePerKey: true };
  const orders = [
    { key: 'BTC', placed: 0, released: 6, filled: false },
    { key: 'BTC', placed: 3, released: 9, filled: true, ret: 0.1 },
    { key: 'BTC', placed: 6, released: 8, filled: true, ret: 0.1 },
  ];
  const a = runAccount(orders, rules);
  assert.deepEqual([a.unfilled, a.busy, a.taken, a.end], [1, 1, 1, 53]);
});

test('account: slots, margin, order of arrival and a release on the same moment', () => {
  const rules = { start: 20, slots: 2, notional: 30, margin: 10 };
  const t = (key, placed, released, ret, rank) => ({ key, placed, released, filled: true, ret, rank });
  const full = runAccount([t('a', 0, 5, 0, 1), t('b', 0, 5, 0, 3), t('c', 0, 5, 0, 2)], rules);
  assert.deepEqual(full.trades.map(x => x.key).sort(), ['b', 'c']);
  assert.equal(full.noSlot, 1);
  const poor = runAccount([t('a', 0, 1, -0.5), t('b', 2, 9, 0), t('c', 3, 9, 0)], rules);   // $5 left
  assert.deepEqual([poor.taken, poor.noMargin], [1, 2]);
  assert.equal(runAccount([t('a', 0, 5, 0), t('b', 0, 5, 0), t('c', 5, 6, 0)], rules).taken, 3);
  assert.throws(() => runAccount([t('a', 5, 1, 0)], rules), /before it is placed/);
});

test('account: funding is charged once per settlement crossed', () => {
  const rows = [{ t: 8, rate: 0.001 }, { t: 16, rate: 0.002 }, { t: 24, rate: -0.001 }];
  assert.equal(fundingPaid(rows, 1, 8, 16), 0.002);
  assert.equal(fundingPaid(rows, -1, 0, 8), -0.001);
  assert.equal(fundingPaid(rows, 1, 16, 16), 0);
});

test('test list: locks, refuses changed rules, and guards the second period', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-'));
  fs.writeFileSync(path.join(dir, 'rule.md'), 'v1');
  const list = new TestList(path.join(dir, 'tests.jsonl'), dir);
  assert.equal(list.tests, 0);
  list.lock({ id: 'T1', round: 1, title: 'x', files: ['rule.md'] });
  list.lock({ id: 'T2', round: 1, title: 'y', files: ['rule.md'] });
  assert.throws(() => list.lock({ id: 'T1', round: 1, title: 'x', files: ['rule.md'] }), /already locked/);
  assert.throws(() => list.record('T3', 'find', { pass: true }), /never locked/);
  list.record('T1', 'find', { pass: false, result: {} });
  assert.throws(() => list.record('T1', 'confirm', { pass: true }), /did not pass/);
  assert.throws(() => list.record('T1', 'find', { pass: true }), /already has/);
  list.record('T2', 'find', { pass: true, result: {} });
  assert.deepEqual([list.tests, list.confirms], [2, 1]);
  fs.writeFileSync(path.join(dir, 'rule.md'), 'v2');
  assert.throws(() => list.void('T1', 'has a result'), /can't be withdrawn/);
  assert.throws(() => list.record('T2', 'confirm', { pass: true }), /changed after the lock/);
  fs.rmSync(dir, { recursive: true });
});
