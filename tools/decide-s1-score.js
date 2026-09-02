// ══════════════════════════════════════════════════════════════════
// TOOL · the S1 scoring decision   (offline — reads a results file)
//
//   node tools/decide-s1-score.js [results.json]
//   default: results/s1_R4-4h-limit_..._4h_2020-01-01.json
//
// S1-VALIDATION §"What follows" #2 posed a designed experiment:
//
//   (a) a three-bucket score  cvdAlign + wyckoffPhase + macdResumption
//   (b) NO score — S1 as a pure veto filter (take every eligible signal)
//
// (b) is the honest baseline. (a) only earns its place if GATING on it
// produces expectancy that beats taking everything — and beats it by more
// than the sample's own noise. A score that ranks at rho ~= 0.10 can be a
// real ordering and still not clear that bar, because the gate shrinks n
// and widens the interval faster than it lifts the mean.
//
// This tool answers the only question that decides it: for each candidate
// scoring, does the best percentile gate beat the veto-only baseline with
// a paired-bootstrap CI on the DIFFERENCE that excludes zero?
//
// It runs on the surviving combination the R4 verdict identified —
// 4h · LONG · limit entry — because that is the only place S1 has an edge
// to gate at all. Pass --dir BOTH or --dir SHORT to inspect the others.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { bootstrapCI, summarize } from './harness/simulator.js';

// ── args ──────────────────────────────────────────────────────────
const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const DEFAULT = 'results/s1_R4-4h-limit_BTCUSDT-ETHUSDT-SOLUSDT-BNBUSDT-XRPUSDT-ADAUSDT-LINKUSDT-AVAXUSDT-DOGEUSDT_4h_2020-01-01.json';
const file = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : DEFAULT;
const dir  = (arg('dir', 'LONG')).toUpperCase();   // LONG | SHORT | BOTH

if (!fs.existsSync(file)) { console.error(`no such file: ${file}`); process.exit(1); }
const j = JSON.parse(fs.readFileSync(file, 'utf8'));

let trades = j.trades.filter(t => t.buckets);
if (dir !== 'BOTH') trades = trades.filter(t => t.dir === dir);
if (trades.length < 30) { console.error(`only ${trades.length} instrumented trades for dir=${dir} — too few.`); process.exit(1); }

const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

// ── the candidate scorings ────────────────────────────────────────
// Raw bucket-point sums, exactly as analyze-ranking's greedy search
// measured them, so the rho reported there is the rho gated here. The
// composite is carried along as the incumbent it must beat.
const B = (t, id) => t.buckets[id] ?? 0;
const scorings = {
  'three-bucket (cvd+wyckoff+macd)': (t) => B(t, 'cvdAlign') + B(t, 'wyckoffPhase') + B(t, 'macdResumption'),
  'composite (incumbent)':            (t) => t.score ?? 0,
  't3Norm (reward tier)':             (t) => t.t3Norm ?? 0,
};

// ── statistics ────────────────────────────────────────────────────
// Spearman rho — ordering, not linearity, because a gate only cuts a rank.
function spearman(xs, ys) {
  const rank = (a) => {
    const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    const r = new Array(a.length);
    for (let i = 0; i < idx.length;) {
      let k = i; while (k + 1 < idx.length && idx[k + 1][0] === idx[i][0]) k++;
      const avg = (i + k) / 2 + 1;
      for (let m = i; m <= k; m++) r[idx[m][1]] = avg;
      i = k + 1;
    }
    return r;
  };
  const rx = rank(xs), ry = rank(ys);
  const mx = mean(rx), my = mean(ry);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < rx.length; i++) { num += (rx[i]-mx)*(ry[i]-my); dx += (rx[i]-mx)**2; dy += (ry[i]-my)**2; }
  return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}

/**
 * Paired-bootstrap CI on (E[R | kept] − E[R | all]).
 *
 * The kept set is a SUBSET of the full population, so the two means are
 * not independent and an unpaired two-sample test would overstate the
 * evidence. Instead: resample the full population with replacement; in
 * each draw recompute the gate on the resampled scores, take the kept
 * subset by the SAME percentile rule, and record kept-mean − all-mean.
 * The CI is over that difference. If it excludes zero, gating adds value
 * beyond what reshuffling the same trades would produce by chance.
 */
function gateLiftCI(scores, R, keepFrac, iters = 3000, seed = 20260902) {
  const n = R.length;
  let x = seed >>> 0;
  const rand = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const diffs = [];
  const keepN = Math.max(1, Math.round(n * keepFrac));
  for (let b = 0; b < iters; b++) {
    const sc = new Array(n), rr = new Array(n);
    for (let i = 0; i < n; i++) { const k = (rand() * n) | 0; sc[i] = scores[k]; rr[i] = R[k]; }
    const order = sc.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]).map(([, i]) => i); // desc
    const kept = order.slice(0, keepN);
    const allMean = mean(rr);
    const keptMean = mean(kept.map(i => rr[i]));
    diffs.push(keptMean - allMean);
  }
  diffs.sort((a, b) => a - b);
  return {
    lo: +diffs[Math.floor(iters * 0.025)].toFixed(3),
    hi: +diffs[Math.floor(iters * 0.975)].toFixed(3),
    mid: +mean(diffs).toFixed(3),
  };
}

// ── report ────────────────────────────────────────────────────────
const R = trades.map(t => t.R);
const n = trades.length;
const base = summarize(trades);

console.log(`\n⬡ S1 SCORING DECISION · ${path.basename(file)}`);
console.log(`population: dir=${dir} · n=${n} · from ${j.from} → ${j.to} · ${j.tf} · entry ${j.exitMode ? '' : ''}${(file.includes('limit') ? 'limit' : file.includes('market') ? 'market' : '?')}`);
console.log(`\n── (b) VETO-ONLY BASELINE — take every eligible signal ──────`);
console.log(`E[R] ${base.expectancyR} · 95% CI [${base.ci95.lo}, ${base.ci95.hi}] · WR ${base.winRate}% · totalR ${base.totalR} · top trade ${(base.topTradeShare*100).toFixed(0)}%`);
console.log(`This is the number a score must beat. If nothing below beats it, S1 is a pure veto filter.`);

const KEEP = [0.9, 0.75, 0.66, 0.5, 0.33, 0.25];
let anyWins = false;
const summary = [];

for (const [name, fn] of Object.entries(scorings)) {
  const scores = trades.map(fn);
  const rho = spearman(scores, R);
  console.log(`\n── (a) ${name} ──`);
  console.log(`Spearman rho vs R = ${rho >= 0 ? '+' : ''}${rho.toFixed(3)}`);
  console.log(`keep    thresh     n    E[R]     95% CI (level)      lift vs baseline   CI(lift)`);

  for (const frac of KEEP) {
    const order = scores.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
    const keepN = Math.max(1, Math.round(n * frac));
    const keptIdx = order.slice(0, keepN);
    const thresh = scores[order[keepN - 1]];
    const kept = keptIdx.map(i => trades[i]);
    const s = summarize(kept);
    const lift = +(s.expectancyR - base.expectancyR).toFixed(3);
    const liftCI = gateLiftCI(scores, R, frac);
    const wins = liftCI.lo > 0;
    if (wins) anyWins = true;
    summary.push({ name, frac, n: s.n, eR: s.expectancyR, lift, liftCI, wins });
    console.log(
      `${String(Math.round(frac*100)).padStart(3)}%  ${String(thresh).padStart(7)}  ${String(s.n).padStart(5)}  ` +
      `${String(s.expectancyR).padStart(6)}  [${String(s.ci95.lo).padStart(6)}, ${String(s.ci95.hi).padStart(6)}]  ` +
      `${(lift>=0?'+':'')}${String(lift).padStart(6)}         [${String(liftCI.lo).padStart(6)}, ${String(liftCI.hi).padStart(6)}]${wins ? '  ← beats baseline' : ''}`
    );
  }
}

// ── verdict ───────────────────────────────────────────────────────
console.log(`\n── VERDICT ──────────────────────────────────────────────────`);
if (anyWins) {
  const best = summary.filter(s => s.wins).sort((a, b) => b.lift - a.lift)[0];
  console.log(`A gate DOES beat veto-only: ${best.name}, keep top ${Math.round(best.frac*100)}%,`);
  console.log(`lift +${best.lift}R with paired CI [${best.liftCI.lo}, ${best.liftCI.hi}] excluding zero.`);
  console.log(`→ option (a) is defensible. This is still a candidate, not a committed gate.`);
} else {
  console.log(`No candidate scoring's best gate beats the veto-only baseline with a`);
  console.log(`difference interval excluding zero. The lift is inside the sample's own noise.`);
  console.log(`→ option (b): S1 is a pure veto filter. Do not add a score or a gate.`);
}
console.log(`\nNothing was written to config.\n`);
