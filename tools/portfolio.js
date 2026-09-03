// ══════════════════════════════════════════════════════════════════
// TOOL · portfolio allocator  (offline — combines scenario results files)
//
//   node tools/portfolio.js results/s1_WF-S1_....json results/s2_WF-S2_....json \
//        --policy regime-gate --split 2024-01-01 --label S1S2
//
// Tier-A item 2: turn the "edges are regime-dependent" finding into a book. It
// loads two (or more) veto-scenario results files, tags every trade with the
// market REGIME it fired in (tools/harness/regime-layer.js — engine volatility
// + a harness trend stack), then combines the sleeves under a POLICY and
// measures the joint book against each sleeve alone, in-sample and out.
//
// Policies (all a-priori — NONE fitted to returns):
//   union       every trade from every sleeve, equal risk. The naive baseline.
//   regime-gate route by scenario affinity: S1 (trend continuation) only when
//               the trend regime AGREES with the trade direction (LONG in BULL,
//               SHORT in BEAR); S2 (compression breakout) everywhere except
//               CHAOS volatility (a breakout in chaos is noise). Other codes:
//               kept as-is (add affinities here as scenarios are added).
//
// Writes the combined book to results/portfolio_<label>_<policy>.json so
// tools/walk-forward.js can judge it out-of-sample like any scenario.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { summarize } from './harness/simulator.js';
import { tagTrades } from './harness/regime-layer.js';
import { loadKlines, intervalMs } from './lib/binance.js';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const files = process.argv.slice(2).filter(a => a.endsWith('.json') && fs.existsSync(a));
if (files.length < 2) { console.error(`usage: node tools/portfolio.js <s1.json> <s2.json> [--policy union|regime-gate] [--split DATE] [--label L]`); process.exit(1); }

const policy = arg('policy', 'regime-gate');
const split  = arg('split', '2024-01-01');
const label  = arg('label', 'PORT');
const splitMs = Date.parse(`${split}T00:00:00Z`);

// ── Load each sleeve, stamp its scenario code ─────────────────────
const sleeves = files.map(f => {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  const code = (path.basename(f).match(/^(s\d+)_/i)?.[1] ?? path.basename(f, '.json')).toUpperCase();
  const trades = (j.trades ?? []).filter(t => Number.isFinite(t.openTime));
  for (const t of trades) t.scenario = code;
  return { code, tf: j.tf, from: j.from, symbols: j.symbols ?? [...new Set(trades.map(t => t.symbol))], trades };
});

const tf = sleeves[0].tf;
const step = intervalMs(tf);
const allSymbols = [...new Set(sleeves.flatMap(s => s.symbols))];
const minFromMs = Math.min(...sleeves.map(s => Date.parse(`${s.from}T00:00:00Z`)).filter(Number.isFinite));

console.log(`\n⬡ PORTFOLIO ${label} · policy=${policy} · ${sleeves.map(s => s.code).join('+')} · ${tf} · split ${split}`);
console.log(`loading klines for ${allSymbols.length} symbols (regime tagging)…`);

// ── Load klines (with warmup for the 200-EMA trend stack) and tag ──
const klinesBySymbol = {};
for (const sym of allSymbols) {
  try {
    klinesBySymbol[sym] = await loadKlines({
      market: 'perp', symbol: sym, interval: tf,
      startMs: minFromMs - 400 * step, endMs: Date.now(), quiet: true,
    });
  } catch (e) { console.error(`  ${sym}: kline load failed (${e.message}) — its trades stay UNKNOWN regime`); }
}
const allTrades = sleeves.flatMap(s => s.trades);
const { tagged, untagged } = tagTrades(allTrades, klinesBySymbol, { window: 400, fast: 50, slow: 200 });
console.log(`tagged ${tagged} trades${untagged ? ` · ${untagged} UNKNOWN (no kline match)` : ''}\n`);

// ── Regime distribution per sleeve (is the finding visible?) ──────
const REGS_T = ['BULL', 'BEAR', 'CHOP', 'UNKNOWN'];
console.log(`── REGIME DISTRIBUTION per sleeve ───────────────────────────`);
for (const s of sleeves) {
  const byTrend = REGS_T.map(r => {
    const in_ = s.trades.filter(t => t.trendRegime === r);
    return in_.length ? `${r} ${in_.length}(E ${summarize(in_).expectancyR})` : null;
  }).filter(Boolean);
  console.log(`  ${s.code}: ${byTrend.join(' · ')}`);
}

// ── Allocation policy ─────────────────────────────────────────────
function keep(t) {
  if (policy === 'union') return true;
  if (policy === 'regime-gate') {
    if (t.scenario === 'S1') {
      return (t.trendRegime === 'BULL' && t.dir === 'LONG') ||
             (t.trendRegime === 'BEAR' && t.dir === 'SHORT');
    }
    if (t.scenario === 'S2') return t.volRegime !== 'CHAOS';
    return true;
  }
  console.error(`unknown policy ${policy}`); process.exit(1);
}
const book = allTrades.filter(keep).sort((a, b) => a.openTime - b.openTime);

// ── Compare: each sleeve alone vs the combined book, in/out of sample ─
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const seg = (ts) => ({ full: ts, train: ts.filter(t => t.openTime < splitMs), test: ts.filter(t => t.openTime >= splitMs) });
const line = (tag, ts) => {
  const s = summarize(ts);
  const sig = s.ci95 ? (s.ci95.lo > 0 ? ' ✓' : s.ci95.hi < 0 ? ' ✗' : ' ~') : '';
  console.log(`${tag.padEnd(24)} n ${String(s.n).padStart(5)} · E[R] ${String(s.expectancyR).padStart(7)} · CI [${String(s.ci95?.lo).padStart(7)}, ${String(s.ci95?.hi).padStart(7)}] · WR ${String(s.winRate).padStart(5)}%${sig}`);
  return s;
};

console.log(`\n── SLEEVES ALONE (full · train · test) ──────────────────────`);
for (const s of sleeves) {
  const g = seg(s.trades);
  line(`${s.code} full`, g.full);
  if (g.train.length) line(`${s.code} train (<${split})`, g.train);
  if (g.test.length)  line(`${s.code} test  (≥${split})`, g.test);
}
console.log(`\n── COMBINED BOOK · policy=${policy} ─────────────────────────`);
const g = seg(book);
const cFull = line('combined full', g.full);
const cTrain = g.train.length ? line(`combined train`, g.train) : null;
const cTest  = g.test.length  ? line(`combined test`, g.test)  : null;

// ── Verdict ───────────────────────────────────────────────────────
console.log(`\n── VERDICT ──────────────────────────────────────────────────`);
const bestSleeveTest = Math.max(...sleeves.map(s => summarize(seg(s.trades).test).expectancyR ?? -Infinity));
if (cTest) {
  const beats = cTest.expectancyR >= bestSleeveTest;
  const ciClears = cTest.ci95?.lo > 0;
  console.log(`combined OUT-OF-SAMPLE E[R] ${cTest.expectancyR} vs best single sleeve ${bestSleeveTest.toFixed(3)} · ` +
    `${beats ? 'combining HELPS' : 'combining does not beat the best sleeve'} out-of-sample.`);
  console.log(ciClears
    ? `  combined test CI excludes zero — the regime-conditioned book has a demonstrable OOS edge.`
    : `  combined test CI spans zero — smoother, but not yet CI-positive alone (small-n; forward-test).`);
}
console.log(`  (Equal risk per trade; capital/concurrency limits and cross-sleeve correlation not yet modelled.)`);

// ── Write the combined book for walk-forward ──────────────────────
const outPath = path.join('results', `portfolio_${label}_${policy}_${tf}.json`);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(), label, policy, split, tf,
  sleeves: sleeves.map(s => s.code), symbols: allSymbols, from: sleeves[0].from,
  overall: summarize(book),
  trades: book.map(t => ({ ...t, buckets: undefined })),   // drop bulky telemetry
}, null, 2));
console.log(`\n→ ${outPath}`);
console.log(`  walk-forward it:  node tools/walk-forward.js ${outPath} --rolling\n`);
