// ══════════════════════════════════════════════════════════════════
// TOOL · S3 range-mean-reversion run
//
//   node tools/run-s3.js --symbols BTCUSDT --tf 1h --from 2020-01-01
//   node tools/run-s3.js --symbols BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT,XRPUSDT,ADAUSDT,LINKUSDT,AVAXUSDT,DOGEUSDT --tf 4h --from 2020-01-01 --entry limit --label S3R1
//
// S3 is veto-only by construction, so this run's job is not to fit a gate
// — there is none to fit — but to measure the ONLY thing that decides a
// veto-only scenario: does taking every eligible signal have a positive
// expectancy with an interval excluding zero? The score bands are printed
// as telemetry; the numbers that matter are overall E[R] with its bootstrap
// CI, the LONG/SHORT split, and — because S3's evidence-backed veto (fade
// illiquid alts, not liquid majors) cannot be reproduced in single-symbol
// replay — the PER-SYMBOL split, which is the honest stand-in for it.
//
// Mirrors run-s2.js deliberately: same replay, same simulator, same summary
// format, so an S2 result and an S3 result are read side by side. (These
// two veto-only runners are ~95% identical and should collapse into one
// generic runner — see AGENT-HANDOFF.md.)
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';

import { replay } from './harness/replay.js';
import { simulateTrade, summarize, COST_DEFAULTS } from './harness/simulator.js';
import { S3 } from '../src/scenarios/s3-range-mean-reversion.js';
import { emaArr } from '../src/core/math.js';
import { evaluate } from '../src/scenarios/contract.js';
import { s3Geometry } from '../src/scenarios/s3-geometry.js';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const symbols  = arg('symbols', 'BTCUSDT').split(',').map(s => s.trim().toUpperCase());
const tf       = arg('tf', '1h');
const from     = arg('from', '2020-01-01');
const to       = arg('to', null);
const label    = arg('label', 'S3R1');
const bandSize = parseInt(arg('band', '10'), 10);
const exitMode = arg('exit', 'fixed');
const grossOnly = arg('costs', 'real') === 'none';
const entryMode = arg('entry', 'market');

if (!['market', 'limit'].includes(entryMode)) {
  console.error(`--entry must be "market" or "limit" (got "${entryMode}")`);
  process.exit(1);
}
if (!['fixed', 'trail'].includes(exitMode)) {
  console.error(`--exit must be "fixed" or "trail" (got "${exitMode}")`);
  process.exit(1);
}

const AVAILABLE = new Set(['klines', 'htfKlines']);
const QV = 7;

console.log(`\n⬡ S3 ${label} · ${symbols.join(' · ')} ${tf} · ${from} → ${to ?? 'now'} · VETO-ONLY`);
console.log(`entry model: ${entryMode === 'limit' ? 'LIMIT rested at the boundary — a retest (maker)' : 'MARKET at next bar open (taker)'}`);
console.log(`exit model: ${exitMode === 'trail' ? 'TRAILING e21 after 1R' : 'value target (POC/mid) + beyond-boundary stop'}`);
if (grossOnly) console.log('⚠ COSTS ZEROED — diagnostic only, not a tradable result');
console.log(`costs: taker ${(COST_DEFAULTS.takerFeePct * 100).toFixed(3)}%/side · slippage ${(COST_DEFAULTS.slippagePct * 100).toFixed(3)}%/side · timeout ${COST_DEFAULTS.timeoutBars} bars\n`);

const allTrades = [];
const perSymbol = {};
const reasonTotals = {};
const vetoTotals = {};

for (const symbol of symbols) {
  const signals = [];

  let run;
  try {
    run = await replay({
      symbol, tf, from, to, quiet: true,
      score: ({ d, cfg, htfData, regime, slice, funding }) => {
        const bse = {
          d, cfg, tf, regime, htfData, funding,
          assetClass: 'crypto_perp',
          available: AVAILABLE,
          volumes: slice.map(k => parseFloat(k[QV])),
        };
        const r = evaluate(S3, bse, { score: true });

        reasonTotals[r.reason ?? 'ELIGIBLE'] = (reasonTotals[r.reason ?? 'ELIGIBLE'] ?? 0) + 1;
        for (const v of r.vetoed) vetoTotals[v.id] = (vetoTotals[v.id] ?? 0) + 1;

        const geo = r.eligible ? s3Geometry(S3.prepare(bse, r.dir), cfg) : null;

        return {
          score: r.score ?? null,
          signalState: r.eligible ? 'ELIGIBLE' : (r.reason ?? 'INELIGIBLE'),
          dir: r.dir ?? null,
          geo,
          buckets: r.buckets ?? null,
          tiers: r.tiers ?? null,
        };
      },
      onRecord: (rec, { result }) => {
        if (result?.geo) {
          signals.push({ index: rec.i, score: rec.score, geo: result.geo, dir: rec.dir,
                         openTime: rec.openTime, buckets: result.buckets, tiers: result.tiers });
        }
      },
    });
  } catch (e) {
    console.error(`  ${symbol}: ${e.message}`);
    continue;
  }

  const trades = [];
  let freeFrom = -1;
  let skippedBusy = 0, noGeometry = 0, rejectedReward = 0;
  const expiries = {};

  const e21Series = exitMode === 'trail'
    ? emaArr(run.klines.map(k => parseFloat(k[4])), 21)
    : null;
  const simOpts = {
    exitMode, entryMode,
    ...(e21Series ? { e21: e21Series } : {}),
    ...(grossOnly ? { takerFeePct: 0, makerFeePct: 0, slippagePct: 0 } : {}),
  };

  for (const s of signals) {
    if (!s.geo.viable) { rejectedReward++; continue; }
    if (s.index <= freeFrom) { skippedBusy++; continue; }
    const t = simulateTrade(run.klines, s.index, s.geo, simOpts);
    if (!t) { noGeometry++; continue; }
    if (t.expired) { expiries[t.reason] = (expiries[t.reason] ?? 0) + 1; continue; }
    t.score = s.score;
    t.symbol = symbol;
    t.buckets = s.buckets;
    t.t1Norm = s.tiers?.t1Norm ?? null;
    t.t2Norm = s.tiers?.t2Norm ?? null;
    t.t3Norm = s.tiers?.t3Norm ?? null;
    trades.push(t);
    allTrades.push(t);
    freeFrom = t.exitIdx;
  }

  perSymbol[symbol] = {
    bars: run.records.length,
    signals: signals.length,
    taken: trades.length,
    skippedBusy, noGeometry, rejectedReward, expiries,
    elapsedS: +(run.meta.elapsedMs / 1000).toFixed(1),
    stats: summarize(trades),
  };

  const st = perSymbol[symbol].stats;
  console.log(
    `  ${symbol.padEnd(8)} ${String(run.records.length).padStart(6)} bars · ` +
    `${String(signals.length).padStart(5)} signals · ${String(rejectedReward).padStart(5)} sub-1.0R · ${String(trades.length).padStart(4)} taken · ` +
    `WR ${String(st.winRate ?? '-').padStart(5)}% · E ${String(st.expectancyR ?? '-').padStart(6)}R · ` +
    `total ${String(st.totalR ?? '-').padStart(7)}R · ${perSymbol[symbol].elapsedS}s`
  );
}

if (!allTrades.length) { console.log('\nNo trades. Nothing to measure.\n'); process.exit(1); }

// ── Score bands (telemetry — S3 does not gate on these) ───────────
const scores = allTrades.map(t => t.score);
const lo = Math.floor(Math.min(...scores) / bandSize) * bandSize;
const hi = Math.ceil((Math.max(...scores) + 1) / bandSize) * bandSize;

console.log(`\n── EXPECTANCY BY SCORE BAND (telemetry) ─────────────────────`);
console.log(`band       n     WR%     E[R]    ±SE    avgWin  avgLoss    PF   totalR`);
for (let b = lo; b < hi; b += bandSize) {
  const inBand = allTrades.filter(t => t.score >= b && t.score < b + bandSize);
  if (!inBand.length) continue;
  const s = summarize(inBand);
  console.log(
    `${String(b).padStart(3)}-${String(b + bandSize).padEnd(4)} ${String(s.n).padStart(5)} ` +
    `${String(s.winRate).padStart(6)}  ${String(s.expectancyR).padStart(7)} ` +
    `${String(s.seR).padStart(6)}  ${String(s.avgWinR).padStart(6)}  ${String(s.avgLossR).padStart(7)} ` +
    `${String(s.profitFactor ?? '-').padStart(6)} ${String(s.totalR).padStart(8)}`
  );
}

// ── DIRECTION SPLIT — the decision surface for a veto-only scenario ─
console.log(`\n── DIRECTION SPLIT ──────────────────────────────────────────`);
for (const dir of ['LONG', 'SHORT']) {
  const d = allTrades.filter(t => t.dir === dir);
  if (!d.length) { console.log(`${dir}: none`); continue; }
  const s = summarize(d);
  console.log(`${dir.padEnd(6)} n ${String(s.n).padStart(5)} · WR ${String(s.winRate).padStart(5)}% · E ${String(s.expectancyR).padStart(6)}R · CI [${s.ci95?.lo}, ${s.ci95?.hi}] · median ${s.medianR}R · best ${s.bestR}R`);
}

// ── PER-SYMBOL SPLIT — the stand-in for the top-decile-quoteVolume veto ─
// The evidence-backed S3 veto (fade illiquid alts, never liquid majors) is
// cross-sectional and cannot run in single-symbol replay. This split is the
// honest substitute: read the majors (BTC/ETH) against the alts by hand.
console.log(`\n── PER-SYMBOL E[R] (majors-vs-alts, read by hand) ───────────`);
for (const [sym, ps] of Object.entries(perSymbol)) {
  const s = ps.stats;
  if (!s || !s.n) { console.log(`${sym.padEnd(9)} none`); continue; }
  console.log(`${sym.padEnd(9)} n ${String(s.n).padStart(4)} · WR ${String(s.winRate).padStart(5)}% · E ${String(s.expectancyR).padStart(6)}R · CI [${s.ci95?.lo}, ${s.ci95?.hi}]`);
}

// ── Overall ───────────────────────────────────────────────────────
const all = summarize(allTrades);
console.log(`\n── EXITS ────────────────────────────────────────────────────`);
console.log(Object.entries(all.byReason).map(([k, v]) => `${k} ${v} (${(v / all.n * 100).toFixed(0)}%)`).join(' · '));
console.log(`avg hold ${all.avgBars} bars · median ${all.medianR}R · best ${all.bestR}R · worst ${all.worstR}R`);
console.log(`\n── VETO-ONLY BASELINE (take every eligible signal) ──────────`);
console.log(`E[R] ${all.expectancyR} · bootstrap 95% CI [${all.ci95?.lo}, ${all.ci95?.hi}] · WR ${all.winRate}% · best single trade = ${(all.topTradeShare * 100).toFixed(0)}% of total R`);
// Three-way verdict: a CI excluding zero on the NEGATIVE side is not "no
// edge", it is a significant ANTI-edge — the fade is systematically wrong on
// this sample. Reporting that as "includes zero" (the two-way test) would
// bury the most important thing a run can find.
if (all.ci95 && all.ci95.lo > 0) {
  console.log(`the interval excludes zero (positive) — S3 has an edge as a pure veto filter on this sample.`);
} else if (all.ci95 && all.ci95.hi < 0) {
  console.log(`⚠ the interval excludes zero on the NEGATIVE side — S3 is a significant ANTI-edge on this sample (the fade is being run over).`);
} else {
  console.log(`⚠ the interval includes zero — no demonstrated edge on this sample yet.`);
}

// ── Bucket coverage ───────────────────────────────────────────────
const instrumented = allTrades.filter(t => t.buckets);
if (instrumented.length) {
  const ids = Object.keys(instrumented[0].buckets);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const dead = [], always = [], discriminating = [];
  for (const id of ids) {
    const on  = instrumented.filter(t => t.buckets[id] > 0);
    const off = instrumented.filter(t => !(t.buckets[id] > 0));
    if (!on.length)  { dead.push(id);   continue; }
    if (!off.length) { always.push(id); continue; }
    discriminating.push({ id, fired: on.length, delta: mean(on.map(t => t.R)) - mean(off.map(t => t.R)) });
  }
  console.log(`\n── BUCKET COVERAGE (telemetry) ──────────────────────────────`);
  if (dead.length)   console.log(`⚠ NEVER fires: ${dead.join(', ')}`);
  if (always.length) console.log(`  always fires: ${always.join(', ')}`);
  discriminating.sort((a, b) => b.delta - a.delta);
  console.log(`  bucket                fired    ΔE[R] fired vs not`);
  for (const b of discriminating) {
    console.log(`  ${b.id.padEnd(22)} ${String(b.fired).padStart(5)}    ${b.delta >= 0 ? '+' : ''}${b.delta.toFixed(3)}`);
  }
}

console.log(`\n── ELIGIBILITY ──────────────────────────────────────────────`);
console.log(Object.entries(reasonTotals).map(([k, v]) => `${k} ${v}`).join(' · '));
console.log(`veto firings: ${Object.entries(vetoTotals).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`);

const outPath = path.join('results', `s3_${label}_${symbols.join('-')}_${tf}_${from}.json`);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(),
  label, symbols, tf, from, to: to ?? 'now',
  exitMode, entryMode,
  costs: { ...COST_DEFAULTS, exitMode },
  scenario: { id: S3.id, signalModel: S3.signalModel, denominators: S3.denominators, tierConfig: S3.tierConfig },
  perSymbol,
  overall: all,
  eligibility: reasonTotals, vetoes: vetoTotals,
  trades: allTrades,
}, null, 2));
console.log(`\n→ ${outPath}\n`);
