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

/** bets [{ t, side, ret, cost }] → one row per t: { t, n, gross, net }, the average bet of that date. side may be a fraction. */
export function byDate(bets) {
  const m = new Map();
  for (const b of bets) {
    if (!(Number.isFinite(b.side) && Number.isFinite(b.ret) && Number.isFinite(b.cost))) throw new Error(`bad bet at ${b.t}`);
    if (b.side === 0) continue;
    const e = m.get(b.t) ?? { t: b.t, n: 0, gross: 0, net: 0 };
    e.n++;
    e.gross += b.side * b.ret;
    e.net += b.side * b.ret - Math.abs(b.side) * b.cost;
    m.set(b.t, e);
  }
  return [...m.values()].sort((a, b) => a.t - b.t).map(e => ({ t: e.t, n: e.n, gross: e.gross / e.n, net: e.net / e.n }));
}

/**
 * meanTest(x, { block, iters, seed, sided }) → { n, mean, se, t, p }
 * p is the chance of a mean this good when the true mean is zero. sided 2 also counts equally bad ones.
 */
export function meanTest(x, { block = 1, iters = 20_000, seed = 7, sided = 1 } = {}) {
  const n = x.length, mean = n ? x.reduce((a, b) => a + b, 0) / n : 0;
  if (n < MIN_DATES) return { n, mean, se: NaN, t: 0, p: 1 };
  const L = Math.max(1, Math.min(block, Math.floor(n / 8))), k = Math.floor(n / L);
  const m = new Float64Array(n);                           // mean of the circular block that starts at i
  let s = 0, v = 0;
  for (let i = 0; i < L; i++) s += x[i];
  for (let i = 0; i < n; i++) { m[i] = s / L; s += x[(i + L) % n] - x[i]; }
  for (const y of m) v += (y - mean) ** 2;
  const se = Math.sqrt(v / n / k);
  if (!(se > 0)) return { n, mean, se, t: 0, p: 1 };
  const t = mean / se, rand = seeded(seed);
  let asGood = 0;
  for (let b = 0; b < iters; b++) {
    let sum = 0, sq = 0;
    for (let j = 0; j < k; j++) { const y = m[(rand() * n) | 0]; sum += y; sq += y * y; }
    const mb = sum / k, sb = Math.sqrt(Math.max(0, sq / k - mb * mb) / (k - 1));
    const tb = sb > 0 ? (mb - mean) / sb : 0;
    if (sided === 2 ? Math.abs(tb) >= Math.abs(t) : tb >= t) asGood++;
  }
  return { n, mean, se, t, p: (asGood + 1) / (iters + 1) };
}

/**
 * verdict({ find, confirm }, { tests, confirms, block, sided }) → the stages and pass or fail.
 *   find     the first period:   p ≤ 5% and a positive mean after costs
 *   confirm  the second period:  p ≤ 5% ÷ confirmations opened so far
 *   pooled   both together:      p ≤ 5% ÷ every test ever registered
 * `confirm` is null when the theory stopped at `find`: the second period was never looked at.
 */
export function verdict({ find, confirm }, { tests, confirms, block = 1, sided = 1, iters = 20_000 }) {
  const look = (bets, mark, sides) => {
    const d = byDate(bets), opts = { block, sided: sides, iters: Math.max(iters, Math.ceil(40 / mark)) };
    const net = meanTest(d.map(r => r.net), opts);
    return { bets: bets.length, dates: d.length, gross: meanTest(d.map(r => r.gross), { ...opts, iters }), net, mark, pass: net.mean > 0 && net.p <= mark };
  };
  const out = { find: look(find, ALPHA, sided) };
  if (!confirm) return { ...out, pass: false };
  out.confirm = look(confirm, ALPHA / Math.max(1, confirms), 1);
  out.pooled = look([...find, ...confirm], ALPHA / tests, sided);
  return { ...out, pass: out.find.pass && out.confirm.pass && out.pooled.pass };
}
