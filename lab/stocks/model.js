// ══════════════════════════════════════════════════════════════════
// LAB · STOCK RANKING MODEL, SHARED PARTS   (pure)
//
// What the stock models have in common: each stock's own movement, its peers, inputs
// as ranks, two learners whose ranks are averaged, and a book with equal money long and
// short that is spread over five groups of market sensitivity.
// ══════════════════════════════════════════════════════════════════

import { fitBoost, fitRidge } from '../core/gbt.js';

const PEERS = 10, WINDOW = 60, GROUPS = 5;

/**
 * describe(view, names, n) → [{ name, r, night, day, own, beta }] for the names with n full sessions.
 * r is the log return per session (n − 1 of them, oldest first), split into night (close to open) and
 * day (open to close). beta is the slope on the average stock over 60 sessions, own is what beta leaves.
 */
export function describe(view, names, n) {
  const rows = [], m = n - 1;
  for (const name of names) {
    const c = view.tail(name, 'c', n), o = view.tail(name, 'o', n);
    if (!c || !o) continue;
    const r = new Float64Array(m), night = new Float64Array(m), day = new Float64Array(m);
    for (let i = 0; i < m; i++) { night[i] = Math.log(o[i + 1] / c[i]); day[i] = Math.log(c[i + 1] / o[i + 1]); r[i] = night[i] + day[i]; }
    rows.push({ name, r, night, day });
  }
  if (rows.length < 100) return [];
  const market = new Float64Array(m);
  for (const x of rows) for (let i = 0; i < m; i++) market[i] += x.r[i] / rows.length;
  let mm = 0, vv = 0;
  for (let i = m - WINDOW; i < m; i++) mm += market[i] / WINDOW;
  for (let i = m - WINDOW; i < m; i++) vv += (market[i] - mm) ** 2;
  for (const x of rows) {
    let mr = 0, cov = 0;
    for (let i = m - WINDOW; i < m; i++) mr += x.r[i] / WINDOW;
    for (let i = m - WINDOW; i < m; i++) cov += (x.r[i] - mr) * (market[i] - mm);
    x.beta = cov / vv;
    x.own = x.r.map((v, i) => v - x.beta * market[i]);
  }
  return rows;
}

/** The ten stocks whose own movement went most together with each stock's over 60 sessions: Map(sym → [sym]). */
export function peersOf(rows) {
  const z = rows.map(x => {
    const e = x.own.slice(-WINDOW), avg = sum(e) / WINDOW, len = Math.sqrt(e.reduce((s, v) => s + (v - avg) ** 2, 0)) || 1;
    return Float32Array.from(e, v => (v - avg) / len);
  });
  const best = rows.map(() => []);
  const offer = (i, j, c) => { const b = best[i]; if (b.length < PEERS || c > b[b.length - 1].c) { let p = b.length; while (p && b[p - 1].c < c) p--; b.splice(p, 0, { j, c }); if (b.length > PEERS) b.pop(); } };
  for (let i = 0; i < z.length; i++) for (let j = i + 1; j < z.length; j++) {
    const a = z[i], b = z[j];
    let c = 0;
    for (let k = 0; k < WINDOW; k++) c += a[k] * b[k];
    offer(i, j, c); offer(j, i, c);
  }
  return new Map(rows.map((x, i) => [x.name.sym, best[i].map(p => rows[p.j].name.sym)]));
}

/** Average of a value over each stock's peers; NaN when fewer than five have one. values: Map(sym → number) */
export function peerMean(peers, sym, values) {
  let s = 0, n = 0;
  for (const p of peers.get(sym) ?? []) { const v = values.get(p); if (Number.isFinite(v)) { s += v; n++; } }
  return n >= 5 ? s / n : NaN;
}

/** Ranks from −0.5 to 0.5; equal values share the middle of their places; a missing value becomes 0, the middle. */
export function ranks(v) {
  const o = [];
  for (let i = 0; i < v.length; i++) if (Number.isFinite(v[i])) o.push(i);
  o.sort((a, b) => v[a] - v[b]);
  const out = new Float32Array(v.length), n = o.length - 1;
  for (let i = 0; i <= n;) {
    let j = i;
    while (j < n && v[o[j + 1]] === v[o[i]]) j++;
    for (let k = i; k <= j; k++) out[o[k]] = n ? (i + j) / 2 / n - 0.5 : 0;
    i = j + 1;
  }
  return out;
}

/** examples: [{ x: [Float32Array per input], y: Float32Array }], one entry per date → score(x, count) → average rank of both learners. */
export function fitBoth(examples) {
  const n = examples.reduce((s, e) => s + e.y.length, 0), k = examples[0].x.length, cols = Array.from({ length: k }, () => new Float32Array(n)), y = new Float32Array(n);
  let at = 0;
  for (const e of examples) { e.x.forEach((c, j) => cols[j].set(c, at)); y.set(e.y, at); at += e.y.length; }
  const both = [fitRidge(cols, y, { shrink: 0.01 }), fitBoost(cols, y, { trees: 100, rate: 0.05, depth: 3, minLeaf: 500, rows: 1 })];
  const score = (x, count) => {
    const [a, b] = both.map(predict => ranks(Array.from({ length: count }, (_, i) => predict(x.map(c => c[i])))));
    return a.map((v, i) => v + b[i]);
  };
  return Object.assign(score, { weights: both[0].weights, gain: both[1].gain, rows: n });
}

/** What the learners predict: each stock's return beyond that date's average, cut at ±limit. Rows without a return are dropped. */
export function example(x, returns, limit) {
  const keep = [], y = [];
  returns.forEach((r, i) => { if (Number.isFinite(r)) { keep.push(i); y.push(r); } });
  const avg = sum(y) / y.length;
  return { x: x.map(c => Float32Array.from(keep, i => c[i])), y: Float32Array.from(y, r => Math.max(-limit, Math.min(limit, r - avg))) };
}

/** rows: [{ sym, beta, score }] → { sym: weight }. In each of five beta groups the `each` best are bought and the `each` worst sold; sizes add up to 1. */
export function balanced(rows, each) {
  const r = [...rows].sort((a, b) => a.beta - b.beta || (a.sym < b.sym ? -1 : 1)), w = {};
  if (r.length < GROUPS * each * 4) return null;
  for (let g = 0; g < GROUPS; g++) {
    const part = r.slice(Math.floor((g * r.length) / GROUPS), Math.floor(((g + 1) * r.length) / GROUPS)).sort((a, b) => b.score - a.score || (a.sym < b.sym ? -1 : 1));
    for (const x of part.slice(0, each)) w[x.sym] = 0.5 / each / GROUPS;
    for (const x of part.slice(-each)) w[x.sym] = -0.5 / each / GROUPS;
  }
  return w;
}

/** Remembers one value per key: for facts by date and models by quarter. */
export const memo = (make) => { const seen = new Map(); return (key) => { if (!seen.has(key)) seen.set(key, make(key)); return seen.get(key); }; };
export const quarterOf = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1); };
export const sum = (a) => { let s = 0; for (const v of a) s += v; return s; };
export const spread = (a) => { const m = sum(a) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
