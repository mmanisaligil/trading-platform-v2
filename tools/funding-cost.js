// ══════════════════════════════════════════════════════════════════
// TOOL · funding-holding cost overlay  (offline — reads a results file)
//
//   node tools/funding-cost.js results/s2_WF-S2_..._4h_2021-01-01.json
//   node tools/funding-cost.js results/s1_WF-S1_....json --dir LONG
//
// The simulator charges entry/exit fees + slippage, but a DIRECTIONAL perp
// position also pays (or receives) FUNDING every 8h it is held. A 4h scenario
// whose trades last a day or more crosses several settlements — and a LONG pays
// funding in exactly the bull regimes where the trend scenarios look best, so
// the omission flatters them precisely where it matters. This overlay charges
// it, honestly and visibly, without touching the validated simulator or runner.
//
// ── The R conversion (why funding is not a rounding error) ─────────
// R is measured in units of the stop distance (risk = |entry − sl|), a few % of
// price. Funding is charged on the FULL notional (~= entry). So funding-in-R is
// amplified by entry/risk (~20–80×): a LONG paying 0.30% funding over a week on
// a 1.3%-risk stop loses ~0.23R to funding alone. That is the honest-money gap.
//
//   fundingR = −sideSign · Σ(funding over hold) · (entry / risk)
//     sideSign = +1 LONG, −1 SHORT      (LONG pays when funding > 0)
//
// Approximation declared: notional is held at `entry` (funding actually settles
// on the mark price at each 8h point); a first-order constant for these names.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { DATA_ROOT } from './lib/binance.js';
import { summarize } from './harness/simulator.js';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.error(`usage: node tools/funding-cost.js <results.json> [--dir LONG|SHORT]`); process.exit(1); }
const dirFilter = arg('dir', null);

const j = JSON.parse(fs.readFileSync(file, 'utf8'));
let trades = (j.trades ?? []).filter(t => Number.isFinite(t.entryTime) && Number.isFinite(t.exitTime));
if (dirFilter) trades = trades.filter(t => t.dir === dirFilter.toUpperCase());
if (!trades.length) { console.error(`no trades with entry/exit times in ${path.basename(file)}`); process.exit(1); }

// ── Load funding rows once per symbol present in the file ──────────
const fundingBySymbol = {};
const symbols = [...new Set(trades.map(t => t.symbol))];
for (const sym of symbols) {
  const f = path.join(DATA_ROOT, 'perp', `${sym}_funding.json`);
  fundingBySymbol[sym] = fs.existsSync(f)
    ? JSON.parse(fs.readFileSync(f, 'utf8')).sort((a, b) => a.fundingTime - b.fundingTime)
    : null;
}

// ── Charge funding over each hold ──────────────────────────────────
// Settlements strictly after entry and up to/at exit: a position entered at
// entryTime pays every 8h settlement it is still open through.
function fundingForTrade(t) {
  const rows = fundingBySymbol[t.symbol];
  if (!rows) return null;
  const risk = Math.abs(t.entry - t.sl);
  if (!(risk > 0)) return { fundingR: 0, sumF: 0, settlements: 0 };
  let sumF = 0, n = 0;
  for (const r of rows) {
    if (r.fundingTime <= t.entryTime) continue;
    if (r.fundingTime > t.exitTime) break;
    sumF += r.fundingRate; n++;
  }
  const sideSign = t.dir === 'LONG' ? 1 : -1;
  const fundingR = -sideSign * sumF * (t.entry / risk);
  return { fundingR: +fundingR.toFixed(4), sumF: +sumF.toFixed(6), settlements: n };
}

let missing = 0, totalFundingR = 0, totalSettl = 0, nLong = 0, nShort = 0, longDrag = 0, shortDrag = 0;
const adjusted = trades.map(t => {
  const fc = fundingForTrade(t);
  if (!fc) { missing++; return { ...t }; }
  totalFundingR += fc.fundingR; totalSettl += fc.settlements;
  if (t.dir === 'LONG') { nLong++; longDrag += fc.fundingR; } else { nShort++; shortDrag += fc.fundingR; }
  return { ...t, grossR: t.R, fundingR: fc.fundingR, R: +(t.R + fc.fundingR).toFixed(4) };
});

// ── Report ─────────────────────────────────────────────────────────
const before = summarize(trades);
const after  = summarize(adjusted);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const span = [...trades].sort((a, b) => a.entryTime - b.entryTime);

console.log(`\n⬡ FUNDING-HOLDING COST · ${path.basename(file)}${dirFilter ? ` · dir=${dirFilter.toUpperCase()}` : ''}`);
console.log(`${trades.length} trades · ${symbols.length} symbols · ${iso(span[0].entryTime)}→${iso(span[span.length - 1].exitTime)}` +
  (missing ? ` · ⚠ ${missing} trades on symbols with no funding cache (uncharged)` : ''));
console.log(`avg ${(totalSettl / (trades.length - missing || 1)).toFixed(1)} settlements/hold · total funding drag ${totalFundingR.toFixed(1)}R`);

console.log(`\n── E[R]  BEFORE → AFTER funding ─────────────────────────────`);
const line = (tag, s) => console.log(`${tag.padEnd(20)} n ${String(s.n).padStart(5)} · E[R] ${String(s.expectancyR).padStart(7)} · CI [${String(s.ci95?.lo).padStart(7)}, ${String(s.ci95?.hi).padStart(7)}] · WR ${String(s.winRate).padStart(5)}%`);
line('before (fees only)', before);
line('after  (+ funding)', after);
const drop = +(before.expectancyR - after.expectancyR).toFixed(3);
console.log(`\n→ funding costs ${drop >= 0 ? '' : '+'}${(-drop).toFixed(3)}R of expectancy per trade` +
  ` (${before.expectancyR} → ${after.expectancyR}).`);
const verdict = after.ci95?.lo > 0 ? `Edge SURVIVES funding — CI still excludes zero.`
  : before.ci95?.lo > 0 ? `⚠ Funding ERASES the edge — CI excluded zero before, spans it after.`
  : after.ci95?.hi < 0 ? `Edge INVERTS under funding — CI negative.`
  : `Edge was already not CI-positive; funding makes it ${after.expectancyR < before.expectancyR ? 'worse' : 'no better'}.`;
console.log(`  ${verdict}`);

if (nLong && nShort) {
  console.log(`\n── DIRECTION SPLIT of the funding drag ──────────────────────`);
  console.log(`LONG  ${String(nLong).padStart(5)} trades · ${(longDrag).toFixed(1)}R total · ${(longDrag / nLong).toFixed(4)}R/trade`);
  console.log(`SHORT ${String(nShort).padStart(5)} trades · ${(shortDrag).toFixed(1)}R total · ${(shortDrag / nShort).toFixed(4)}R/trade`);
  console.log(`(LONG pays when funding>0 — the bull-regime tax; SHORT is often a small rebate.)`);
}

const outPath = path.join('results', `fundingcost_${path.basename(file, '.json')}${dirFilter ? '_' + dirFilter.toUpperCase() : ''}.json`);
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(), source: path.basename(file), dirFilter,
  before: { expectancyR: before.expectancyR, ci95: before.ci95, n: before.n },
  after:  { expectancyR: after.expectancyR,  ci95: after.ci95,  n: after.n },
  totalFundingR: +totalFundingR.toFixed(2), avgSettlements: +(totalSettl / (trades.length - missing || 1)).toFixed(1),
  longDragPerTrade: nLong ? +(longDrag / nLong).toFixed(4) : null,
  shortDragPerTrade: nShort ? +(shortDrag / nShort).toFixed(4) : null,
}, null, 2));
console.log(`\n→ ${outPath}\n`);
