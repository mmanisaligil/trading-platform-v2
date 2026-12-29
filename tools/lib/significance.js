// ══════════════════════════════════════════════════════════════════
// TOOLS · SIGNIFICANCE MATHS   (pure)
//
// The deflated Sharpe ratio (Bailey & López de Prado 2014) and day-clustered
// resampling. Used by tools/stat-harden.js, whose published numbers
// (docs/STAT-HARDENING-FINDINGS.md) came from these functions, and by
// tools/equity-p2.js.
// ══════════════════════════════════════════════════════════════════

const EULER = 0.5772156649015329;

// ── numerics ───────────────────────────────────────────────────────
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
export function moments(a) {
  const n = a.length, m = mean(a);
  let s2 = 0, s3 = 0, s4 = 0;
  for (const x of a) { const d = x - m; s2 += d * d; s3 += d * d * d; s4 += d * d * d * d; }
  const varr = s2 / n, sd = Math.sqrt(varr);
  return { n, mean: m, sd, skew: sd > 0 ? (s3 / n) / sd ** 3 : 0, kurt: sd > 0 ? (s4 / n) / sd ** 4 : 3 };
}
function erf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
export const normalCdf = x => 0.5 * (1 + erf(x / Math.SQRT2));
export function normalInv(p) {
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const plow = 0.02425, phigh = 1 - plow;
  let q, r;
  if (p < plow) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p <= phigh) { q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

/** Expected maximum of n independent standard normals (the DSR's approximation). */
export const expectedMaxZ = (n) => (1 - EULER) * normalInv(1 - 1 / n) + EULER * normalInv(1 - 1 / (n * Math.E));

/** P(true Sharpe > 0) for a return series after paying for `trials` tries whose Sharpes spread by `sdSharpe`. */
export function deflatedSharpe(values, { trials, sdSharpe }) {
  const m = moments(values), sharpe = m.sd > 0 ? m.mean / m.sd : 0, sr0 = sdSharpe * expectedMaxZ(trials);
  const denom = Math.sqrt(1 - m.skew * sharpe + ((m.kurt - 1) / 4) * sharpe * sharpe);
  return { sharpe, sr0, n: m.n, dsr: normalCdf(((sharpe - sr0) * Math.sqrt(m.n - 1)) / denom) };
}

/** Seeded xorshift32 → () => [0, 1). */
export function seeded(seed) {
  let x = seed >>> 0;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}

/** 95% interval of the mean when whole clusters are resampled. clusters: arrays of values. */
export function clusterCI(clusters, { iters = 2000, seed = 12345 } = {}) {
  const k = clusters.length;
  if (k < 2) return null;
  const rand = seeded(seed), sum = clusters.map(c => c.reduce((s, v) => s + v, 0)), size = clusters.map(c => c.length);
  const means = new Float64Array(iters);
  for (let b = 0; b < iters; b++) {
    let s = 0, n = 0;
    for (let i = 0; i < k; i++) { const j = (rand() * k) | 0; s += sum[j]; n += size[j]; }
    means[b] = s / n;
  }
  means.sort();
  return { lo: means[Math.floor(iters * 0.025)], hi: means[Math.floor(iters * 0.975)] };
}

/** One-sided p: the share of resamples of whole clusters whose mean is not above zero. */
export function clusterP(clusters, { iters = 5000, seed = 12345 } = {}) {
  const k = clusters.length;
  if (k < 2) return null;
  const rand = seeded(seed), sum = clusters.map(c => c.reduce((s, v) => s + v, 0));
  let not = 0;
  for (let b = 0; b < iters; b++) {
    let s = 0;
    for (let i = 0; i < k; i++) s += sum[(rand() * k) | 0];
    if (s <= 0) not++;                                      // the mean and the sum share their sign
  }
  return not / iters;
}

/** Every way to take k of the items 0..n-1. */
export function combinations(n, k) {
  const out = [];
  const step = (from, picked) => {
    if (picked.length === k) { out.push(picked); return; }
    for (let i = from; i <= n - (k - picked.length); i++) step(i + 1, [...picked, i]);
  };
  step(0, []);
  return out;
}

/**
 * Combinatorially symmetric cross-validation (Bailey, Borwein, López de Prado, Zhu 2015).
 * folds[strategy][fold] = { sum, n } of R. Half the folds pick the best mean R, the other half score the pick.
 * → { splits, pbo: share where the pick lands below the middle rank, positive: share where it makes money, meanR }
 */
export function selectionTest(folds) {
  const S = folds[0].length, half = combinations(S, S / 2);
  const meanOver = (row, ids) => { let s = 0, n = 0; for (const i of ids) { s += row[i].sum; n += row[i].n; } return n ? s / n : 0; };
  let below = 0, positive = 0, total = 0;
  const picks = folds.map(() => 0);
  for (const train of half) {
    const test = folds[0].map((_, i) => i).filter(i => !train.includes(i));
    const seen = folds.map(row => meanOver(row, train)), unseen = folds.map(row => meanOver(row, test));
    const best = seen.indexOf(Math.max(...seen)), r = unseen[best];
    const rank = unseen.filter(x => x < r).length + 1;      // 1 = worst
    if (rank / (folds.length + 1) < 0.5) below++;
    if (r > 0) positive++;
    total += r; picks[best]++;
  }
  return { splits: half.length, pbo: below / half.length, positive: positive / half.length, meanR: total / half.length, picks };
}
