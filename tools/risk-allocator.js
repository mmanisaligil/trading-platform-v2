// ══════════════════════════════════════════════════════════════════
// TOOL · risk-weighted allocator  (offline — combines results files)
//
//   node tools/risk-allocator.js results/s2_WF-S2_*.json results/s1_WF-S1_*.json \
//        --weights inverse-vol --split 2024-01-01
//   node tools/risk-allocator.js s2.json s1.json --weights ratio --ratio S2:2,S1:1
//
// PORTFOLIO-FINDINGS showed equal-risk combination dilutes the strong sleeve.
// The fix is to weight by RISK, not equally. This treats each scenario as a
// monthly RETURN STREAM (summed R per calendar month, 1R risk per signal) and
// forms a fund-of-strategies:
//   • equal        w_i = 1/k
//   • inverse-vol  w_i ∝ 1/σ_i  (risk parity — uses DISPERSION, never the mean,
//                  so it does not peek at expected return; the a-priori choice)
//   • ratio        fixed documented weights (e.g. S2:2,S1:1 — S2-core/S1-overlay)
//
// HONEST OOS: weights are fit on the TRAIN months only and applied to TEST, so
// the out-of-sample book never sees test-period volatility. Annualized ×12 /
// Sharpe ×√12 from the monthly series; bootstrap CI on the monthly mean.
//
// Context (do not skip): tools/stat-harden.js showed the underlying directional
// edges do NOT survive multiple-testing. This tool is the correct CONSTRUCTION
// method and a forward-test vehicle — not evidence that the book is profitable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';

const arg = (name, fb = null) => { const i = process.argv.indexOf(`--${name}`); return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fb; };
const files = process.argv.slice(2).filter(a => a.endsWith('.json') && fs.existsSync(a));
if (files.length < 2) { console.error('usage: node tools/risk-allocator.js <s2.json> <s1.json> [--weights equal|inverse-vol|ratio] [--ratio S2:2,S1:1] [--split DATE]'); process.exit(1); }
const weightMode = arg('weights', 'inverse-vol');
const split = arg('split', '2024-01-01');
const splitMs = Date.parse(`${split}T00:00:00Z`);
const ratioArg = arg('ratio', null);

const MPY = 12, SQRT_MPY = Math.sqrt(12);

// ── load sleeves ───────────────────────────────────────────────────
const sleeves = files.map(f => {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  const code = (path.basename(f).match(/^(s\d+)_/i)?.[1] ?? path.basename(f, '.json')).toUpperCase();
  const trades = (j.trades ?? []).filter(t => Number.isFinite(t.openTime) && Number.isFinite(t.R));
  return { code, trades };
});

// ── monthly return streams on a common contiguous grid ────────────
const ym = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const allTs = sleeves.flatMap(s => s.trades.map(t => t.openTime));
const minMs = Math.min(...allTs), maxMs = Math.max(...allTs);
const grid = [];
{ let d = new Date(minMs); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const end = new Date(maxMs);
  while (d <= end) { grid.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)); } }
const splitYm = ym(splitMs);

for (const s of sleeves) {
  const m = new Map(grid.map(g => [g, 0]));
  for (const t of s.trades) m.set(ym(t.openTime), (m.get(ym(t.openTime)) ?? 0) + t.R);
  s.monthly = grid.map(g => m.get(g));
  s.trainIdx = grid.map((g, i) => g < splitYm ? i : -1).filter(i => i >= 0);
  s.testIdx  = grid.map((g, i) => g >= splitYm ? i : -1).filter(i => i >= 0);
}

// ── stats helpers ──────────────────────────────────────────────────
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length || 1)); };
function bootCI(a, iters = 5000, seed = 12345) {
  const n = a.length; if (n < 2) return null; let x = seed >>> 0;
  const rand = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const ms = []; for (let b = 0; b < iters; b++) { let s = 0; for (let i = 0; i < n; i++) s += a[(rand() * n) | 0]; ms.push(s / n); }
  ms.sort((p, q) => p - q); return { lo: ms[Math.floor(iters * 0.025)], hi: ms[Math.floor(iters * 0.975)] };
}
const streamStats = a => { const m = mean(a), s = sd(a), ci = bootCI(a); return {
  months: a.length, annualR: +(m * MPY).toFixed(3), sharpe: s > 0 ? +((m / s) * SQRT_MPY).toFixed(2) : 0,
  ciLoAnnual: ci ? +(ci.lo * MPY).toFixed(3) : null, ciHiAnnual: ci ? +(ci.hi * MPY).toFixed(3) : null }; };

// ── weights (fit on TRAIN only) ────────────────────────────────────
let weights;
if (weightMode === 'equal') {
  weights = Object.fromEntries(sleeves.map(s => [s.code, 1 / sleeves.length]));
} else if (weightMode === 'ratio') {
  const parsed = Object.fromEntries((ratioArg ?? sleeves.map((s, i) => `${s.code}:${i === 0 ? 2 : 1}`).join(','))
    .split(',').map(p => { const [c, w] = p.split(':'); return [c.toUpperCase(), parseFloat(w)]; }));
  const tot = sleeves.reduce((a, s) => a + (parsed[s.code] ?? 0), 0);
  weights = Object.fromEntries(sleeves.map(s => [s.code, (parsed[s.code] ?? 0) / tot]));
} else { // inverse-vol on train months (risk parity)
  const inv = sleeves.map(s => { const v = sd(s.trainIdx.map(i => s.monthly[i])); return { code: s.code, w: v > 0 ? 1 / v : 0 }; });
  const tot = inv.reduce((a, x) => a + x.w, 0) || 1;
  weights = Object.fromEntries(inv.map(x => [x.code, x.w / tot]));
}

// ── portfolio stream = Σ w_i · sleeve_i ───────────────────────────
const portfolio = grid.map((_, i) => sleeves.reduce((a, s) => a + weights[s.code] * s.monthly[i], 0));
const trainIdx = grid.map((g, i) => g < splitYm ? i : -1).filter(i => i >= 0);
const testIdx  = grid.map((g, i) => g >= splitYm ? i : -1).filter(i => i >= 0);
const seg = (idx) => idx.map(i => portfolio[i]);

// equal-weight comparison stream
const eqW = 1 / sleeves.length;
const eqPort = grid.map((_, i) => sleeves.reduce((a, s) => a + eqW * s.monthly[i], 0));

// ── report ─────────────────────────────────────────────────────────
console.log(`\n⬡ RISK-WEIGHTED ALLOCATOR · weights=${weightMode} · ${sleeves.map(s => s.code).join('+')} · monthly streams · split ${split}`);
console.log(`weights (fit on train): ${sleeves.map(s => `${s.code} ${(weights[s.code] * 100).toFixed(0)}%`).join(' · ')}\n`);

console.log(`── SLEEVES ALONE (annualized R · Sharpe · 95% CI) ───────────`);
const row = (tag, st) => console.log(`${tag.padEnd(22)} months ${String(st.months).padStart(3)} · annR ${String(st.annualR).padStart(7)} · Sharpe ${String(st.sharpe).padStart(5)} · CI [${st.ciLoAnnual}, ${st.ciHiAnnual}]`);
for (const s of sleeves) {
  row(`${s.code} full`, streamStats(s.monthly));
  row(`${s.code} test(≥${split})`, streamStats(s.testIdx.map(i => s.monthly[i])));
}
console.log(`\n── BOOK: ${weightMode} vs equal ─────────────────────────────`);
row('equal full', streamStats(eqPort));
row('equal test', streamStats(testIdx.map(i => eqPort[i])));
row(`${weightMode} full`, streamStats(portfolio));
row(`${weightMode} train`, streamStats(seg(trainIdx)));
const bookTest = streamStats(seg(testIdx));
row(`${weightMode} test`, bookTest);

// ── verdict ────────────────────────────────────────────────────────
const bestSleeveTestSharpe = Math.max(...sleeves.map(s => streamStats(s.testIdx.map(i => s.monthly[i])).sharpe));
const eqTestSharpe = streamStats(testIdx.map(i => eqPort[i])).sharpe;
console.log(`\n── VERDICT ──────────────────────────────────────────────────`);
console.log(`OOS Sharpe: best single sleeve ${bestSleeveTestSharpe} · equal-weight ${eqTestSharpe} · ${weightMode} ${bookTest.sharpe}`);
console.log(bookTest.sharpe >= bestSleeveTestSharpe && bookTest.sharpe >= eqTestSharpe
  ? `  ${weightMode} gives the best OOS risk-adjusted return — risk-weighting HELPS.`
  : bookTest.sharpe >= eqTestSharpe
    ? `  ${weightMode} beats equal-weight OOS but not the single best sleeve — diversification, not enhancement.`
    : `  ${weightMode} does not beat equal-weight OOS on this split (small-n; monthly CI wide).`);
console.log(`  ⚠ Underlying edges do NOT survive multiple-testing (stat-harden.js) — this is`);
console.log(`    construction method + a forward-test vehicle, NOT evidence of live profit.`);

const outPath = path.join('results', `riskalloc_${weightMode}_${sleeves.map(s => s.code).join('-')}.json`);
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(), weightMode, split, weights,
  sleeves: sleeves.map(s => ({ code: s.code, full: streamStats(s.monthly), test: streamStats(s.testIdx.map(i => s.monthly[i])) })),
  book: { full: streamStats(portfolio), train: streamStats(seg(trainIdx)), test: bookTest },
  equalWeight: { full: streamStats(eqPort), test: streamStats(testIdx.map(i => eqPort[i])) },
}, null, 2));
console.log(`\n→ ${outPath}\n`);
