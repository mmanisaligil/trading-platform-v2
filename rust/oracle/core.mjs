// ══════════════════════════════════════════════════════════════════
// ORACLE · THE LAB'S CORE         node rust/oracle/core.mjs [--check]
//
// What the JavaScript judge, leak check, account and learners answer on made-up data. Rust makes the same data from the same
// seeds with + - * / only (rust/crates/lab-core/tests/node.rs), so a few hashes are enough.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { URL } from 'node:url';
import { fundingPaid, runAccount } from '../../lab/core/account.js';
import { fitBoost, fitRidge } from '../../lab/core/gbt.js';
import { World } from '../../lab/core/clock.js';
import { against, byDate, meanTest, mergeOverlaps, verdict } from '../../lab/core/judge.js';
import { brief, leakCheck, years } from '../../lab/core/run.js';
import { SEALED } from '../../lab/core/sealed.js';
import { seeded } from '../../tools/lib/significance.js';
import { NODE, bits, hash, save, say, sources } from './compare.mjs';

const DAY = 864e5, lines = (rows) => hash(rows.join('\n')), test = (t) => (t ? [t.n, ...[t.mean, t.se, t.t, t.p].map(bits)].join(' ') : '-');

/** Bets with several names a date, holds that overlap, and sometimes a side of 0 or a half. */
export function madeUpBets(seed, count, withSkill) {
  const g = seeded(seed), bets = [];
  for (let i = 0, t = 0; i < count; i++) {
    if (g() < 0.6) t = Math.floor(g() * count * 8) * DAY;               // otherwise another name on the same date
    const start = t + Math.floor(g() * 3) * DAY, side = [1, -1, 0.5, 0][Math.floor(g() * 4)];
    const b = { t, key: `K${i}`, side, ret: (g() - 0.48) * (g() < 0.05 ? 0.4 : 0.05), cost: g() * 0.001, start, end: start + Math.floor(1 + g() * 4) * DAY };
    if (withSkill) b.skill = (g() - 0.45) * 0.03;
    bets.push(b);
  }
  return bets;
}

const judged = {}, look = (v) => [v.bets, v.dates, test(v.gross), test(v.net), test(v.skill), bits(v.mark), v.pass].join(' ');
for (const [i, [count, block, sided, tests, confirms]] of [[60, 1, 1, 1, 1], [15, 1, 1, 3, 1], [400, 5, 2, 12, 2], [900, 13, 1, 31, 7], [900, 40, 1, 23, 5]].entries()) {
  const find = mergeOverlaps(madeUpBets(100 + i, count, i % 2 === 1)), confirm = mergeOverlaps(madeUpBets(200 + i, count >> 1, i % 2 === 1));
  const v = verdict({ find, confirm }, { tests, confirms, block, sided, iters: 4000 });
  judged[`${count} bets, blocks of ${block}`] = {
    dates: lines(byDate(find).map(d => [d.t, d.n, bits(d.gross), bits(d.net), d.skill === null ? '-' : bits(d.skill)].join(' '))),
    looks: ['find', 'confirm', 'pooled'].map(k => look(v[k])),
    pass: v.pass, brief: JSON.stringify(brief(v.pooled)), years: JSON.stringify(years(find)),
  };
}

const spread = [...Array(19).fill(0.01), -0.18], flat = Array(30).fill(0.25);
const tests = [meanTest(spread, { iters: 4000 }), meanTest(spread, { iters: 4000, sided: 2 }), meanTest(flat), meanTest([]), meanTest([1, 2, 3])].map(test);

// ── near a mark ──

/** Means held against marks at, near and far from their p: some settle after more resamples, some stay a tie. */
const near = [];
for (let k = 0; k < 48; k++) {
  const r = seeded(300 + k), x = Array.from({ length: 30 + 17 * k }, () => r() - 0.47), how = { block: 1 + 3 * (k % 5), iters: 500 * (1 + (k % 4)) }, most = 64_000;
  const mark = meanTest(x, { ...how, iters: most }).p * [1, 0.5, 0.9, 1.02, 0.97, 1.1, 1.3, 3][k % 8], a = against(x, mark, { ...how, most });
  near.push([bits(mark), test(a), a.draws, a.tie, a.good].join(' '));
}
{ // the real ceiling of 1.6 million
  const r = seeded(400), x = Array.from({ length: 60 }, () => r() - 0.42), mark = meanTest(x, { block: 6, iters: 1_600_000 }).p, a = against(x, mark, { block: 6 });
  near.push([bits(mark), test(a), a.draws, a.tie, a.good].join(' '));
}
const settled = near.filter(l => !l.endsWith('true false')).length;
say(`near a mark: ${near.length} means, ${near.length - settled} ties, ${near.filter(l => l.endsWith('false true')).length} good`);

/** Whole looks near the mark, found by trying seeds: what is close, and what the look says. */
const kinds = {
  'net ties, no simpler rule': (f) => !f.skill && f.tie,
  'net good, skill ties': (f) => f.skill && f.tie && f.net.good && f.skill.tie,
  'net ties, skill good': (f) => f.skill && f.tie && f.net.tie && f.skill.good,
  'net ties, skill fails': (f) => f.skill && !f.tie && f.net.tie && !f.skill.good && !f.skill.tie,
  'good after more resamples': (f) => f.pass && f.net.draws > 1000,
  'a fail after more resamples': (f) => !f.skill && !f.pass && !f.tie && f.net.mean > 0 && f.net.draws > 1000,
}, close = {};
for (let seed = 1000; Object.keys(close).length < Object.keys(kinds).length; seed++) {
  const skill = seed % 2 === 1, bets = mergeOverlaps(madeUpBets(seed, 150, skill)), { find } = verdict({ find: bets, confirm: null }, { tests: 1, confirms: 1, block: 2, iters: 1000, most: 16_000 });
  for (const [kind, is] of Object.entries(kinds)) if (!close[kind] && is(find)) close[kind] = { seed, look: look(find), tie: find.tie, brief: JSON.stringify(brief(find)) };
}

/** T27's real days under today's judge. Its second period lies near the mark, so it gets more resamples than it had. */
const days = Object.values(JSON.parse(fs.readFileSync(new URL('../crates/lab-stocks/tests/T27.json', import.meta.url), 'utf8')).stages).map(s => JSON.parse(s.full).map(([t, , , net, skill]) => ({ t, side: 1, ret: net, cost: 0, skill })));
const again = verdict({ find: days[0], confirm: days[1] }, { tests: 31, confirms: 7, block: 12 }), real = ['find', 'confirm', 'pooled'].map(k => `${look(again[k])} ${again[k].tie} ${again[k].net.draws} ${again[k].skill.draws}`);
say(`T27 today: ${['find', 'confirm', 'pooled'].map(k => `p ${again[k].net.p.toPrecision(4)} and ${again[k].skill.p.toPrecision(4)} after ${again[k].net.draws} and ${again[k].skill.draws}, mark ${again[k].mark.toPrecision(3)}, ${again[k].pass}`).join(' | ')}`);

// ── the leak check ──

/** Prices every weekday, and yields every other weekday that are known in the morning. */
const FROM = Date.UTC(2010, 0, 4), HOUR = 36e5, w = seeded(9), prices = [], yields = [];
for (let i = 0, c = 100; i < 2100; i++) {
  const t = FROM + i * DAY;
  if ([0, 6].includes(new Date(t).getUTCDay())) continue;
  prices.push({ known: t + 21 * HOUR, c: c *= 1 + (w() - 0.5) * 0.02, v: Math.floor(w() * 1000) });
  if (i % 2) yields.push({ known: t + 8 * HOUR, y: 3 + w() });
}
const world = new World({ sealedFrom: SEALED.stocks }).add('prices', prices).add('yields', yields), LAST = SEALED.stocks - 1;
const month = (r) => new Date(r.known).getUTCMonth(), all = (w) => w.at(LAST).tail('prices', 1e6), every = (w) => all(w).slice(20).map(r => r.known);
const monthEnds = (w) => { const rows = all(w); return rows.flatMap((r, i) => (i > 20 && i + 1 < rows.length && month(r) !== month(rows[i + 1]) ? [rows[i - 3].known] : [])); };
const change = (view) => { const r = view.tail('prices', 11); return r.at(-1).c / r[0].c - 1 + view.last('yields').y; }, range = [FROM + 60 * DAY, FROM + 1900 * DAY];
const rules = {
  'honest': { plan: every, make: () => change },
  'the price of the next day': { plan: every, make: (w) => (view) => w.at(view.now + DAY).last('prices').c },
  'whether the next price is higher': { plan: every, make: (w) => (view) => (w.at(view.now + 4 * DAY).last('prices').c > view.last('prices').c ? 1 : -1) },
  'the next yield': { plan: every, make: (w) => (view) => change(view) + w.at(view.now + 12 * HOUR).last('yields').y },
  'when the next session is': { plan: every, make: (w) => (view) => all(w).find(r => r.known > view.now)?.known ?? 0 },
  'counts back from the end of the month': { plan: monthEnds, make: () => change },
};
/** A world whose dates can't be changed, as in the big price tables. */
const fixed = (w) => ({ sealedFrom: w.sealedFrom, at: (t) => w.at(t), withFutureChanged: (cut, change) => fixed(w.withFutureChanged(cut, change)) });
rules['the same where dates stay fixed'] = { ...rules['whether the next price is higher'], world: fixed(world) };
const leaks = {};
for (const [name, { plan, make, world: other = world }] of Object.entries(rules)) {
  const found = leakCheck({ world: other, times: plan(world), plan, make }, range), moments = new Set(found.filter(l => l.how.startsWith('moment')).map(l => `${l.cut} ${l.t} ${l.how.slice(7)}`));
  // Rust doesn't ask a rule about a moment that is gone in the other future. It is a leak already.
  const kept = found.filter(l => !moments.has(`${l.cut} ${l.t} ${l.how}`)).map(l => `${l.cut} ${l.t} ${l.how}`), kinds = {};
  for (const l of kept) { const how = l.split(' ').slice(2).join(' '); kinds[how] = (kinds[how] ?? 0) + 1; }
  leaks[name] = { moments: plan(world).length, dropped: found.length - kept.length, kinds, hash: lines(kept), first: kept.slice(0, 3) };
  say(`leaks: ${name}: ${JSON.stringify(kinds)}`);
}

const g = seeded(77), accounts = [];
for (let k = 0; k < 40; k++) {
  const orders = Array.from({ length: 300 }, (_, i) => { const placed = Math.floor(g() * 200); return { key: `K${Math.floor(g() * 12)}`, placed, released: placed + Math.floor(g() * 9) / 2, filled: g() < 0.8, ret: (g() - 0.5) * 0.4, rank: Math.floor(g() * 5), ...(i % 7 === 0 ? { notional: 10 + g() * 40 } : {}) }; });
  const a = runAccount(orders, { start: 50, slots: 1 + (k % 6), notional: 30, margin: k % 3 ? 10 : 0, onePerKey: k % 2 === 1 }), place = new Map(orders.map((o, i) => [o, i]));
  accounts.push([bits(a.end), bits(a.maxDrawdown), a.taken, a.unfilled, a.noSlot, a.noMargin, a.busy, a.trades.map(o => place.get(o)).join(','), a.curve.map(c => c.map(bits).join(',')).join(',')].join(' '));
}
const rows = Array.from({ length: 500 }, (_, i) => ({ t: i * 8, rate: (g() - 0.4) * 1e-3 })), funding = Array.from({ length: 200 }, (_, i) => bits(fundingPaid(rows, i % 2 ? 1 : -1, i * 16, i * 16 + 8 * (i % 9))));

const h = seeded(5), n = 30_000, cols = Array.from({ length: 6 }, () => new Float32Array(n)), y = new Float32Array(n);
for (let i = 0; i < n; i++) {
  cols.forEach((c, j) => { c[i] = j === 5 ? Math.floor(h() * 9) : h() - 0.5; });                    // the last input has many ties
  y[i] = 0.02 * cols[0][i] + (cols[1][i] > 0.1 ? cols[2][i] : 0) * 0.05 + (h() + h() - 1) * 0.1;
}
const row = (i) => cols.map(c => c[i]), ridge = fitRidge(cols, y), learners = {};
learners.ridge = { weights: ridge.weights.map(bits), predictions: lines(Array.from({ length: 2000 }, (_, i) => bits(ridge(row(i))))) };
for (const [name, rules] of Object.entries({ 'all rows': { trees: 40, minLeaf: 500, rows: 1 }, 'half the rows': { trees: 40, minLeaf: 200, depth: 4, rate: 0.1, seed: 3 } })) {
  const p = fitBoost(cols, y, rules);
  learners[name] = { gain: p.gain.map(bits), predictions: lines(Array.from({ length: 2000 }, (_, i) => bits(p(row(i))))) };
}

save(new URL('../crates/lab-core/tests/core.json', import.meta.url), {
  node: NODE, sources: sources(['lab/core/account.js', 'lab/core/clock.js', 'lab/core/gbt.js', 'lab/core/judge.js', 'lab/core/run.js', 'tools/lib/significance.js']),
  judged, tests, near, close, real, leaks, accounts: lines(accounts), firstAccount: accounts[0].slice(0, 60), funding: lines(funding), learners,
});
