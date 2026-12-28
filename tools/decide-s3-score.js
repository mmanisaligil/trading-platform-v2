// ══════════════════════════════════════════════════════════════════
// TOOL · the S3 scoring decision   (offline — reads a results file)
//
//   node tools/decide-s3-score.js [results.json] [--dir LONG|SHORT|BOTH]
//   default: the illiquid 1h run (S3's least-negative real population)
//
// The mirror of decide-s1-score.js, with ONE structural difference that S3
// forces. S1's veto-only baseline was already POSITIVE, so "does a gate beat
// it?" was the whole question — any significant lift meant "even better."
// S3's baseline is NEGATIVE in every cell tested (docs/S3-FINDINGS.md), so a
// gate has TWO bars to clear, not one:
//
//   (1) BEATS BASELINE — the paired-bootstrap lift CI on (E[R|kept] −
//       E[R|all]) excludes zero. The score carries real ordering information.
//   (2) TRADEABLE — the GATED population's own level CI excludes zero on the
//       POSITIVE side. A gate can lift −0.29 → −0.15 with a rock-solid lift CI
//       and still lose money on every trade it keeps. Only (2) makes S3 a
//       signal you could run.
//
// S3 is rescued only if some gate clears BOTH. If a gate clears (1) but not
// (2), the score ranks but cannot lift the population across zero — S3
// retires to telemetry, and the finding is "the reversion score is real but
// the fade is too deep in the hole for it to save." Nothing is written to
// config either way (the no-gate-promotion rule).
//
// Candidate scorings are reversalCandle-centric: across every S3 cell,
// reversalCandle was the most consistent positive discriminator (4h +0.489,
// 15m-illiquid +0.175), with srConfluence and vwapStretch next.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { summarize } from './harness/simulator.js';
import { arg } from './lib/args.js';
import { gateLiftCI, spearman } from './lib/stats.js';

// ── args ──────────────────────────────────────────────────────────
const DEFAULT = 'results/s3_S3R4-illiq-1h_RLCUSDT-ZRXUSDT-YFIUSDT-KNCUSDT-QTUMUSDT-KSMUSDT-BANDUSDT-BATUSDT-XTZUSDT_1h_2021-01-01.json';
const file = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : DEFAULT;
const dir  = (arg('dir', 'BOTH')).toUpperCase();   // LONG | SHORT | BOTH

if (!fs.existsSync(file)) { console.error(`no such file: ${file}`); process.exit(1); }
const j = JSON.parse(fs.readFileSync(file, 'utf8'));

let trades = j.trades.filter(t => t.buckets);
if (dir !== 'BOTH') trades = trades.filter(t => t.dir === dir);
if (trades.length < 30) { console.error(`only ${trades.length} instrumented trades for dir=${dir} — too few.`); process.exit(1); }

// ── the candidate scorings ────────────────────────────────────────
// Raw bucket-point sums, so the rho reported is the rho gated. The
// composite is carried along as the incumbent it must beat.
const B = (t, id) => t.buckets[id] ?? 0;
const scorings = {
  'reversalCandle only':                 (t) => B(t, 'reversalCandle'),
  'reversalCandle + vwapStretch':        (t) => B(t, 'reversalCandle') + B(t, 'vwapStretch'),
  'reversalCandle + srConf + vwapStr':   (t) => B(t, 'reversalCandle') + B(t, 'srConfluence') + B(t, 'vwapStretch'),
  't3Norm (setup tier)':                 (t) => t.t3Norm ?? 0,
  'composite (incumbent)':               (t) => t.score ?? 0,
};

// Bootstrap seed for the lift CIs. The published numbers depend on it.
const BOOT_SEED = 20260903;

// ── report ────────────────────────────────────────────────────────
const R = trades.map(t => t.R);
const n = trades.length;
const base = summarize(trades);
const entryModel = j.entryMode ?? (file.includes('limit') ? 'limit' : 'market');

console.log(`\n⬡ S3 SCORING DECISION · ${path.basename(file)}`);
console.log(`population: dir=${dir} · n=${n} · ${j.from} → ${j.to} · ${j.tf} · entry ${entryModel}`);
console.log(`\n── VETO-ONLY BASELINE — take every eligible signal ──────────`);
console.log(`E[R] ${base.expectancyR} · 95% CI [${base.ci95.lo}, ${base.ci95.hi}] · WR ${base.winRate}% · totalR ${base.totalR} · top trade ${(base.topTradeShare*100).toFixed(0)}%`);
const baseTradeable = base.ci95.lo > 0;
console.log(base.ci95.hi < 0
  ? `Baseline is a significant ANTI-edge. A gate must both BEAT it AND lift the kept set across zero to rescue S3.`
  : baseTradeable
    ? `Baseline already clears zero — unusual for S3; a gate would only need to add to it.`
    : `Baseline straddles zero. A gate must lift the kept set to a positive level CI.`);

const KEEP = [0.75, 0.5, 0.33, 0.25, 0.15, 0.1];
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
    const liftCI = gateLiftCI(scores, R, frac, { seed: BOOT_SEED });
    const beats = liftCI.lo > 0;             // (1) ranks: beats the baseline
    const tradeable = s.ci95.lo > 0;         // (2) tradeable: kept set clears zero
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

// ── verdict ───────────────────────────────────────────────────────
console.log(`\n── VERDICT ──────────────────────────────────────────────────`);
if (anyTradeable) {
  const best = summary.filter(s => s.beats && s.tradeable).sort((a, b) => b.eR - a.eR)[0];
  console.log(`A gate RESCUES S3 on this population: ${best.name}, keep top ${Math.round(best.frac*100)}%.`);
  console.log(`Gated E[R] ${best.eR} with level CI [${best.levelCI.lo}, ${best.levelCI.hi}] (clears zero),`);
  console.log(`and lift +${best.lift}R with paired CI [${best.liftCI.lo}, ${best.liftCI.hi}] (beats baseline).`);
  console.log(`→ a score-gated S3 is defensible HERE. Still a candidate, not a committed gate — and`);
  console.log(`  it must hold on the OTHER populations before S3 changes signalModel.`);
} else if (anyBeats) {
  console.log(`A gate RANKS (some lift CI excludes zero) but NEVER lifts the kept set across zero:`);
  const b = summary.filter(s => s.beats).sort((a, b) => b.eR - a.eR)[0];
  console.log(`best gated E[R] is still ${b.eR} [${b.levelCI.lo}, ${b.levelCI.hi}] — negative.`);
  console.log(`→ the reversion score is real but the fade is too deep in the hole. S3 retires to`);
  console.log(`  telemetry: veto-only, no gate. The score does not make it tradeable.`);
} else {
  console.log(`No candidate scoring beats the veto-only baseline with a lift CI excluding zero,`);
  console.log(`and none lifts the kept set across zero. The score carries no rescue.`);
  console.log(`→ S3 retires to telemetry: veto-only, no gate.`);
}
console.log(`\nNothing was written to config.\n`);
