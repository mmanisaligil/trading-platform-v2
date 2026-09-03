// ══════════════════════════════════════════════════════════════════
// TOOL · S9 ROLLING carry walk-forward  (the carry layer, beside run-s9)
//
//   node tools/rolling-carry.js --symbols BTCUSDT,ETHUSDT,SOLUSDT --from 2021-01-01
//   node tools/rolling-carry.js --symbols <9 majors> --win 365 --step 90
//
// run-s9 reports the carry over the WHOLE span and one train/test split. This
// walks the CALENDAR: an equal-weight portfolio carry series, re-measured in a
// sliding window (default 1y, stepped 90d). It is the S9 analogue of
// walk-forward.js --rolling for the directional scenarios — same question, same
// picture: is the +8%/yr headline a level, or a front-loaded curve that decays?
//
// It reuses simulateCarry (carry.js) per symbol and averages the per-settlement
// net across symbols (run-s9's equal-weight portfolio), then annualizes and
// Sharpes each window. No re-fit: identical signals, sliced by settlement time.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { DATA_ROOT } from './lib/binance.js';
import { simulateCarry, CARRY_DEFAULTS } from './harness/carry.js';

const SETTLE_PER_YEAR = 3 * 365;   // 8h funding
const DAY = 86400000;

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const symbols  = arg('symbols', 'BTCUSDT,ETHUSDT,SOLUSDT').split(',').map(s => s.trim().toUpperCase());
const from     = arg('from', '2021-01-01');
const label    = arg('label', 'S9-ROLL');
const enterAbs = parseFloat(arg('enter', String(CARRY_DEFAULTS.enterAbs)));
const exitAbs  = parseFloat(arg('exit',  String(CARRY_DEFAULTS.exitAbs)));
const cost     = parseFloat(arg('cost',  String(CARRY_DEFAULTS.cost)));
const winDays  = parseInt(arg('win', '365'), 10);
const stepDays = parseInt(arg('step', '90'), 10);
const fromMs   = Date.parse(`${from}T00:00:00Z`);
const opts = { enterAbs, exitAbs, cost };

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

console.log(`\n⬡ S9 ${label} · ROLLING funding carry · ${symbols.join(' · ')} · from ${from}`);
console.log(`window ${winDays}d · step ${stepDays}d · enter ≥${(enterAbs * 100).toFixed(3)}%/8h · exit <${(exitAbs * 100).toFixed(3)}% · cost ${(cost * 100).toFixed(2)}%`);
console.log(`equal-weight portfolio; each window annualized + Sharpe'd over its own settlements (no re-fit).\n`);

// ── Build the equal-weight portfolio per-settlement net series ─────
const portfolio = new Map();   // fundingTime → { sum, count }
for (const symbol of symbols) {
  const file = path.join(DATA_ROOT, 'perp', `${symbol}_funding.json`);
  if (!fs.existsSync(file)) { console.error(`  ${symbol}: no funding cache — run fetch-funding`); continue; }
  const rows = JSON.parse(fs.readFileSync(file, 'utf8')).filter(r => r.fundingTime >= fromMs);
  if (rows.length < 100) { console.error(`  ${symbol}: only ${rows.length} funding points — skipped`); continue; }
  const { perPeriod } = simulateCarry(rows, opts);
  for (let i = 0; i < rows.length; i++) {
    const t = rows[i].fundingTime;
    const e = portfolio.get(t) ?? { sum: 0, count: 0 };
    e.sum += perPeriod[i]; e.count++;
    portfolio.set(t, e);
  }
}
if (!portfolio.size) { console.log('\nNo funding data. Nothing to measure.\n'); process.exit(1); }

const times = [...portfolio.keys()].sort((a, b) => a - b);
const series = times.map(t => ({ t, r: portfolio.get(t).sum / portfolio.get(t).count }));

// ── Window annualization + Sharpe ──────────────────────────────────
function windowStats(slice) {
  const n = slice.length;
  const net = slice.reduce((a, x) => a + x.r, 0);
  const years = n / SETTLE_PER_YEAR;
  const mean = net / n;
  const sd = Math.sqrt(slice.reduce((a, x) => a + (x.r - mean) ** 2, 0) / n);
  return {
    n,
    annualPct: +(net / years * 100).toFixed(2),
    sharpe: sd > 0 ? +((mean / sd) * Math.sqrt(SETTLE_PER_YEAR)).toFixed(2) : 0,
  };
}

// full span
const fs0 = windowStats(series);
console.log(`FULL ${iso(times[0])}→${iso(times[times.length - 1])}  annual ${String(fs0.annualPct).padStart(6)}% · Sharpe ${String(fs0.sharpe).padStart(5)} · ${fs0.n} settlements\n`);

// rolling
console.log(`── ROLLING CALENDAR WINDOWS ──────────────────────────────`);
const win = winDays * DAY, step = stepDays * DAY;
const t0 = times[0], tN = times[times.length - 1];
let nPos = 0, nTot = 0, prevAnnual = null, peak = -Infinity;
for (let s = t0; s + win <= tN + step; s += step) {
  const slice = series.filter(x => x.t >= s && x.t < s + win);
  if (slice.length < 30) continue;   // <10 days of settlements — too thin
  const w = windowStats(slice);
  nTot++;
  if (w.annualPct > 0) nPos++;
  peak = Math.max(peak, w.annualPct);
  const arrow = prevAnnual == null ? '' : w.annualPct > prevAnnual ? ' ↑' : w.annualPct < prevAnnual ? ' ↓' : ' →';
  const sh = w.sharpe >= 1 ? '✓' : ' ';
  console.log(`${iso(s)}→${iso(s + win)}  annual ${String(w.annualPct).padStart(6)}% · Sharpe ${String(w.sharpe).padStart(5)} ${sh} · ${String(w.n).padStart(4)} settl${arrow}`);
  prevAnnual = w.annualPct;
}

// ── Decay verdict ──────────────────────────────────────────────────
// Compare the first third of windows to the last third: a structural edge that
// is arbitraging away shows a monotone-ish decline from peak toward baseline.
const firstAnnual = (() => { const s = series.filter(x => x.t < t0 + win); return s.length ? windowStats(s).annualPct : null; })();
const lastAnnual = (() => { const s = series.filter(x => x.t >= tN - win); return s.length ? windowStats(s).annualPct : null; })();
console.log(`\n→ ${nTot} windows · ${nPos} with positive annualized carry`);
if (firstAnnual != null && lastAnnual != null) {
  const drop = +(firstAnnual - lastAnnual).toFixed(2);
  console.log(`  first year ~${firstAnnual}% → last year ~${lastAnnual}%  (Δ ${drop >= 0 ? '−' : '+'}${Math.abs(drop)} pts, peak ${peak}%)`);
  console.log(`  ${lastAnnual <= 0 ? 'Carry has FULLY DECAYED to/through zero on recent windows.'
    : lastAnnual < firstAnnual * 0.5 ? 'Carry is DECAYING — recent windows well below the early ones (arbitraging away).'
    : 'Carry is roughly STABLE across the calendar.'}\n`);
}

const outPath = path.join('results', `s9roll_${label}_${symbols.join('-')}_${from}.json`);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(), label, symbols, from, opts, winDays, stepDays,
  full: fs0, firstAnnual, lastAnnual, peak, windows: nTot, positiveWindows: nPos,
}, null, 2));
console.log(`→ ${outPath}\n`);
