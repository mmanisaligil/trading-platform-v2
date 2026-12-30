// ══════════════════════════════════════════════════════════════════
// ORACLE · THE LAB'S CORE         node rust/oracle/core.mjs [--check]
//
// What the JavaScript judge, account and learners answer on made-up data. Rust makes the same data from the same
// seeds with + - * / only (rust/crates/lab-core/tests/node.rs), so a few hashes are enough.
// ══════════════════════════════════════════════════════════════════

import { URL } from 'node:url';
import { fundingPaid, runAccount } from '../../lab/core/account.js';
import { fitBoost, fitRidge } from '../../lab/core/gbt.js';
import { byDate, meanTest, mergeOverlaps, verdict } from '../../lab/core/judge.js';
import { brief, years } from '../../lab/core/run.js';
import { seeded } from '../../tools/lib/significance.js';
import { NODE, bits, hash, save, sources } from './compare.mjs';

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

const judged = {};
for (const [i, [count, block, sided, tests, confirms]] of [[60, 1, 1, 1, 1], [15, 1, 1, 3, 1], [400, 5, 2, 12, 2], [900, 13, 1, 31, 7], [900, 40, 1, 23, 5]].entries()) {
  const find = mergeOverlaps(madeUpBets(100 + i, count, i % 2 === 1)), confirm = mergeOverlaps(madeUpBets(200 + i, count >> 1, i % 2 === 1));
  const v = verdict({ find, confirm }, { tests, confirms, block, sided, iters: 4000 });
  judged[`${count} bets, blocks of ${block}`] = {
    dates: lines(byDate(find).map(d => [d.t, d.n, bits(d.gross), bits(d.net), d.skill === null ? '-' : bits(d.skill)].join(' '))),
    looks: ['find', 'confirm', 'pooled'].map(k => [v[k].bets, v[k].dates, test(v[k].gross), test(v[k].net), test(v[k].skill), bits(v[k].mark), v[k].pass].join(' ')),
    pass: v.pass, brief: JSON.stringify(brief(v.pooled)), years: JSON.stringify(years(find)),
  };
}

const spread = [...Array(19).fill(0.01), -0.18], flat = Array(30).fill(0.25);
const tests = [meanTest(spread, { iters: 4000 }), meanTest(spread, { iters: 4000, sided: 2 }), meanTest(flat), meanTest([]), meanTest([1, 2, 3])].map(test);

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
  node: NODE, sources: sources(['lab/core/account.js', 'lab/core/gbt.js', 'lab/core/judge.js', 'lab/core/run.js', 'tools/lib/significance.js']),
  judged, tests, accounts: lines(accounts), firstAccount: accounts[0].slice(0, 60), funding: lines(funding), learners,
});
