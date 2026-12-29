// ══════════════════════════════════════════════════════════════════
// LAB · SMALL MODELS              (pure)
//
// Two standard learners for "will this go up?", written out so a result can be
// reproduced without any library: logistic regression with a fixed shrinkage,
// and gradient-boosted trees of depth two. No settings are searched.
// X is an array of feature rows, y holds 0 or 1.
// ══════════════════════════════════════════════════════════════════

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

function solve(A, b) {                                    // Gaussian elimination, small systems
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = i + 1; r < n; r++) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let c = i + 1; c < n; c++) s -= M[i][c] * x[c]; x[i] = s / M[i][i]; }
  return x;
}

/** fitLogistic(X, y, { ridge }) → predict(row). Features are standardised on the training rows; the intercept isn't shrunk. */
export function fitLogistic(X, y, { ridge = 1 } = {}) {
  const n = X.length, k = X[0].length;
  const mu = Array.from({ length: k }, (_, j) => X.reduce((s, r) => s + r[j], 0) / n);
  const sd = mu.map((m, j) => Math.sqrt(X.reduce((s, r) => s + (r[j] - m) ** 2, 0) / n) || 1);
  const Z = X.map(r => [1, ...r.map((v, j) => (v - mu[j]) / sd[j])]);
  let w = new Array(k + 1).fill(0);
  for (let it = 0; it < 12; it++) {                        // Newton steps
    const g = w.map((v, j) => (j ? -ridge * v : 0)), H = w.map((_, i) => w.map((__, j) => (i === j && i ? ridge : 0)));
    for (let r = 0; r < n; r++) {
      const z = Z[r], p = sigmoid(z.reduce((s, v, j) => s + v * w[j], 0)), q = p * (1 - p);
      for (let i = 0; i <= k; i++) { g[i] += (y[r] - p) * z[i]; for (let j = 0; j <= k; j++) H[i][j] += q * z[i] * z[j]; }
    }
    const d = solve(H, g);
    w = w.map((v, i) => v + d[i]);
    if (Math.max(...d.map(Math.abs)) < 1e-8) break;
  }
  return (row) => sigmoid(w[0] + row.reduce((s, v, j) => s + w[j + 1] * (v - mu[j]) / sd[j], 0));
}

/** fitTrees(X, y, { trees, rate, bins, minLeaf }) → predict(row). Depth two, log loss, splits on training quantiles. */
export function fitTrees(X, y, { trees = 100, rate = 0.03, bins = 32, minLeaf = 200 } = {}) {
  const n = X.length, k = X[0].length;
  const edges = Array.from({ length: k }, (_, j) => {
    const s = Float64Array.from(X, r => r[j]).sort();
    return [...new Set(Array.from({ length: bins - 1 }, (_, b) => s[Math.floor(((b + 1) * n) / bins)]))];
  });
  const bin = X.map(r => r.map((v, j) => { let b = 0; while (b < edges[j].length && v > edges[j][b]) b++; return b; }));
  const base = Math.log((y.reduce((a, b) => a + b, 0) + 1) / (n - y.reduce((a, b) => a + b, 0) + 1));
  const F = new Float64Array(n).fill(base), model = [];
  const best = (rows, g, h) => {
    let G = 0, H = 0, top = null;
    for (const i of rows) { G += g[i]; H += h[i]; }
    for (let j = 0; j < k; j++) {
      const sg = new Float64Array(bins), sh = new Float64Array(bins), c = new Int32Array(bins);
      for (const i of rows) { const b = bin[i][j]; sg[b] += g[i]; sh[b] += h[i]; c[b]++; }
      let gl = 0, hl = 0, cl = 0;
      for (let b = 0; b < edges[j].length; b++) {
        gl += sg[b]; hl += sh[b]; cl += c[b];
        if (cl < minLeaf || rows.length - cl < minLeaf) continue;
        const gain = gl * gl / hl + (G - gl) ** 2 / (H - hl) - G * G / H;
        if (!top || gain > top.gain) top = { gain, j, b };
      }
    }
    return { split: top, value: H > 0 ? G / H : 0 };
  };
  const all = Array.from({ length: n }, (_, i) => i);
  for (let t = 0; t < trees; t++) {
    const g = new Float64Array(n), h = new Float64Array(n);
    for (let i = 0; i < n; i++) { const p = sigmoid(F[i]); g[i] = y[i] - p; h[i] = p * (1 - p); }
    const grow = (rows, depth) => {
      const { split, value } = best(rows, g, h);
      if (!split || depth === 2) return { value: rate * value, rows };
      return { ...split, left: grow(rows.filter(i => bin[i][split.j] <= split.b), depth + 1), right: grow(rows.filter(i => bin[i][split.j] > split.b), depth + 1) };
    };
    const strip = (node) => {
      if (node.rows) { for (const i of node.rows) F[i] += node.value; return node.value; }
      return { j: node.j, at: edges[node.j][node.b], left: strip(node.left), right: strip(node.right) };
    };
    model.push(strip(grow(all, 0)));
  }
  return (row) => sigmoid(model.reduce((s, node) => { while (typeof node === 'object') node = row[node.j] <= node.at ? node.left : node.right; return s + node; }, base));
}
