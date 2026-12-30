// ══════════════════════════════════════════════════════════════════
// LAB · JUDGE   (pure)
//
// Decides whether a set of bets made money for a reason or by luck.
//
// Bets on one date are averaged first, because names move together. The dates
// are then resampled in blocks, because neighbouring dates do too. The test is
// studentized (each resample is divided by its own error), which keeps the
// false-alarm rate honest when dates are few or returns have fat tails.
// test/lab-core.test.js measures that rate on pure noise.
// ══════════════════════════════════════════════════════════════════

import { seeded } from '../../tools/lib/significance.js';

export const ALPHA = 0.05;
const MIN_DATES = 20;

/**
 * byDate(bets) → one row per t: { t, n, gross, net, skill }, the average bet of that date.
 * bet: { t, side, ret, cost, skill? }. side may be a fraction. skill is what the bet earned beyond a
 * simpler rule (see run.js); it is null when the theory names no simpler rule.
 */
export function byDate(bets) {
  const m = new Map();
  for (const b of bets) {
    if (!(Number.isFinite(b.side) && Number.isFinite(b.ret) && Number.isFinite(b.cost))) throw new Error(`bad bet at ${b.t}`);
    if (b.side === 0) continue;
    const e = m.get(b.t) ?? { t: b.t, n: 0, gross: 0, net: 0, skill: b.skill === undefined ? null : 0 };
    e.n++;
    e.gross += b.side * b.ret;
    e.net += b.side * b.ret - Math.abs(b.side) * b.cost;
    if (e.skill !== null) e.skill += b.skill;
    m.set(b.t, e);
  }
  return [...m.values()].sort((a, b) => a.t - b.t).map(e => ({ t: e.t, n: e.n, gross: e.gross / e.n, net: e.net / e.n, skill: e.skill === null ? null : e.skill / e.n }));
}

/** Bets whose holding periods overlap share one price move, so they get the date of the first one.
 *  bets need `start` (the entry) and `end`; a bet that starts as the last one ends doesn't overlap it. */
export function mergeOverlaps(bets) {
  let date = NaN, until = -Infinity;
  return [...bets].sort((a, b) => a.start - b.start || a.t - b.t).map(b => {
    if (b.start >= until) date = b.t;
    until = Math.max(until, b.end);
    return { ...b, t: date };
  });
}

/**
 * meanTest(x, { block, iters, seed, sided }) → { n, mean, se, t, p }
 * p is the chance of a mean this good when the true mean is zero. sided 2 also counts equally bad ones.
 */
export function meanTest(x, { block = 1, iters = 20_000, seed = 7, sided = 1 } = {}) {
  const n = x.length, mean = n ? x.reduce((a, b) => a + b, 0) / n : 0;
  if (n < MIN_DATES) return { n, mean, se: NaN, t: 0, p: 1 };
  const L = Math.max(1, Math.min(block, Math.floor(n / 8))), k = Math.floor(n / L);
  const m = new Float64Array(n);                           // mean of the circular block that starts at i, less the overall mean
  let s = 0, v = 0;
  for (let i = 0; i < L; i++) s += x[i];
  for (let i = 0; i < n; i++) { m[i] = s / L - mean; v += m[i] ** 2; s += x[(i + L) % n] - x[i]; }
  const se = Math.sqrt(v / n / k);
  if (!(se > 0)) return { n, mean, se, t: 0, p: 1 };
  const t = mean / se, rand = seeded(seed), tiny = 1e-9 * se;
  let asGood = 0;
  for (let b = 0; b < iters; b++) {
    let sum = 0, sq = 0;
    for (let j = 0; j < k; j++) { const y = m[(rand() * n) | 0]; sum += y; sq += y * y; }
    const d = sum / k, sb = Math.sqrt(Math.max(0, sq / k - d * d) / (k - 1));
    // A resample without any spread is as extreme as it gets, in the direction it lies.
    const tb = sb > tiny ? d / sb : Math.abs(d) <= tiny ? 0 : d * Infinity;
    if (sided === 2 ? Math.abs(tb) >= Math.abs(t) : tb >= t) asGood++;
  }
  return { n, mean, se, t, p: (asGood + 1) / (iters + 1) };
}

/**
 * against(x, mark, { block, iters, most }) → meanTest(x) with { good, tie, draws }.
 * p comes from random resamples and has an error of its own. While p lies within four errors of the mark, the
 * number of resamples is raised fourfold, up to `most`. What is then still within two errors is a tie, and a tie is no pass.
 */
export function against(x, mark, { block = 1, iters = 20_000, most = 1_600_000 } = {}) {
  const error = (n) => Math.sqrt((mark * (1 - mark)) / n);
  let draws = iters, r = meanTest(x, { block, iters: draws });
  while (Math.abs(r.p - mark) < 4 * error(draws) && draws < most) r = meanTest(x, { block, iters: draws = Math.min(most, 4 * draws) });
  const tie = r.mean > 0 && Math.abs(r.p - mark) <= 2 * error(draws);
  return { ...r, draws, tie, good: r.mean > 0 && r.p <= mark && !tie };
}

/**
 * verdict({ find, confirm }, { tests, confirms, block, sided }) → the stages and pass or fail.
 *   find     the first period:   p ≤ 5% and a positive mean after costs
 *   confirm  the second period:  p ≤ 5% ÷ theories that reached it
 *   pooled   both together:      p ≤ 5% ÷ every test ever registered
 * A theory with a simpler rule to beat must clear the same marks on `skill` too.
 * sided 2 means the first period chose the direction, so the marks it touches are halved.
 * `confirm` is null when the theory stopped at `find`: the second period was never looked at.
 */
export function verdict({ find, confirm }, { tests, confirms, block = 1, sided = 1, iters = 20_000, most = 1_600_000 }) {
  const look = (bets, mark) => {
    const d = byDate(bets), opts = { block, iters: Math.max(iters, Math.ceil(40 / mark)), most };
    const net = against(d.map(r => r.net), mark, opts), skill = d.length && d[0].skill !== null ? against(d.map(r => r.skill), mark, opts) : null;
    const pass = net.good && (!skill || skill.good), tie = !pass && (net.good || net.tie) && (!skill || skill.good || skill.tie);
    return { bets: bets.length, dates: d.length, gross: meanTest(d.map(r => r.gross), { block, iters }), net, skill, mark, pass, tie };
  };
  const out = { find: look(find, ALPHA / sided) };
  if (!confirm) return { ...out, pass: false };
  out.confirm = look(confirm, ALPHA / Math.max(1, confirms));
  out.pooled = look([...find, ...confirm], ALPHA / tests / sided);
  return { ...out, pass: out.find.pass && out.confirm.pass && out.pooled.pass };
}
