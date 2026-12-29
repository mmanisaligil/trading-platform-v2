#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════════
// TOOL · STOCKS P2 — the pre-registered test of E1, E2 and E3
//
//   node tools/equity-p2.js --slippage 3            research sample, all nine trials
//   node tools/equity-p2.js --slippage 3 --holdout E1   once, and only after E1 passed
//
// Rules, controls and pass marks: docs/STOCKS-P2-SPEC.md. The run refuses a
// spec that no longer matches the hash in docs/STOCKS-P2-SPEC.sha256, and a
// holdout run for a candidate that did not pass. Output: results/equity-p2.json.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import crypto from 'node:crypto';
import { loadCalendar } from './lib/alpaca.js';
import { readRth, readRthMeta } from './lib/equity-rth.js';
import { arg } from './lib/args.js';
import { clusterCI, deflatedSharpe, moments, seeded } from './lib/significance.js';
import { findTrades, matchedEntries, replayAccount } from './harness/equity.js';
import { normalizeCalendar } from '../src/markets/us-session.js';
import { buildDays } from '../src/stocks/days.js';
import { TRIALS } from '../src/stocks/strategies.js';
import { UNIVERSE } from '../src/stocks/universe.js';

const SPEC = 'docs/STOCKS-P2-SPEC.md', LOCK = 'docs/STOCKS-P2-SPEC.sha256', OUT = 'results/equity-p2.json';
const RESEARCH = ['2016-01-04', '2024-12-31'], HOLDOUT = ['2025-01-01', '2026-12-24'];
const TRIALS_CHARGED = 49, NULL_REPS = 500, NULL_P = 0.05 / 3, STRESS = 1.5;
const CRYPTO_LINKED = new Set(['BNC', 'MSTR', 'CRCL', 'COIN', 'BMNR', 'HOOD']);

const stop = (m) => { console.error(m); process.exit(1); };
const slippage = Number(arg('slippage', NaN)) / 1e4;
if (!(slippage > 0)) stop('--slippage <bp> is required: the spec fixes it from the measured spread.');
const hash = crypto.createHash('sha256').update(fs.readFileSync(SPEC, 'utf8').replaceAll('\r\n', '\n')).digest('hex');
if (!fs.existsSync(LOCK) || fs.readFileSync(LOCK, 'utf8').split(/\s/)[0] !== hash) stop(`${SPEC} does not match ${LOCK}. The registration is frozen; changes need a dated amendment and a new lock.`);
const holdout = arg('holdout', null);
if (holdout) {
  const done = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  if (!done?.trials.find(t => t.id === holdout)?.pass) stop(`${holdout} has not passed the research sample, so its holdout stays closed.`);
  if (fs.existsSync(`results/equity-p2-holdout-${holdout}.json`)) stop(`${holdout} already had its one holdout run.`);
}
const trials = holdout ? TRIALS.filter(t => t.id === holdout) : TRIALS;
const [fromDate, toDate] = holdout ? HOLDOUT : RESEARCH;

const calendar = normalizeCalendar(await loadCalendar('2016-01-01', '2026-12-24'));
const range = [calendar.findIndex(d => d.date >= fromDate), calendar.findLastIndex(d => d.date <= toDate)];
const cost = { slippage }, stressed = { slippage, mult: STRESS };
const missing = UNIVERSE.filter(u => !readRthMeta(u.ticker)).map(u => u.ticker);
if (missing.length) stop(`No history for ${missing.join(', ')} — run npm run equity:history first.`);
const daysOf = (t) => buildDays(readRth(t), calendar);
const market = daysOf('SPY');

const runs = trials.map(t => ({ trial: t, trades: [], stressed: [], nulls: [], signals: 0, vetoes: {} }));
for (const { ticker } of UNIVERSE) {
  const days = ticker === 'SPY' ? market : daysOf(ticker);
  for (const run of runs) {
    const r = findTrades(ticker, days, market, run.trial, cost, range);
    run.signals += r.signals;
    for (const [v, n] of Object.entries(r.vetoes)) run.vetoes[v] = (run.vetoes[v] ?? 0) + n;
    for (const t of r.trades) { run.trades.push(t); if (run.trial.main) run.nulls.push(matchedEntries(days, t, cost, range)); }
    if (run.trial.main) run.stressed.push(...findTrades(ticker, days, market, run.trial, stressed, range).trades);
  }
}

// ── Statistics ────────────────────────────────────────────────────
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const groupBy = (a, key) => { const m = new Map(); a.forEach((x, i) => { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(i); }); return m; };
const round = (v, d = 4) => (Number.isFinite(v) ? +v.toFixed(d) : null);

function summary(trades) {
  if (!trades.length) return { n: 0 };
  const days = groupBy(trades, t => t.date), R = trades.map(t => t.R), ci = clusterCI([...days.values()].map(ix => ix.map(i => R[i])));
  const reasons = {}; for (const t of trades) reasons[t.reason] = (reasons[t.reason] ?? 0) + 1;
  return { n: trades.length, days: days.size, meanR: round(mean(R)), ci95: ci && [round(ci.lo), round(ci.hi)], winRate: round(R.filter(r => r > 0).length / R.length, 3), meanRiskPct: round(mean(trades.map(t => t.riskPct)), 5), reasons };
}

/** All trades of a real day move to one random session; a trade that can't go there picks its own. */
function nullTest({ trades, nulls }) {
  const actual = mean(trades.map(t => t.R)), rand = seeded(20261228), byDay = [...groupBy(trades, t => t.dayIndex)];
  const usable = nulls.map(m => [...m.values()]), reps = [];
  for (let k = 0; k < NULL_REPS; k++) {
    let sum = 0, n = 0;
    for (const [day, ix] of byDay) {
      let j = day; while (j === day) j = day - 60 + ((rand() * 121) | 0);
      for (const i of ix) { const own = usable[i]; if (!own.length) continue; sum += nulls[i].get(j) ?? own[(rand() * own.length) | 0]; n++; }
    }
    reps.push(sum / n);
  }
  reps.sort((a, b) => a - b);
  return { meanR: round(mean(reps)), p95: round(reps[Math.floor(NULL_REPS * 0.95)]), unmatched: usable.filter(u => !u.length).length, p: round((1 + reps.filter(r => r >= actual).length) / (NULL_REPS + 1)) };
}

const dailyMeans = (trades) => [...groupBy(trades, t => t.date).values()].map(ix => mean(ix.map(i => trades[i].R)));
const sharpes = runs.map(r => { const m = moments(dailyMeans(r.trades)); return m.sd > 0 ? m.mean / m.sd : 0; });
const spread = sharpes.length > 1 ? moments(sharpes).sd : 0;

const report = runs.map((run) => {
  const { trial, trades } = run, all = summary(trades);
  const row = { id: trial.id, code: trial.code, label: trial.label, main: trial.main, signals: run.signals, vetoes: run.vetoes, all,
    long: summary(trades.filter(t => t.dir === 'LONG')), short: summary(trades.filter(t => t.dir === 'SHORT')) };
  if (!trial.main || !trades.length) return { ...row, pass: false };
  const years = Object.fromEntries([...groupBy(trades, t => t.date.slice(0, 4))].sort().map(([y, ix]) => [y, { n: ix.length, meanR: round(mean(ix.map(i => trades[i].R))) }]));
  const daily = dailyMeans(trades), d = deflatedSharpe(daily, { trials: TRIALS_CHARGED, sdSharpe: Math.max(spread, 1 / Math.sqrt(daily.length)) });
  const rnd = nullTest(run), stress = round(mean(run.stressed.map(t => t.R))), account = replayAccount(trades);
  const checks = holdout
    ? { 'mean R above zero': all.meanR > 0, 'beats random entries (p < 0.05)': rnd.p < 0.05 }
    : { 'mean R and its interval above zero': all.meanR > 0 && all.ci95?.[0] > 0, 'beats random entries (p < 0.0167)': rnd.p < NULL_P, 'deflated Sharpe ≥ 0.95': d.dsr >= 0.95,
        'positive in 6 of 9 years': Object.values(years).filter(y => y.meanR > 0).length >= 6, 'positive at 1.5× costs': stress > 0, 'account ends above its start': account.end > 50 };
  return { ...row, years, null: rnd, deflated: { sharpe: round(d.sharpe), hurdle: round(d.sr0), dsr: round(d.dsr) }, stressMeanR: stress, account,
    cryptoLinked: summary(trades.filter(t => CRYPTO_LINKED.has(t.ticker))), others: summary(trades.filter(t => !CRYPTO_LINKED.has(t.ticker))), checks, pass: Object.values(checks).every(Boolean) };
});

const out = { generatedAt: new Date().toISOString(), spec: hash, sample: [fromDate, toDate], slippageBp: round(slippage * 1e4), trialsCharged: TRIALS_CHARGED, trials: report };
fs.mkdirSync('results', { recursive: true });
fs.writeFileSync(holdout ? `results/equity-p2-holdout-${holdout}.json` : OUT, JSON.stringify(out, null, 1));

console.log(`\nSTOCKS P2 · ${fromDate} → ${toDate} · slippage ${round(slippage * 1e4)} bp · spec ${hash.slice(0, 12)}\n`);
console.log('trial   signals  trades   days   mean R   95% interval (days)     win   long R  short R');
for (const r of report) console.log(`${r.id.padEnd(6)} ${String(r.signals).padStart(8)} ${String(r.all.n).padStart(7)} ${String(r.all.days ?? 0).padStart(6)} ${String(r.all.meanR ?? '-').padStart(8)}   [${r.all.ci95?.join(', ') ?? '-'}]`.padEnd(68) + `${((r.all.winRate ?? 0) * 100).toFixed(1).padStart(5)}% ${String(r.long.meanR ?? '-').padStart(8)} ${String(r.short.meanR ?? '-').padStart(8)}`);
for (const r of report.filter(x => x.checks)) {
  console.log(`\n${r.id} ${r.label} — ${r.pass ? 'PASS' : 'does not pass'}`);
  for (const [k, ok] of Object.entries(r.checks)) console.log(`  ${ok ? '✓' : '✗'} ${k}`);
  console.log(`  random entries: mean R ${r.null.meanR}, p ${r.null.p} · deflated Sharpe ${r.deflated.dsr} · 1.5× costs ${r.stressMeanR} · account $50 → $${r.account.end} (worst drop $${r.account.maxDrawdown}, ${r.account.taken} trades)`);
  console.log(`  by year: ${Object.entries(r.years).map(([y, v]) => `${y} ${v.meanR}`).join(' · ')}`);
}
