// ══════════════════════════════════════════════════════════════════
// TOOL · S9 funding-carry run  (the carry layer — beside the contract)
//
//   node tools/fetch-funding.js --symbols BTCUSDT --from 2021-01-01   # first
//   node tools/run-s9.js --symbols BTCUSDT,ETHUSDT,SOLUSDT --from 2021-01-01
//   node tools/run-s9.js --symbols <9 majors> --enter 0.0004 --exit 0.0001 --label S9R1
//
// S9 has no `d`, no geometry, no E[R] per stop/target trade — it is a
// delta-neutral carry, so the run measures carry economics: annualized return,
// Sharpe, deployment, per-episode. Reports each symbol and an equal-weight
// portfolio (diversification is most of the Sharpe). See
// tools/harness/carry.js and docs/S9-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { DATA_ROOT } from './lib/binance.js';
import { simulateCarry, summarizeCarry, CARRY_DEFAULTS } from './harness/carry.js';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const symbols  = arg('symbols', 'BTCUSDT,ETHUSDT,SOLUSDT').split(',').map(s => s.trim().toUpperCase());
const from     = arg('from', '2021-01-01');
const label    = arg('label', 'S9R1');
const enterAbs = parseFloat(arg('enter', String(CARRY_DEFAULTS.enterAbs)));
const exitAbs  = parseFloat(arg('exit',  String(CARRY_DEFAULTS.exitAbs)));
const cost     = parseFloat(arg('cost',  String(CARRY_DEFAULTS.cost)));
const fromMs   = Date.parse(`${from}T00:00:00Z`);
const opts = { enterAbs, exitAbs, cost };

console.log(`\n⬡ S9 ${label} · funding CARRY · ${symbols.join(' · ')} · from ${from}`);
console.log(`enter |funding| ≥ ${(enterAbs * 100).toFixed(3)}%/8h · exit < ${(exitAbs * 100).toFixed(3)}% · round-trip cost ${(cost * 100).toFixed(2)}%`);
console.log(`delta-neutral: hold the RECEIVING side (perp hedged vs spot); price legs cancel, funding is the return.\n`);

const portfolio = new Map();   // fundingTime → { sum, count } across symbols
const perSymbol = {};

for (const symbol of symbols) {
  const file = path.join(DATA_ROOT, 'perp', `${symbol}_funding.json`);
  if (!fs.existsSync(file)) { console.error(`  ${symbol}: no funding cache — run fetch-funding`); continue; }
  const rows = JSON.parse(fs.readFileSync(file, 'utf8')).filter(r => r.fundingTime >= fromMs);
  if (rows.length < 100) { console.error(`  ${symbol}: only ${rows.length} funding points — skipped`); continue; }

  const { perPeriod, episodes } = simulateCarry(rows, opts);
  const s = summarizeCarry(perPeriod, episodes);
  perSymbol[symbol] = s;

  // accumulate into the equal-weight portfolio series
  for (let i = 0; i < rows.length; i++) {
    const t = rows[i].fundingTime;
    const e = portfolio.get(t) ?? { sum: 0, count: 0 };
    e.sum += perPeriod[i]; e.count++;
    portfolio.set(t, e);
  }

  console.log(
    `  ${symbol.padEnd(9)} annual ${String(s.annualReturnPct).padStart(6)}% · Sharpe ${String(s.sharpe).padStart(5)} · ` +
    `${String(s.episodes).padStart(4)} eps · WR ${String(s.winRate).padStart(5)}% · hold ${String(s.avgHoldDays).padStart(5)}d · deployed ${String(s.deployedPct).padStart(4)}%`
  );
}

if (!portfolio.size) { console.log('\nNo funding data. Nothing to measure.\n'); process.exit(1); }

// ── Equal-weight portfolio: mean carry return across symbols each settlement ─
const times = [...portfolio.keys()].sort((a, b) => a - b);
const portPer = times.map(t => { const e = portfolio.get(t); return e.sum / e.count; });
const SETTLE_PER_YEAR = 3 * 365;
const totalNet = portPer.reduce((a, b) => a + b, 0);
const years = portPer.length / SETTLE_PER_YEAR;
const mean = totalNet / portPer.length;
const sd = Math.sqrt(portPer.reduce((a, b) => a + (b - mean) ** 2, 0) / portPer.length);
const portSharpe = sd > 0 ? (mean / sd) * Math.sqrt(SETTLE_PER_YEAR) : 0;

console.log(`\n── EQUAL-WEIGHT PORTFOLIO (${symbols.length} names) ─────────────────────`);
console.log(`annualized return ${(totalNet / years * 100).toFixed(2)}% · Sharpe ${portSharpe.toFixed(2)} · total ${(totalNet * 100).toFixed(1)}% over ${years.toFixed(1)}y`);
console.log(portSharpe >= 1
  ? `Sharpe ≥ 1 — the carry survives the modelled costs on this sample (before basis/tail risk).`
  : `⚠ Sharpe < 1 — the carry does not clear the cost/vol bar as configured.`);

const outPath = path.join('results', `s9_${label}_${symbols.join('-')}_${from}.json`);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(), label, symbols, from, opts,
  perSymbol, portfolio: { annualReturnPct: +(totalNet / years * 100).toFixed(2), sharpe: +portSharpe.toFixed(2), years: +years.toFixed(2) },
}, null, 2));
console.log(`\n→ ${outPath}\n`);
