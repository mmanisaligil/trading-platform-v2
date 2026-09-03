// ══════════════════════════════════════════════════════════════════
// TOOL · walk-forward / out-of-sample analysis  (offline — reads a results file)
//
//   node tools/walk-forward.js results/s2_..._4h_2020-01-01.json
//   node tools/walk-forward.js results/s1_....json --split 2024-01-01 --dir LONG
//   node tools/walk-forward.js results/s2_....json --windows 5
//
// S9's carry finding drove this: an in-sample edge (+11%) collapsed out-of-
// sample (+0.75%). The same question must be asked of every scenario before it
// is called tradeable — does the edge survive on data it was not measured on?
//
// This does NOT re-fit or re-run: it partitions a scenario's EXISTING trade
// population by TIME. Same signals, same geometry — split train vs test at a
// date, and into N equal-count rolling windows to see whether the edge is
// stable or front-loaded (the carry pattern). Reuses summarize + bootstrapCI,
// so the CIs are the same machinery the runs report.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { summarize } from './harness/simulator.js';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.error(`usage: node tools/walk-forward.js <results.json> [--split YYYY-MM-DD] [--windows N] [--dir LONG|SHORT]`); process.exit(1); }

const split   = arg('split', '2024-01-01');
const nWindows = parseInt(arg('windows', '4'), 10);
const dir     = arg('dir', null);
const splitMs = Date.parse(`${split}T00:00:00Z`);
const rolling  = process.argv.includes('--rolling');
const winDays  = parseInt(arg('win', '365'), 10);   // calendar window length
const stepDays = parseInt(arg('step', '90'), 10);   // step between window starts
const minSlice = parseInt(arg('minslice', '12'), 10); // too few to bootstrap → skip

const j = JSON.parse(fs.readFileSync(file, 'utf8'));
let trades = (j.trades ?? []).filter(t => Number.isFinite(t.openTime));
if (dir) trades = trades.filter(t => t.dir === dir.toUpperCase());

if (!trades.length) {
  console.error(`no trades with openTime in ${path.basename(file)} — re-run the scenario (openTime was added for walk-forward).`);
  process.exit(1);
}
trades.sort((a, b) => a.openTime - b.openTime);

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const row = (tag, ts) => {
  const s = summarize(ts);
  const sig = s.ci95 ? (s.ci95.lo > 0 ? '  ✓ +edge' : s.ci95.hi < 0 ? '  ✗ −edge' : '  ~ spans 0') : '';
  console.log(
    `${tag.padEnd(26)} n ${String(s.n).padStart(5)} · E[R] ${String(s.expectancyR).padStart(7)} · ` +
    `CI [${String(s.ci95?.lo).padStart(7)}, ${String(s.ci95?.hi).padStart(7)}] · WR ${String(s.winRate).padStart(5)}%${sig}`
  );
  return s;
};

console.log(`\n⬡ WALK-FORWARD · ${path.basename(file)}${dir ? ` · dir=${dir.toUpperCase()}` : ''}`);
console.log(`span ${iso(trades[0].openTime)} → ${iso(trades[trades.length - 1].openTime)} · ${trades.length} trades`);

// ── TRAIN / TEST split ────────────────────────────────────────────
console.log(`\n── TRAIN vs TEST (split ${split}) ───────────────────────────`);
const train = trades.filter(t => t.openTime < splitMs);
const test  = trades.filter(t => t.openTime >= splitMs);
const full = row('full', trades);
const tr = train.length ? row(`train (< ${split})`, train) : null;
const te = test.length  ? row(`test  (≥ ${split})`, test)  : null;
if (tr && te) {
  const holds = te.ci95 && (full.ci95?.lo > 0 ? te.ci95.lo > 0 : full.ci95?.hi < 0 ? te.ci95.hi < 0 : true);
  const drop = +(tr.expectancyR - te.expectancyR).toFixed(3);
  console.log(`\n→ test E[R] ${te.expectancyR} vs train ${tr.expectancyR} (Δ ${drop >= 0 ? '−' : '+'}${Math.abs(drop)}R). ` +
    (te.ci95?.lo > 0 ? `Edge SURVIVES out-of-sample.`
     : te.ci95?.hi < 0 ? `Edge INVERTS out-of-sample.`
     : `Out-of-sample CI spans zero — not confirmed.`));
}

// ── Rolling windows (equal trade count) ───────────────────────────
console.log(`\n── ${nWindows} ROLLING WINDOWS (equal trade count) ────────────`);
const per = Math.floor(trades.length / nWindows);
for (let w = 0; w < nWindows; w++) {
  const slice = trades.slice(w * per, w === nWindows - 1 ? trades.length : (w + 1) * per);
  if (!slice.length) continue;
  row(`${iso(slice[0].openTime)}→${iso(slice[slice.length - 1].openTime)}`, slice);
}
console.log(`\n(Stable edge = the sign/CI holds across windows. Front-loaded = strong early,`);
console.log(` fading late — the S9 carry pattern, and the sign a backtest flatters the past.)\n`);

// ── TRUE ROLLING WALK-FORWARD (overlapping CALENDAR windows) ───────
// The equal-count windows above compress quiet years and stretch busy
// ones — a decade of chop and a month of mania can occupy the same slot.
// This walks the CALENDAR instead: a fixed-length window (default 1y)
// stepped by a fixed increment (default 90d), overlapping so the edge is
// re-measured on data it was partly measured on before. That is the shape
// that shows decay honestly: a front-loaded edge lights up early windows
// and goes dark on the late ones, on the same time axis as the market.
if (rolling) {
  const DAY = 86400000;
  const win = winDays * DAY, step = stepDays * DAY;
  const t0 = trades[0].openTime, tN = trades[trades.length - 1].openTime;
  console.log(`── ROLLING CALENDAR WALK-FORWARD (${winDays}d window · ${stepDays}d step) ──`);
  let nPos = 0, nNeg = 0, nSpan = 0, nTot = 0, nThin = 0, nMeanPos = 0;
  for (let s = t0; s + win <= tN + step; s += step) {
    const slice = trades.filter(t => t.openTime >= s && t.openTime < s + win);
    if (slice.length < minSlice) { nThin++; continue; }
    const st = row(`${iso(s)}→${iso(s + win)}`, slice);
    nTot++;
    if (st.ci95?.lo > 0) nPos++;
    else if (st.ci95?.hi < 0) nNeg++;
    else nSpan++;
    if (st.expectancyR > 0) nMeanPos++;
  }
  if (nTot) {
    console.log(`\n→ ${nTot} windows: ${nPos} CI-positive · ${nNeg} CI-negative · ${nSpan} span-zero` +
      (nThin ? ` (${nThin} thin windows skipped, <${minSlice} trades)` : ''));
    console.log(`  point-estimate sign: ${nMeanPos}/${nTot} windows E[R]>0` +
      (nMeanPos === nTot ? ' — sign never flips (stable)'
       : nMeanPos === 0 ? ' — always negative'
       : ' — sign flips across the calendar (regime-dependent)'));
    const verdict = nPos / nTot >= 0.5 ? `Edge is ROBUST — CI clears zero in a majority of calendar windows.`
      : nNeg > nPos ? `Edge is FRAGILE — more windows are CI-negative than positive.`
      : `Edge is INTERMITTENT — positive point estimate but few windows clear zero (small-n or regime-gated).`;
    console.log(`  ${verdict}\n`);
  } else {
    console.log(`\n→ no calendar window held ≥${minSlice} trades (window too short for this scenario's cadence).\n`);
  }
}
