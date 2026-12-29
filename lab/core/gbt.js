// ══════════════════════════════════════════════════════════════════
// LAB · FAST LEARNERS FOR A NUMBER   (pure)
//
// Ridge regression and gradient-boosted trees for hundreds of thousands of rows.
// Both predict a number (squared error). The data is a list of columns, one
// Float32Array per input, plus the target. Settings are fixed by each theory
// before it runs; nothing here searches for them.
// ══════════════════════════════════════════════════════════════════

import { seeded } from '../../tools/lib/significance.js';

/** fitRidge(cols, y, { shrink }) → predict(row). shrink is the share of n added to the diagonal; inputs are standardised. */
export function fitRidge(cols, y, { shrink = 0.01 } = {}) {
  const n = y.length, k = cols.length, mu = cols.map(c => sum(c) / n), my = sum(y) / n;
  const sd = cols.map((c, j) => { let s = 0; for (let i = 0; i < n; i++) s += (c[i] - mu[j]) ** 2; return Math.sqrt(s / n) || 1; });
  const A = Array.from({ length: k }, () => new Float64Array(k)), b = new Float64Array(k);
  for (let p = 0; p < k; p++) {
    for (let q = p; q < k; q++) { let s = 0; for (let i = 0; i < n; i++) s += (cols[p][i] - mu[p]) * (cols[q][i] - mu[q]); A[p][q] = A[q][p] = s / n / sd[p] / sd[q]; }
    let s = 0;
    for (let i = 0; i < n; i++) s += (cols[p][i] - mu[p]) * (y[i] - my);
    b[p] = s / n / sd[p];
    A[p][p] += shrink;
  }
  for (let i = 0; i < k; i++) for (let r = i + 1; r < k; r++) {      // the matrix is positive definite: no pivoting needed
    const f = A[r][i] / A[i][i];
    for (let c = i; c < k; c++) A[r][c] -= f * A[i][c];
    b[r] -= f * b[i];
  }
  const w = new Float64Array(k);
  for (let i = k - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < k; c++) s -= A[i][c] * w[c]; w[i] = s / A[i][i]; }
  const predict = (row) => { let s = my; for (let j = 0; j < k; j++) s += w[j] * (row[j] - mu[j]) / sd[j]; return s; };
  predict.weights = Array.from(w);
  return predict;
}
function sum(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; }

const BINS = 64;

/**
 * fitBoost(cols, y, { trees, rate, depth, minLeaf, rows, seed }) → predict(row)
 * Each tree sees a random share `rows` of the data and splits on 64 quantile bins.
 * predict.gain[j] is the share of the improvement that input j brought.
 */
export function fitBoost(cols, y, { trees = 200, rate = 0.05, depth = 3, minLeaf = 1000, rows = 0.5, seed = 11 } = {}) {
  const n = y.length, k = cols.length, rand = seeded(seed), base = sum(y) / n;
  const edges = cols.map(c => {
    const step = Math.max(1, Math.floor(n / 50_000)), s = new Float32Array(Math.ceil(n / step));
    for (let i = 0, j = 0; i < n; i += step) s[j++] = c[i];
    s.sort();
    return Float32Array.from(new Set(Array.from({ length: BINS - 1 }, (_, b) => s[Math.floor(((b + 1) * s.length) / BINS)])));
  });
  const bins = cols.map((c, j) => {
    const e = edges[j], out = new Uint8Array(n);
    for (let i = 0; i < n; i++) { let lo = 0, hi = e.length; const v = c[i]; while (lo < hi) { const m = (lo + hi) >> 1; if (v > e[m]) lo = m + 1; else hi = m; } out[i] = lo; }
    return out;
  });
  const err = Float64Array.from(y, v => v - base), model = [], gain = new Float64Array(k), idx = new Int32Array(n);
  const G = new Float64Array(BINS), C = new Int32Array(BINS);
  const grow = (from, to, level) => {
    let total = 0;
    const m = to - from;
    for (let p = from; p < to; p++) total += err[idx[p]];
    let top = null;
    if (level < depth && m >= 2 * minLeaf) for (let j = 0; j < k; j++) {
      const b = bins[j];
      G.fill(0); C.fill(0);
      for (let p = from; p < to; p++) { const i = idx[p]; G[b[i]] += err[i]; C[b[i]]++; }
      for (let q = 0, g = 0, c = 0; q < edges[j].length; q++) {
        g += G[q]; c += C[q];
        if (c < minLeaf || m - c < minLeaf) continue;
        const s = g * g / c + (total - g) ** 2 / (m - c) - total * total / m;
        if (!top || s > top.s) top = { s, j, q };
      }
    }
    if (!top) return { value: rate * total / Math.max(1, m) };
    gain[top.j] += top.s;
    const b = bins[top.j];
    let mid = from;
    for (let p = from; p < to; p++) if (b[idx[p]] <= top.q) { const t = idx[p]; idx[p] = idx[mid]; idx[mid++] = t; }
    return { j: top.j, q: top.q, at: edges[top.j][top.q], left: grow(from, mid, level + 1), right: grow(mid, to, level + 1) };
  };
  for (let t = 0; t < trees; t++) {
    let m = 0;
    for (let i = 0; i < n; i++) if (rand() < rows) idx[m++] = i;
    const tree = grow(0, m, 0);
    for (let i = 0; i < n; i++) { let d = tree; while (d.left) d = bins[d.j][i] <= d.q ? d.left : d.right; err[i] -= d.value; }
    model.push(tree);
  }
  const predict = (row) => { let s = base; for (let d of model) { while (d.left) d = row[d.j] <= d.at ? d.left : d.right; s += d.value; } return s; };
  const all = sum(gain) || 1;
  predict.gain = Array.from(gain, g => g / all);
  return predict;
}
