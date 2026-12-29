// ══════════════════════════════════════════════════════════════════
// HARNESS · GENERIC VETO-ONLY RUNNER
//
// run-s2.js and run-s3.js were ~95% identical: same replay, same
// simulator, same summary format, differing only in the scenario, its
// geometry, and a handful of cosmetic labels. That duplication is the exact
// thing AGENT-HANDOFF.md flagged to collapse before a third veto-only
// scenario landed. This is that collapse — both are now thin wrappers over
// this one function.
//
// run-s1.js is deliberately NOT folded in: it carries the score-gated
// CALIBRATION path (gate fitting, score-band promotion candidates) that a
// veto-only run has no use for. Merging it would drag calibration machinery
// into a runner whose whole point is that there is no gate to fit.
//
// What a veto-only run measures is the ONLY thing that decides a veto-only
// scenario: does taking every eligible signal have a positive expectancy
// with a bootstrap interval excluding zero? The score bands are printed as
// telemetry; the numbers that matter are overall E[R] with its CI, the
// LONG/SHORT split, and (for scenarios whose edge is liquidity-conditioned)
// the per-symbol split.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';

import { replay } from './replay.js';
import { simulateTrade, summarize, COST_DEFAULTS } from './simulator.js';
import { emaArr } from '../../src/core/math.js';
import { evaluate } from '../../src/scenarios/contract.js';

const NO_COSTS = { takerFeePct: 0, makerFeePct: 0, slippagePct: 0 };   // --costs none
const AVAILABLE = new Set(['klines', 'htfKlines']);
const QV = 7;

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

/**
 * runVetoScenario(spec) — drive a veto-only scenario over the CLI args and
 * print the standard summary. spec:
 *   code           'S2' | 'S3' …  — banner + results-file prefix
 *   scenario       the built scenario (must be signalModel veto-only)
 *   geometry       (ctx, cfg) => geo | null
 *   minRewardR     the geometry's MIN_REWARD_R (only for the "sub-NR" label)
 *   entryLimitDesc banner text for --entry limit (the maker/retest wording)
 *   exitFixedDesc  banner text for --exit fixed (the target/stop wording)
 *   perSymbolSplit print the per-symbol E[R] section (liquidity-conditioned
 *                  scenarios want it; default off, preserving S2's output)
 *   providers      optional (symbol) => { funding?, oi?, ls? } of per-bar
 *                  provider fns forwarded to replay. Returning null for a
 *                  symbol skips it LOUDLY (a scenario that requires the data
 *                  then reports it, rather than running on absent data). Used
 *                  by S5, whose positioning inputs live outside analyze().
 */
export async function runVetoScenario(spec) {
  const {
    code, scenario, geometry, minRewardR = 1.5,
    entryLimitDesc, exitFixedDesc, perSymbolSplit = false, providers = null,
    defaultExit = 'fixed',   // S10 (trend-follow) defaults to 'trail'; --exit overrides
  } = spec;

  const symbols  = arg('symbols', 'BTCUSDT').split(',').map(s => s.trim().toUpperCase());
  const tf       = arg('tf', '1h');
  const from     = arg('from', '2020-01-01');
  const to       = arg('to', null);
  const label    = arg('label', `${code}R1`);
  const bandSize = parseInt(arg('band', '10'), 10);
  const exitMode = arg('exit', defaultExit);
  const grossOnly = arg('costs', 'real') === 'none';
  const entryMode = arg('entry', 'market');
  const rewardLabel = `sub-${minRewardR.toFixed(1)}R`;

  if (!['market', 'limit'].includes(entryMode)) {
    console.error(`--entry must be "market" or "limit" (got "${entryMode}")`);
    process.exit(1);
  }
  if (!['fixed', 'trail'].includes(exitMode)) {
    console.error(`--exit must be "fixed" or "trail" (got "${exitMode}")`);
    process.exit(1);
  }

  console.log(`\n⬡ ${code} ${label} · ${symbols.join(' · ')} ${tf} · ${from} → ${to ?? 'now'} · VETO-ONLY`);
  console.log(`entry model: ${entryMode === 'limit' ? entryLimitDesc : 'MARKET at next bar open (taker)'}`);
  console.log(`exit model: ${exitMode === 'trail' ? 'TRAILING e21 after 1R' : exitFixedDesc}`);
  if (grossOnly) console.log('⚠ COSTS ZEROED — diagnostic only, not a tradable result');
  console.log(`costs: taker ${(COST_DEFAULTS.takerFeePct * 100).toFixed(3)}%/side · slippage ${(COST_DEFAULTS.slippagePct * 100).toFixed(3)}%/side · timeout ${COST_DEFAULTS.timeoutBars} bars\n`);

  const allTrades = [];
  const perSymbol = {};
  const reasonTotals = {};
  const vetoTotals = {};

  for (const symbol of symbols) {
    const signals = [];

    // Positioning providers (S5). null for a symbol = its required data is
    // absent; skip it loudly rather than run the scenario on missing data.
    let symProviders = {};
    if (providers) {
      symProviders = providers(symbol);
      if (!symProviders) { console.error(`  ${symbol}: no positioning data cached — skipped`); continue; }
    }

    let run;
    try {
      run = await replay({
        symbol, tf, from, to, quiet: true,
        funding: symProviders.funding ?? null,
        oi: symProviders.oi ?? null,
        ls: symProviders.ls ?? null,
        score: ({ d, cfg, htfData, regime, slice, funding, oi, ls }) => {
          const bse = {
            d, cfg, tf, regime, htfData, funding, oi, ls,
            assetClass: 'crypto_perp',
            available: AVAILABLE,
            volumes: slice.map(k => parseFloat(k[QV])),
          };
          const r = evaluate(scenario, bse, { score: true });

          reasonTotals[r.reason ?? 'ELIGIBLE'] = (reasonTotals[r.reason ?? 'ELIGIBLE'] ?? 0) + 1;
          for (const v of r.vetoed) vetoTotals[v.id] = (vetoTotals[v.id] ?? 0) + 1;

          const geo = r.eligible ? geometry(scenario.prepare(bse, r.dir), cfg) : null;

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
      ...(grossOnly ? NO_COSTS : {}),
    };

    for (const s of signals) {
      if (!s.geo.viable) { rejectedReward++; continue; }
      if (s.index <= freeFrom) { skippedBusy++; continue; }
      const t = simulateTrade(run.klines, s.index, s.geo, simOpts);
      if (!t) { noGeometry++; continue; }
      if (t.expired) { expiries[t.reason] = (expiries[t.reason] ?? 0) + 1; continue; }
      t.score = s.score;
      t.symbol = symbol;
      t.openTime = s.openTime;     // signal-bar timestamp — lets walk-forward partition by date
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
      `${String(signals.length).padStart(5)} signals · ${String(rejectedReward).padStart(5)} ${rewardLabel} · ${String(trades.length).padStart(4)} taken · ` +
      `WR ${String(st.winRate ?? '-').padStart(5)}% · E ${String(st.expectancyR ?? '-').padStart(6)}R · ` +
      `total ${String(st.totalR ?? '-').padStart(7)}R · ${perSymbol[symbol].elapsedS}s`
    );
  }

  if (!allTrades.length) { console.log('\nNo trades. Nothing to measure.\n'); process.exit(1); }

  // ── Score bands (telemetry — a veto-only scenario does not gate on these) ─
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

  // ── PER-SYMBOL SPLIT — for a liquidity-conditioned scenario, the honest
  // stand-in for a cross-sectional veto that single-symbol replay cannot run.
  if (perSymbolSplit) {
    console.log(`\n── PER-SYMBOL E[R] (majors-vs-alts, read by hand) ───────────`);
    for (const [sym, ps] of Object.entries(perSymbol)) {
      const s = ps.stats;
      if (!s || !s.n) { console.log(`${sym.padEnd(9)} none`); continue; }
      console.log(`${sym.padEnd(9)} n ${String(s.n).padStart(4)} · WR ${String(s.winRate).padStart(5)}% · E ${String(s.expectancyR).padStart(6)}R · CI [${s.ci95?.lo}, ${s.ci95?.hi}]`);
    }
  }

  // ── Overall ───────────────────────────────────────────────────────
  const all = summarize(allTrades);
  console.log(`\n── EXITS ────────────────────────────────────────────────────`);
  console.log(Object.entries(all.byReason).map(([k, v]) => `${k} ${v} (${(v / all.n * 100).toFixed(0)}%)`).join(' · '));
  console.log(`avg hold ${all.avgBars} bars · median ${all.medianR}R · best ${all.bestR}R · worst ${all.worstR}R`);
  console.log(`\n── VETO-ONLY BASELINE (take every eligible signal) ──────────`);
  console.log(`E[R] ${all.expectancyR} · bootstrap 95% CI [${all.ci95?.lo}, ${all.ci95?.hi}] · WR ${all.winRate}% · best single trade = ${(all.topTradeShare * 100).toFixed(0)}% of total R`);
  // Three-way verdict. A CI excluding zero on the NEGATIVE side is not "no
  // edge", it is a significant ANTI-edge — the most important thing a run can
  // find, and what a two-way lo>0 test would bury (it did, for S3). The
  // positive-branch wording is unchanged from the original runners, so a
  // positive scenario's output is untouched.
  if (all.ci95 && all.ci95.lo > 0) {
    console.log(`the interval excludes zero — ${code} has an edge as a pure veto filter on this sample.`);
  } else if (all.ci95 && all.ci95.hi < 0) {
    console.log(`⚠ the interval excludes zero on the NEGATIVE side — ${code} is a significant ANTI-edge on this sample (the fade is being run over).`);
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

  // A gross run gets its own file: it must never replace the real result it is compared with.
  const outPath = path.join('results', `${code.toLowerCase()}_${label}${grossOnly ? '-gross' : ''}_${symbols.join('-')}_${tf}_${from}.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({
    generatedAt: new Date().toISOString(),
    label, symbols, tf, from, to: to ?? 'now',
    exitMode, entryMode,
    costs: { ...COST_DEFAULTS, ...(grossOnly ? NO_COSTS : {}), exitMode },
    scenario: { id: scenario.id, signalModel: scenario.signalModel, denominators: scenario.denominators, tierConfig: scenario.tierConfig },
    perSymbol,
    overall: all,
    eligibility: reasonTotals, vetoes: vetoTotals,
    trades: allTrades,
  }, null, 2));
  console.log(`\n→ ${outPath}\n`);
}
