// ══════════════════════════════════════════════════════════════════
// TOOL · does the score rank trades?   (offline — reads a results file)
//
//   node tools/analyze-ranking.js results/s1_F1-limit_..._4h_2020-01-01.json
//
// A gate is only meaningful if higher scores earn more. R1–R3 showed the
// composite score does not deliver that. This asks the next question:
// does ANY subset of the buckets rank, or is entry quality — as these
// detectors see it — simply not scoreable?
//
// It runs on the SAME trade population every time. Nothing here changes
// which trades were taken, so every alternative scoring is compared on
// identical outcomes; the only thing that varies is the ordering.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('usage: node tools/analyze-ranking.js <results.json>'); process.exit(1); }
const j = JSON.parse(fs.readFileSync(file, 'utf8'));
const trades = j.trades.filter(t => t.buckets);
if (!trades.length) { console.error('No bucket instrumentation in this run.'); process.exit(1); }

const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };

/**
 * Spearman rank correlation between a scoring and realized R.
 *
 * Rank correlation, not Pearson: we do not care whether score and R are
 * linearly related, only whether ranking by score orders the outcomes.
 * That is exactly what a gate does — it cuts the ranking somewhere.
 */
function spearman(xs, ys) {
  const rank = (a) => {
    const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    const r = new Array(a.length);
    for (let i = 0; i < idx.length;) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const avg = (i + j) / 2 + 1;              // average rank for ties
      for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs), ry = rank(ys);
  const mx = mean(rx), my = mean(ry);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < rx.length; i++) {
    num += (rx[i] - mx) * (ry[i] - my);
    dx += (rx[i] - mx) ** 2;
    dy += (ry[i] - my) ** 2;
  }
  return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}

// Standard error of Spearman's rho under the null, for n reasonably large.
const rhoSE = (n) => 1 / Math.sqrt(n - 1);

const R = trades.map(t => t.R);
const ids = Object.keys(trades[0].buckets);
const n = trades.length;
const se = rhoSE(n);

console.log(`\n⬡ RANKING · ${file}`);
console.log(`${n} trades · E[R] ${mean(R).toFixed(3)} · rho SE ≈ ${se.toFixed(3)} (|rho| under ~${(2 * se).toFixed(3)} is noise)\n`);

// ── The composite score, and the tiers it is built from ───────────
const candidates = [
  ['composite score', trades.map(t => t.score)],
  ['t1Norm',          trades.map(t => t.t1Norm ?? 0)],
  ['t2Norm',          trades.map(t => t.t2Norm ?? 0)],
  ['t3Norm',          trades.map(t => t.t3Norm ?? 0)],
];

// Each bucket alone, as its own ranking.
for (const id of ids) candidates.push([`  bucket: ${id}`, trades.map(t => t.buckets[id] ?? 0)]);

// A deliberately naive alternative: count how many buckets fired at all,
// ignoring every weight. If this ranks as well as the weighted score,
// the weights are carrying no information.
candidates.push(['unweighted bucket count', trades.map(t => ids.filter(i => (t.buckets[i] ?? 0) > 0).length)]);

console.log('scoring                          rho     verdict');
const rows = [];
for (const [name, xs] of candidates) {
  if (sd(xs) === 0) { console.log(`${name.padEnd(30)}     —     constant, cannot rank`); continue; }
  const rho = spearman(xs, R);
  rows.push({ name, rho });
  const verdict = Math.abs(rho) < 2 * se ? 'noise'
                : rho > 0 ? '← ranks POSITIVELY' : '← ranks INVERSELY';
  console.log(`${name.padEnd(30)} ${rho >= 0 ? '+' : ''}${rho.toFixed(3)}   ${verdict}`);
}

// ── Best achievable ranking from these buckets ────────────────────
// A greedy forward search: start from the single best-ranking bucket and
// keep adding whichever bucket most improves rho, using EQUAL weights.
// This is not a proposed scoring — it is an upper bound on how much
// ranking power the bucket set contains at all. If the greedy optimum is
// still noise, no reweighting of these buckets will produce a gate.
let chosen = [], bestRho = 0;
for (;;) {
  let bestAdd = null;
  for (const id of ids) {
    if (chosen.includes(id)) continue;
    const trial = [...chosen, id];
    const xs = trades.map(t => trial.reduce((s, i) => s + (t.buckets[i] ?? 0), 0));
    if (sd(xs) === 0) continue;
    const rho = spearman(xs, R);
    if (bestAdd === null || rho > bestAdd.rho) bestAdd = { id, rho };
  }
  if (!bestAdd || bestAdd.rho <= bestRho + 0.001) break;
  chosen = [...chosen, bestAdd.id];
  bestRho = bestAdd.rho;
}

console.log(`\n── UPPER BOUND (greedy, equal weights) ──────────────────────`);
console.log(`best subset: ${chosen.join(' + ') || '(none)'}`);
console.log(`rho = ${bestRho.toFixed(3)}  vs composite ${spearman(trades.map(t => t.score), R).toFixed(3)}`);
console.log(Math.abs(bestRho) < 2 * se
  ? `\n⚠ Even the best subset is inside noise. No reweighting of THESE buckets\n  produces a rankable score — the problem is the inputs, not the weights.`
  : `\n  A subset does rank. Reweighting is worth a designed experiment.`);

// ── Decile check on the winner ────────────────────────────────────
if (chosen.length) {
  const xs = trades.map(t => chosen.reduce((s, i) => s + (t.buckets[i] ?? 0), 0));
  const order = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  console.log(`\n  decile   n     E[R]`);
  for (let d = 0; d < 10; d++) {
    const seg = order.slice(Math.floor(d * n / 10), Math.floor((d + 1) * n / 10));
    if (!seg.length) continue;
    console.log(`  ${String(d + 1).padStart(4)}  ${String(seg.length).padStart(4)}   ${mean(seg.map(i => R[i])).toFixed(3).padStart(7)}`);
  }
}
console.log('');
