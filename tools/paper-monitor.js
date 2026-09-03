// ══════════════════════════════════════════════════════════════════
// TOOL · paper-test monitor  (offline — reads a results file)
//
//   node tools/paper-monitor.js results/s2_..._4h_2021-01-01.json --months 6
//   node tools/paper-monitor.js results/s1_..._4h_2021-01-01.json --dir LONG --months 6
//
// A forward paper test is a PRE-COMMITTED decision rule applied to signals as
// they print — not a new backtest. This is the monitoring half: point it at the
// freshest results file (re-run the scenario on updated klines first), and it
// scores the trailing window against the reference band from the full-sample
// backtest, emitting GO / WATCH / KILL. The reference band and the rule are
// fixed HERE, before the live data is seen, which is the whole point — see
// docs/PAPER-TEST-PROTOCOL.md.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { summarize } from './harness/simulator.js';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.error(`usage: node tools/paper-monitor.js <results.json> [--dir LONG|SHORT] [--months 6]`); process.exit(1); }
const dirFilter = arg('dir', null);
const months = parseInt(arg('months', '6'), 10);

// ── Pre-committed reference & decision rule (fixed before live data) ──
// Reference E[R] is the full-sample veto-only expectancy; the KILL floor is 0
// (the edge must not be negative over the window) and the WATCH floor is half
// the reference (a soft edge is tolerated, an inverted one is not). Minimum n
// guards against declaring anything on a handful of trades.
const RULE = Object.freeze({
  minTrades: 20,                 // below this: INSUFFICIENT, keep paper-trading
  killBelowR: 0.0,               // window E[R] < 0 over a full window ⇒ KILL
  watchBelowFrac: 0.5,           // < 50% of reference ⇒ WATCH (soft, not dead)
});

const j = JSON.parse(fs.readFileSync(file, 'utf8'));
let trades = (j.trades ?? []).filter(t => Number.isFinite(t.openTime));
if (dirFilter) trades = trades.filter(t => t.dir === dirFilter.toUpperCase());
if (!trades.length) { console.error(`no trades with openTime in ${path.basename(file)}`); process.exit(1); }
trades.sort((a, b) => a.openTime - b.openTime);

const reference = summarize(trades).expectancyR;      // full-sample backtest E[R]
const lastTs = trades[trades.length - 1].openTime;
const cutoff = lastTs - months * 30 * 86400000;
const window = trades.filter(t => t.openTime >= cutoff);
const win = summarize(window);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

console.log(`\n⬡ PAPER MONITOR · ${path.basename(file)}${dirFilter ? ` · dir=${dirFilter.toUpperCase()}` : ''}`);
console.log(`reference (full-sample) E[R] ${reference} · trailing ${months} months from ${iso(cutoff)}`);
console.log(`rule: KILL if window E[R] < ${RULE.killBelowR} · WATCH if < ${RULE.watchBelowFrac}× reference · need ≥ ${RULE.minTrades} trades\n`);

console.log(`── TRAILING WINDOW ──────────────────────────────────────────`);
console.log(`n ${win.n} · E[R] ${win.expectancyR} · CI [${win.ci95?.lo}, ${win.ci95?.hi}] · WR ${win.winRate}% · totalR ${win.totalR}`);

let verdict, note;
if (win.n < RULE.minTrades) {
  verdict = '◌ INSUFFICIENT';
  note = `only ${win.n} trades in the window — keep paper-trading, decide nothing yet.`;
} else if (win.expectancyR < RULE.killBelowR) {
  verdict = '✗ KILL';
  note = `window expectancy is negative — the edge is not present live; stop the paper allocation.`;
} else if (win.expectancyR < RULE.watchBelowFrac * reference) {
  verdict = '~ WATCH';
  note = `positive but below half the reference (${(RULE.watchBelowFrac * reference).toFixed(3)}) — soft phase, keep on paper, do not size up.`;
} else {
  verdict = '✓ GO';
  note = `window expectancy is at/above the reference band — the edge is showing live as backtested.`;
}
console.log(`\n→ ${verdict}: ${note}`);
console.log(`  (This is the monitoring half of the protocol. GO is permission to keep the`);
console.log(`   paper book running at reference size, never to skip to live — see the doc.)\n`);
