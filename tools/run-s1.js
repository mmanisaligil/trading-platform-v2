// ══════════════════════════════════════════════════════════════════
// TOOL · S1 calibration run  (spec §8 procedure · §9.3 run matrix)
//
//   R1  node tools/run-s1.js --symbols BTCUSDT --tf 1h --from 2020-01-01
//   R2  node tools/run-s1.js --symbols BTCUSDT,ETHUSDT,SOLUSDT --tf 1h --from 2020-01-01 --label R2
//
// Runs S1 with the gate FULLY OPEN, simulates every eligible signal, and
// reports expectancy by score band plus the cumulative expectancy of
// "take everything at or above X" — the curve a gate is read off.
//
// This tool prints a candidate gate. It does not write one. The
// recurring failure in this project's lineage (v7.1 → v8.1, rediscovered
// three times) was an open-gate run's temporary value silently becoming
// committed config, so promoting a number stays a separate deliberate
// act performed by a human reading this output.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';

import { replay } from './harness/replay.js';
import { simulateTrade, summarize, COST_DEFAULTS } from './harness/simulator.js';
import { S1 } from '../src/scenarios/s1-trend-continuation.js';
import { emaArr } from '../src/core/math.js';
import { evaluate } from '../src/scenarios/contract.js';
import { s1Geometry } from '../src/scenarios/s1-geometry.js';
import { arg } from './lib/args.js';

const symbols = arg('symbols', 'BTCUSDT').split(',').map(s => s.trim().toUpperCase());
const tf      = arg('tf', '1h');
const from    = arg('from', '2020-01-01');
const to      = arg('to', null);
const label   = arg('label', 'R1');
const bandSize = parseInt(arg('band', '10'), 10);
const exitMode = arg('exit', 'fixed');     // 'fixed' (spec 7a) | 'trail' (spec 7b)
// --costs none runs the same trades with fees and slippage zeroed. Not a
// tradable result -- a diagnostic that separates "no edge" from "an edge
// smaller than the cost of trading it".
const grossOnly = arg('costs', 'real') === 'none';
const entryMode = arg('entry', 'market');  // 'market' | 'limit' (maker, rests at the anchor)

if (!['market', 'limit'].includes(entryMode)) {
  console.error(`--entry must be "market" or "limit" (got "${entryMode}")`);
  process.exit(1);
}

if (!['fixed', 'trail'].includes(exitMode)) {
  console.error(`--exit must be "fixed" or "trail" (got "${exitMode}")`);
  process.exit(1);
}

const NO_COSTS = { takerFeePct: 0, makerFeePct: 0, slippagePct: 0 };   // --costs none
const AVAILABLE = new Set(['klines', 'htfKlines']);
const QV = 7;

console.log(`\n⬡ S1 ${label} · ${symbols.join(' · ')} ${tf} · ${from} → ${to ?? 'now'} · GATE OPEN`);
console.log(`entry model: ${entryMode === 'limit' ? 'LIMIT rested at the entry anchor (maker)' : 'MARKET at next bar open (taker)'}`);
console.log(`exit model: ${exitMode === 'trail' ? 'TRAILING e21 after 1R (spec 7b)' : 'fixed structural TP2 + break-even (spec 7a)'}`);
if (grossOnly) console.log('⚠ COSTS ZEROED — diagnostic only, not a tradable result');
console.log(`costs: taker ${(COST_DEFAULTS.takerFeePct * 100).toFixed(3)}%/side · slippage ${(COST_DEFAULTS.slippagePct * 100).toFixed(3)}%/side · ` +
            `${COST_DEFAULTS.partialAtTp1 * 100}% off at TP1 then break-even · timeout ${COST_DEFAULTS.timeoutBars} bars\n`);

const allTrades = [];
const perSymbol = {};
const reasonTotals = {};
const vetoTotals = {};

for (const symbol of symbols) {
  const signals = [];      // { index, score, geo, dir }

  let run;
  try {
    run = await replay({
      symbol, tf, from, to, quiet: true,
      score: ({ d, cfg, htfData, regime, slice, funding }) => {
        const base = {
          d, cfg, tf, regime, htfData, funding,
          assetClass: 'crypto_perp',
          available: AVAILABLE,
          volumes: slice.map(k => parseFloat(k[QV])),
        };
        const r = evaluate(S1, base, { score: true });

        reasonTotals[r.reason ?? 'ELIGIBLE'] = (reasonTotals[r.reason ?? 'ELIGIBLE'] ?? 0) + 1;
        for (const v of r.vetoed) vetoTotals[v.id] = (vetoTotals[v.id] ?? 0) + 1;

        // Geometry is built from the SAME base the score was built from,
        // so the leg and pullback extreme behind the stop are the ones
        // the buckets actually scored — not a second, separately
        // reconstructed context that could drift from it.
        const geo = r.eligible ? s1Geometry(S1.prepare(base, r.dir), cfg) : null;

        // The scenario is UNCALIBRATED by construction, so there is no
        // signalState to speak of. The run exists to produce the number
        // that will create one.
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

  // ── Trades, non-overlapping ───────────────────────────────────
  // One position at a time. A signal that fires while a trade is open is
  // counted as a signal but not taken, which is what the panel does with
  // maxOrders = 1 and keeps the trade population honest.
  const trades = [];
  let freeFrom = -1;
  let skippedBusy = 0, noGeometry = 0, rejectedReward = 0;
  const expiries = {};

  // e21 over the full series, for the trailing exit. Computed once here
  // rather than per bar: the EMA seed effect is long gone thousands of
  // bars in, and the trailing stop only ever reads bars the trade has
  // already lived through.
  const e21Series = exitMode === 'trail'
    ? emaArr(run.klines.map(k => parseFloat(k[4])), 21)
    : null;
  const simOpts = {
    exitMode, entryMode,
    ...(e21Series ? { e21: e21Series } : {}),
    ...(grossOnly ? NO_COSTS : {}),
  };

  for (const s of signals) {
    if (!s.geo.viable) { rejectedReward++; continue; }
    if (s.index <= freeFrom) { skippedBusy++; continue; }
    const t = simulateTrade(run.klines, s.index, s.geo, simOpts);
    if (!t) { noGeometry++; continue; }
    // A limit order that never filled is not a trade and must not be
    // counted as one — but the RATE matters, because a fill model that
    // only fills 20% of signals is selecting a different population.
    if (t.expired) { expiries[t.reason] = (expiries[t.reason] ?? 0) + 1; continue; }
    t.score = s.score;
    t.symbol = symbol;
    t.openTime = s.openTime;     // for walk-forward date partitioning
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
    `${String(signals.length).padStart(5)} signals · ${String(rejectedReward).padStart(5)} sub-1.5R · ${String(trades.length).padStart(4)} taken · ` +
    `WR ${String(st.winRate ?? '-').padStart(5)}% · E ${String(st.expectancyR ?? '-').padStart(6)}R · ` +
    `total ${String(st.totalR ?? '-').padStart(7)}R · ${perSymbol[symbol].elapsedS}s`
  );
}

if (!allTrades.length) { console.log('\nNo trades. Nothing to fit.\n'); process.exit(1); }

// ── Score bands ───────────────────────────────────────────────────
const scores = allTrades.map(t => t.score);
const lo = Math.floor(Math.min(...scores) / bandSize) * bandSize;
const hi = Math.ceil((Math.max(...scores) + 1) / bandSize) * bandSize;

console.log(`\n── EXPECTANCY BY SCORE BAND ─────────────────────────────────`);
console.log(`band       n     WR%     E[R]    ±SE    avgWin  avgLoss    PF   totalR`);

const bands = [];
for (let b = lo; b < hi; b += bandSize) {
  const inBand = allTrades.filter(t => t.score >= b && t.score < b + bandSize);
  if (!inBand.length) continue;
  const s = summarize(inBand);
  bands.push({ from: b, to: b + bandSize, ...s });
  console.log(
    `${String(b).padStart(3)}-${String(b + bandSize).padEnd(4)} ${String(s.n).padStart(5)} ` +
    `${String(s.winRate).padStart(6)}  ${String(s.expectancyR).padStart(7)} ` +
    `${String(s.seR).padStart(6)}  ${String(s.avgWinR).padStart(6)}  ${String(s.avgLossR).padStart(7)} ` +
    `${String(s.profitFactor ?? '-').padStart(6)} ${String(s.totalR).padStart(8)}`
  );
}

// ── Cumulative: "take everything at or above X" ───────────────────
console.log(`\n── CUMULATIVE — take every signal scoring ≥ X ───────────────`);
console.log(`  ≥X      n     WR%     E[R]    ±SE   totalR   share`);

const cumulative = [];
for (let x = lo; x < hi; x += bandSize) {
  const at = allTrades.filter(t => t.score >= x);
  if (!at.length) continue;
  const s = summarize(at);
  cumulative.push({ threshold: x, ...s });
  const flag = s.ci95 && s.ci95.lo > 0 ? '  ← 95% CI excludes zero' : '';
  console.log(
    `${String(x).padStart(4)} ${String(s.n).padStart(7)} ${String(s.winRate).padStart(6)}  ` +
    `${String(s.expectancyR).padStart(7)} ${String(s.seR).padStart(6)} ${String(s.totalR).padStart(8)} ` +
    `${String((s.n / allTrades.length * 100).toFixed(0)).padStart(5)}%${flag}`
  );
}

// ── LONG / SHORT split → shortDelta evidence ──────────────────────
console.log(`\n── DIRECTION SPLIT (shortDelta evidence) ────────────────────`);
for (const dir of ['LONG', 'SHORT']) {
  const d = allTrades.filter(t => t.dir === dir);
  if (!d.length) { console.log(`${dir}: none`); continue; }
  const s = summarize(d);
  console.log(`${dir.padEnd(6)} n ${String(s.n).padStart(5)} · WR ${String(s.winRate).padStart(5)}% · E ${String(s.expectancyR).padStart(6)}R ±${s.seR} · median ${s.medianR}R · best ${s.bestR}R`);
}

// ── Exit mix and stop provenance ──────────────────────────────────
const all = summarize(allTrades);
console.log(`\n── EXITS ────────────────────────────────────────────────────`);
console.log(Object.entries(all.byReason).map(([k, v]) => `${k} ${v} (${(v / all.n * 100).toFixed(0)}%)`).join(' · '));
const slSrc = {};
for (const t of allTrades) slSrc[t.slSource] = (slSrc[t.slSource] ?? 0) + 1;
console.log(`stop anchor: ${Object.entries(slSrc).map(([k, v]) => `${k} ${v} (${(v / all.n * 100).toFixed(0)}%)`).join(' · ')}`);
console.log(`avg hold ${all.avgBars} bars · median ${all.medianR}R · best ${all.bestR}R · worst ${all.worstR}R`);
console.log(`E[R] ${all.expectancyR} · bootstrap 95% CI [${all.ci95?.lo}, ${all.ci95?.hi}] · best single trade = ${(all.topTradeShare * 100).toFixed(0)}% of total R`);

// ── Bucket coverage ───────────────────────────────────────────────
// A bucket that never fires is not neutral: it sits in the derived
// denominator and can only deflate its tier. A bucket that always fires
// carries no information. Neither throws — scoring a legitimate 0 for
// every bar is indistinguishable, to the contract layer, from a bucket
// that simply is not firing today. That is audit C-03's failure mode in
// a new costume, so it is reported on every run instead of being found
// by hand a thousand trades later.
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

  console.log(`\n── BUCKET COVERAGE ──────────────────────────────────────────`);
  if (dead.length)   console.log(`⚠ NEVER fires — dead denominator weight: ${dead.join(', ')}`);
  if (always.length) console.log(`  always fires — carries no information: ${always.join(', ')}`);
  discriminating.sort((a, b) => b.delta - a.delta);
  console.log(`  bucket                fired    ΔE[R] fired vs not`);
  for (const b of discriminating) {
    console.log(`  ${b.id.padEnd(22)} ${String(b.fired).padStart(5)}    ${b.delta >= 0 ? '+' : ''}${b.delta.toFixed(3)}`);
  }
}

console.log(`\n── ELIGIBILITY ──────────────────────────────────────────────`);
console.log(Object.entries(reasonTotals).map(([k, v]) => `${k} ${v}`).join(' · '));
console.log(`veto firings: ${Object.entries(vetoTotals).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`);

// ── Candidate gate ────────────────────────────────────────────────
// Where cumulative expectancy turns positive AND STAYS positive, with a
// sample big enough for the claim. Reported as a candidate only.
let candidate = null;
for (let i = 0; i < cumulative.length; i++) {
  const rest = cumulative.slice(i);
  if (rest.every(c => c.expectancyR > 0) && cumulative[i].n >= 30) { candidate = cumulative[i]; break; }
}

console.log(`\n── CANDIDATE GATE ───────────────────────────────────────────`);
if (candidate) {
  const significant = candidate.ci95 && candidate.ci95.lo > 0;
  console.log(`gates['${tf}'] ≈ ${candidate.threshold}  ·  n=${candidate.n} · E=${candidate.expectancyR}R ±${candidate.seR} · WR ${candidate.winRate}%`);
  console.log(`bootstrap 95% CI [${candidate.ci95?.lo}, ${candidate.ci95?.hi}]`);
  console.log(significant
    ? `the resampled interval excludes zero — the sample supports the claim.`
    : `⚠ the resampled interval includes zero. NOT a fittable gate: the apparent edge`
    + `
  is not separable from the handful of trades carrying it.`);
} else {
  console.log(`No threshold gives sustained positive expectancy on this sample.`);
  console.log(`That is a result, not a failure: it says S1 as declared does not have an edge HERE.`);
  console.log(`Check the exit mix and stop anchor above before touching bucket weights.`);
}
console.log(`\nNothing was written to config. Promoting a gate is a separate, deliberate act.\n`);

// A gross run gets its own file: it must never replace the real result it is compared with.
const outPath = path.join('results', `s1_${label}${grossOnly ? '-gross' : ''}_${symbols.join('-')}_${tf}_${from}.json`);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(),
  label, symbols, tf, from, to: to ?? 'now',
  exitMode,
  costs: { ...COST_DEFAULTS, ...(grossOnly ? NO_COSTS : {}), exitMode },
  scenario: { id: S1.id, denominators: S1.denominators, tierConfig: S1.tierConfig, gates: S1.gates },
  perSymbol, bands, cumulative,
  overall: all,
  eligibility: reasonTotals, vetoes: vetoTotals,
  candidate,
  trades: allTrades,
}, null, 2));
console.log(`→ ${outPath}\n`);
