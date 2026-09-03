// ══════════════════════════════════════════════════════════════════
// TOOL · the S4 scoring decision   (offline — reads a results file)
//
//   node tools/decide-s4-score.js [results.json] [--dir LONG|SHORT|BOTH]
//   default: the 1h majors run (S4's strongest score-band separation)
//
// Same two-flag test as decide-s3-score.js, because S4's veto-only baseline
// is also negative — a gate must clear BOTH bars:
//
//   (1) BEATS BASELINE — paired-bootstrap lift CI on (E[R|kept] − E[R|all])
//       excludes zero. The score carries real ordering.
//   (2) TRADEABLE — the GATED population's own level CI excludes zero on the
//       POSITIVE side. Only this makes S4 a signal you could run.
//
// The difference from S3 is what the runs already hint at: S3's score ranked
// but could not lift the fade across zero, so it retired. S4's TOP score
// bands are already POSITIVE (1h: the 40–50 band is +0.234, WR 47%), so a
// gate has a real chance of clearing (2). If it does, S4 is the first
// score-gated scenario in the project — the score-then-gate case the whole
// architecture assumed and none of S1–S3 delivered.
//
// Candidate scorings are the order-flow signals the doc called load-bearing
// and the runs confirmed as the discriminators: absorption (the 20-pt
// bucket S4 exists for), CHoCH, CVD divergence. Nothing is written to config
// (the no-gate-promotion rule) — a passing gate is a CANDIDATE a human
// promotes deliberately.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { summarize } from './harness/simulator.js';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const DEFAULT = 'results/s4_S4R1-maj-1h_BTCUSDT-ETHUSDT-SOLUSDT_1h_2020-01-01.json';
const file = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : DEFAULT;
const dir  = (arg('dir', 'BOTH')).toUpperCase();

if (!fs.existsSync(file)) { console.error(`no such file: ${file}`); process.exit(1); }
const j = JSON.parse(fs.readFileSync(file, 'utf8'));

let trades = j.trades.filter(t => t.buckets);
if (dir !== 'BOTH') trades = trades.filter(t => t.dir === dir);
if (trades.length < 30) { console.error(`only ${trades.length} instrumented trades for dir=${dir} — too few.`); process.exit(1); }

const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const B = (t, id) => t.buckets[id] ?? 0;

const scorings = {
  'absorptionAtLevel only':        (t) => B(t, 'absorptionAtLevel'),
  'absorption + choch':            (t) => B(t, 'absorptionAtLevel') + B(t, 'chochConfirm'),
  'absorption + choch + cvdDiv':   (t) => B(t, 'absorptionAtLevel') + B(t, 'chochConfirm') + B(t, 'cvdDivergence'),
  'orderflow (abs+choch+cvd+fvg)': (t) => B(t, 'absorptionAtLevel') + B(t, 'chochConfirm') + B(t, 'cvdDivergence') + B(t, 'reclaimFVG'),
  'composite (incumbent)':         (t) => t.score ?? 0,
};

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

function gateLiftCI(scores, R, keepFrac, iters = 3000, seed = 20260904) {
  const n = R.length;
  let x = seed >>> 0;
  const rand = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const diffs = [];
  const keepN = Math.max(1, Math.round(n * keepFrac));
  for (let b = 0; b < iters; b++) {
    const sc = new Array(n), rr = new Array(n);
    for (let i = 0; i < n; i++) { const k = (rand() * n) | 0; sc[i] = scores[k]; rr[i] = R[k]; }
    const order = sc.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]).map(([, i]) => i);
    const kept = order.slice(0, keepN);
    diffs.push(mean(kept.map(i => rr[i])) - mean(rr));
  }
  diffs.sort((a, b) => a - b);
  return {
    lo: +diffs[Math.floor(iters * 0.025)].toFixed(3),
    hi: +diffs[Math.floor(iters * 0.975)].toFixed(3),
    mid: +mean(diffs).toFixed(3),
  };
}

const R = trades.map(t => t.R);
const n = trades.length;
const base = summarize(trades);
const entryModel = j.entryMode ?? (file.includes('limit') ? 'limit' : 'market');

console.log(`\n⬡ S4 SCORING DECISION · ${path.basename(file)}`);
console.log(`population: dir=${dir} · n=${n} · ${j.from} → ${j.to} · ${j.tf} · entry ${entryModel}`);
console.log(`\n── VETO-ONLY BASELINE — take every eligible signal ──────────`);
console.log(`E[R] ${base.expectancyR} · 95% CI [${base.ci95.lo}, ${base.ci95.hi}] · WR ${base.winRate}% · totalR ${base.totalR} · top trade ${(base.topTradeShare*100).toFixed(0)}%`);
console.log(base.ci95.hi < 0
  ? `Baseline is a significant ANTI-edge. A gate must BEAT it AND lift the kept set across zero.`
  : `Baseline does not exclude zero on the negative side; a gate must still lift the kept set to a positive level CI.`);

// Absorption fires rarely, so the useful gates are at the TOP of the score —
// smaller keep fractions than S3 needed.
const KEEP = [0.5, 0.33, 0.25, 0.15, 0.1, 0.05, 0.03];
let anyBeats = false, anyTradeable = false;
const summary = [];

for (const [name, fn] of Object.entries(scorings)) {
  const scores = trades.map(fn);
  const rho = spearman(scores, R);
  console.log(`\n── ${name} ──`);
  console.log(`Spearman rho vs R = ${rho >= 0 ? '+' : ''}${rho.toFixed(3)}`);
  console.log(`keep    thresh     n    E[R]     95% CI (level)      lift    CI(lift)          flags`);

  for (const frac of KEEP) {
    const order = scores.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
    const keepN = Math.max(1, Math.round(n * frac));
    const keptIdx = order.slice(0, keepN);
    const thresh = scores[order[keepN - 1]];
    const kept = keptIdx.map(i => trades[i]);
    const s = summarize(kept);
    const lift = +(s.expectancyR - base.expectancyR).toFixed(3);
    const liftCI = gateLiftCI(scores, R, frac);
    const beats = liftCI.lo > 0;
    const tradeable = s.ci95.lo > 0;
    if (beats) anyBeats = true;
    if (beats && tradeable) anyTradeable = true;
    summary.push({ name, frac, n: s.n, eR: s.expectancyR, levelCI: s.ci95, lift, liftCI, beats, tradeable });
    const flag = (beats ? '↑beats' : '') + (beats && tradeable ? ' ✓TRADEABLE' : tradeable ? ' (level>0)' : '');
    console.log(
      `${String(Math.round(frac*100)).padStart(3)}%  ${String(thresh).padStart(7)}  ${String(s.n).padStart(5)}  ` +
      `${String(s.expectancyR).padStart(6)}  [${String(s.ci95.lo).padStart(6)}, ${String(s.ci95.hi).padStart(6)}]  ` +
      `${(lift>=0?'+':'')}${String(lift).padStart(6)}  [${String(liftCI.lo).padStart(6)}, ${String(liftCI.hi).padStart(6)}]  ${flag}`
    );
  }
}

console.log(`\n── VERDICT ──────────────────────────────────────────────────`);
if (anyTradeable) {
  const best = summary.filter(s => s.beats && s.tradeable).sort((a, b) => b.eR - a.eR)[0];
  console.log(`A gate RESCUES S4 on this population: ${best.name}, keep top ${Math.round(best.frac*100)}% (n=${best.n}).`);
  console.log(`Gated E[R] ${best.eR} with level CI [${best.levelCI.lo}, ${best.levelCI.hi}] (clears zero),`);
  console.log(`and lift +${best.lift}R with paired CI [${best.liftCI.lo}, ${best.liftCI.hi}] (beats baseline).`);
  console.log(`→ a score-gated S4 is defensible HERE — the project's FIRST. Still a CANDIDATE,`);
  console.log(`  not a committed gate; it must hold on other TFs/symbols and out-of-sample first.`);
} else if (anyBeats) {
  const b = summary.filter(s => s.beats).sort((a, b) => b.eR - a.eR)[0];
  console.log(`A gate RANKS (some lift CI excludes zero) but the best gated E[R] is still ${b.eR}`);
  console.log(`[${b.levelCI.lo}, ${b.levelCI.hi}] — not yet across zero on this population.`);
  console.log(`→ the score is real but has not (yet) cleared the tradeable bar here. Check other TFs.`);
} else {
  console.log(`No candidate scoring beats the veto-only baseline with a lift CI excluding zero.`);
  console.log(`→ no gate on this population.`);
}
console.log(`\nNothing was written to config.\n`);
