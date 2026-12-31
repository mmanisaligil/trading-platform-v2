// ══════════════════════════════════════════════════════════════════
// TOOL · statistical hardening  (offline — reads a family of results files)
//
//   node tools/stat-harden.js --candidate S2 \
//     results/s1_WF-S1_*.json results/s2_WF-S2_*.json results/s3_S3R1_*.json …
//
// We measured ~8 directional scenarios × several configs each, then crowned S2.
// That selection is the problem: the best of many trials has an inflated Sharpe
// under the null even with zero skill. This asks whether S2 survives once the
// number of trials and the non-normal return shape are paid for. Two lenses:
//
//   1. DEFLATED SHARPE RATIO (Bailey & López de Prado 2014). Discounts the
//      observed per-trade Sharpe by SR0 — the EXPECTED MAXIMUM Sharpe across N
//      independent trials under the null — and by the skew/kurtosis of the
//      returns (the Lo variance of the Sharpe estimator). DSR = P(true SR > 0)
//      after that discount; > 0.95 ⇒ significant at 5%.
//
//   2. MULTIPLE-TESTING correction on one-sided bootstrap p-values across the
//      family: Bonferroni (FWER) and Benjamini-Hochberg (FDR). Does S2's edge
//      survive when every scenario we tried counts as a hypothesis?
//
// Declared approximation: the Sharpe is PER-TRADE (T = trade count), a common
// metric across scenarios with different horizons — not a calendar-annualized
// equity-curve Sharpe (which would need a simulated book per scenario). The two
// lenses are consistent internally; read them as a family-level sanity test,
// not a single p-value oracle. Trades are treated iid (non-overlapping per
// symbol); serial dependence would widen intervals — a block bootstrap is the
// stricter follow-up.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { arg } from './lib/args.js';
import { moments, normalCdf, expectedMaxZ } from './lib/significance.js';

const candidateCode = (arg('candidate', 'S2')).toUpperCase();
const files = process.argv.slice(2).filter(a => a.endsWith('.json') && fs.existsSync(a));
if (files.length < 2) { console.error('usage: node tools/stat-harden.js --candidate S2 <file1.json> <file2.json> …'); process.exit(1); }

// one-sided bootstrap p-value: P(resample mean ≤ 0). Seeded xorshift (matches simulator.js).
function bootstrapP(values, iters = 5000, seed = 12345) {
  const n = values.length; if (n < 2) return null;
  let x = seed >>> 0; const rand = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  let le0 = 0;
  for (let b = 0; b < iters; b++) { let s = 0; for (let i = 0; i < n; i++) s += values[(rand() * n) | 0]; if (s / n <= 0) le0++; }
  return le0 / iters;
}

// ── load the family ────────────────────────────────────────────────
const trials = files.map(f => {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  const code = (path.basename(f).match(/^(s\d+)_/i)?.[1] ?? path.basename(f, '.json')).toUpperCase();
  const rs = (j.trades ?? []).map(t => t.R).filter(Number.isFinite);
  const m = moments(rs);
  const sharpe = m.sd > 0 ? m.mean / m.sd : 0;               // per-trade Sharpe
  return { code, file: path.basename(f), ...m, sharpe, p: bootstrapP(rs) };
}).filter(t => t.n >= 2);

trials.sort((a, b) => b.sharpe - a.sharpe);
const N = trials.length;

console.log(`\n⬡ STATISTICAL HARDENING · family of ${N} directional trials · candidate ${candidateCode}`);
console.log(`(per-trade Sharpe; one-sided bootstrap p = P(mean R ≤ 0); trades treated iid)\n`);
console.log(`code   n      meanR    sd    Sharpe    skew   kurt    p(raw)`);
for (const t of trials) {
  console.log(`${t.code.padEnd(5)} ${String(t.n).padStart(5)}  ${t.mean.toFixed(3).padStart(7)} ${t.sd.toFixed(2).padStart(5)}  ${t.sharpe.toFixed(3).padStart(7)}  ${t.skew.toFixed(2).padStart(6)} ${t.kurt.toFixed(1).padStart(6)}  ${t.p.toFixed(4).padStart(7)}`);
}

// ── 1 · Deflated Sharpe for the candidate ──────────────────────────
const cand = trials.find(t => t.code === candidateCode);
if (!cand) { console.error(`\ncandidate ${candidateCode} not in the family`); process.exit(1); }
const sharpes = trials.map(t => t.sharpe);
const varSR = moments(sharpes).sd ** 2;                       // dispersion of trial Sharpes
const sdSR = Math.sqrt(varSR);

// Bailey & López de Prado: SR0 = sd(SR) · E[max of N standard normals]
const expectedMaxSharpe = (nTrials) => sdSR * expectedMaxZ(nTrials);
function dsr(SR, m, nTrials) {
  const SR0 = expectedMaxSharpe(nTrials);
  const denom = Math.sqrt(1 - m.skew * SR + ((m.kurt - 1) / 4) * SR * SR);
  const z = ((SR - SR0) * Math.sqrt(m.n - 1)) / denom;
  return { SR0, z, dsr: normalCdf(z) };
}

console.log(`\n── 1 · DEFLATED SHARPE (candidate ${candidateCode}) ─────────────────`);
console.log(`observed per-trade Sharpe ${cand.sharpe.toFixed(3)} · T ${cand.n} · skew ${cand.skew.toFixed(2)} · kurt ${cand.kurt.toFixed(1)}`);
console.log(`dispersion of trial Sharpes sd(SR) ${sdSR.toFixed(3)} across ${N} trials\n`);
console.log(`  N trials   SR0 (null max)   DSR = P(SR>0)   verdict`);
for (const nT of [N, 20, 40, 100]) {
  const r = dsr(cand.sharpe, cand, nT);
  const v = r.dsr >= 0.95 ? '✓ significant' : r.dsr >= 0.90 ? '~ borderline' : '✗ not significant';
  console.log(`  ${String(nT).padStart(6)}     ${r.SR0.toFixed(3).padStart(9)}       ${r.dsr.toFixed(3).padStart(7)}       ${v}`);
}

// ── 2 · Multiple-testing correction across the family ──────────────
console.log(`\n── 2 · MULTIPLE-TESTING correction (family N=${N}) ──────────────`);
const sortedP = [...trials].sort((a, b) => a.p - b.p);
const alpha = 0.05;
// Benjamini-Hochberg: largest k with p(k) ≤ (k/N)·α
let bhCut = 0;
for (let k = 1; k <= N; k++) if (sortedP[k - 1].p <= (k / N) * alpha) bhCut = k;
console.log(`code   p(raw)   Bonferroni(p×${N})   BH-significant@${alpha}`);
sortedP.forEach((t, i) => {
  const bonf = Math.min(1, t.p * N);
  const bh = (i + 1) <= bhCut;
  console.log(`${t.code.padEnd(5)} ${t.p.toFixed(4).padStart(7)}   ${bonf.toFixed(4).padStart(10)}         ${bh ? '✓' : '·'}${t.code === candidateCode ? '   ← candidate' : ''}`);
});
const candBonf = Math.min(1, cand.p * N);

// ── verdict ─────────────────────────────────────────────────────────
const dsrN = dsr(cand.sharpe, cand, N).dsr;
console.log(`\n── VERDICT (${candidateCode}) ───────────────────────────────────────`);
console.log(`Deflated Sharpe @N=${N}: ${dsrN.toFixed(3)} → ${dsrN >= 0.95 ? 'survives deflation' : dsrN >= 0.9 ? 'borderline under deflation' : 'does NOT survive deflation'}.`);
console.log(`Bonferroni: raw p ${cand.p.toFixed(4)} × ${N} = ${candBonf.toFixed(4)} → ${candBonf <= alpha ? 'survives FWER' : 'does NOT survive FWER'} @${alpha}.`);
console.log(`BH-FDR: ${trials.findIndex(t => t.code === candidateCode) >= 0 && sortedP.findIndex(t => t.code === candidateCode) < bhCut ? 'among FDR-significant' : 'NOT among FDR-significant'} @${alpha}.`);

const outPath = path.join('results', `statharden_${candidateCode}_N${N}.json`);
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(), candidate: candidateCode, N,
  trials: trials.map(t => ({ code: t.code, n: t.n, meanR: +t.mean.toFixed(4), sharpe: +t.sharpe.toFixed(4), skew: +t.skew.toFixed(3), kurt: +t.kurt.toFixed(2), p: t.p })),
  sdSR: +sdSR.toFixed(4),
  deflatedSharpe: Object.fromEntries([N, 20, 40, 100].map(nT => [nT, +dsr(cand.sharpe, cand, nT).dsr.toFixed(4)])),
  candidateBonferroni: +candBonf.toFixed(4),
}, null, 2));
console.log(`\n→ ${outPath}\n`);
