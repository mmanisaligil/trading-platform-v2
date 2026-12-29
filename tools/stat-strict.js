#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════════
// TOOL · STRICT STATISTICS   (offline — reads a family of results files)
//
//   node tools/stat-strict.js results/s1_WF-S1_*.json results/s2_WF-S2_*.json …
//
// The three follow-ups docs/STAT-HARDENING-FINDINGS.md left open. The settings
// below were written before the first run and aren't tuned to its output.
//
//   1. BLOCK BOOTSTRAP. tools/stat-harden.js resamples single trades, as if two
//      longs opened on the same day in BTC and ETH were unrelated. Here whole
//      calendar blocks are resampled (by entry): 1, 4 and 13 weeks.
//   2. EQUITY-CURVE DEFLATED SHARPE. R summed by exit week, 1R risked per trade,
//      empty weeks counted as zero. Deflated by the spread of the family's own
//      weekly Sharpes, for 8 to 100 trials.
//   3. PURGED CROSS-VALIDATION of the selection. No scenario parameter was fitted
//      to returns; what was chosen is the scenario. So 10 equal time folds, trades
//      open across a fold edge removed, and all 252 half-and-half splits: pick the
//      best scenario on one half, score it on the other.
//
// R is after fees and slippage and before funding, as in the published table.
// Diagnostics only: it sets no parameter and no gate.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { moments, clusterCI, clusterP, deflatedSharpe, selectionTest } from './lib/significance.js';

const WEEK = 7 * 86_400_000, BLOCKS = [1, 4, 13], FOLDS = 10, TRIALS = [8, 20, 40, 100];
const files = process.argv.slice(2).filter(a => a.endsWith('.json') && fs.existsSync(a));
if (files.length < 2) { console.error('usage: node tools/stat-strict.js <file1.json> <file2.json> …'); process.exit(1); }

const family = files.map(f => {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  return {
    code: (path.basename(f).match(/^(s\d+)_/i)?.[1] ?? path.basename(f, '.json')).toUpperCase(), file: path.basename(f),
    trades: (j.trades ?? []).filter(t => Number.isFinite(t.R) && Number.isFinite(t.entryTime) && Number.isFinite(t.exitTime)),
  };
}).filter(x => x.trades.length > 1);

const groups = (trades, key) => { const m = new Map(); for (const t of trades) { const k = key(t); m.has(k) ? m.get(k).push(t.R) : m.set(k, [t.R]); } return [...m.values()]; };
function weekly(trades) {
  const at = t => Math.floor(t.exitTime / WEEK), ks = trades.map(at), lo = Math.min(...ks), hi = Math.max(...ks);
  const out = new Array(hi - lo + 1).fill(0);
  trades.forEach((t, i) => { out[ks[i] - lo] += t.R; });
  return out;
}
const f3 = x => (x >= 0 ? '+' : '') + x.toFixed(3);

console.log('\n── 1 · BLOCK BOOTSTRAP · mean R, 95% interval, one-sided p ──');
for (const x of family) {
  x.mean = moments(x.trades.map(t => t.R)).mean;
  x.blocks = Object.fromEntries(BLOCKS.map(w => { const c = groups(x.trades, t => Math.floor(t.entryTime / (w * WEEK))); return [w, { blocks: c.length, ...clusterCI(c, { iters: 5000 }), p: clusterP(c) }]; }));
}
family.sort((a, b) => b.mean - a.mean);
for (const x of family) console.log(`${x.code.padEnd(4)} n ${String(x.trades.length).padStart(5)}  mean ${f3(x.mean)}  ` + BLOCKS.map(w => { const b = x.blocks[w]; return `${w}w [${f3(b.lo)}, ${f3(b.hi)}] p ${b.p.toFixed(4)}`; }).join('  '));

console.log('\n── 2 · EQUITY-CURVE DEFLATED SHARPE · weekly R ──');
for (const x of family) { x.weeks = weekly(x.trades); const m = moments(x.weeks); x.sharpe = m.sd > 0 ? m.mean / m.sd : 0; }
const sdSharpe = moments(family.map(x => x.sharpe)).sd;
console.log(`spread of the family's weekly Sharpes ${sdSharpe.toFixed(3)}`);
for (const x of family) {
  x.dsr = Object.fromEntries(TRIALS.map(n => [n, deflatedSharpe(x.weeks, { trials: n, sdSharpe }).dsr]));
  console.log(`${x.code.padEnd(4)} ${String(x.weeks.length).padStart(4)} weeks  Sharpe ${f3(x.sharpe)} (year ${f3(x.sharpe * Math.sqrt(52))})  ` + TRIALS.map(n => `N${n} ${x.dsr[n].toFixed(3)}`).join('  '));
}

console.log('\n── 3 · PURGED CROSS-VALIDATION OF THE SELECTION ──');
const from = Math.max(...family.map(x => Math.min(...x.trades.map(t => t.entryTime)))), to = Math.min(...family.map(x => Math.max(...x.trades.map(t => t.exitTime))));
const fold = ms => Math.floor((ms - from) / ((to - from + 1) / FOLDS));
function foldsOf(trades) {
  const row = Array.from({ length: FOLDS }, () => ({ sum: 0, n: 0 }));
  let purged = 0;
  for (const t of trades) {
    if (t.entryTime < from || t.exitTime > to) continue;
    const a = fold(t.entryTime);
    if (a !== fold(t.exitTime)) { purged++; continue; }
    row[a].sum += t.R; row[a].n++;
  }
  return { row, purged };
}
for (const x of family) Object.assign(x, foldsOf(x.trades));
const day = ms => new Date(ms).toISOString().slice(0, 10);
console.log(`${day(from)} → ${day(to)} · ${FOLDS} folds · purged ${family.map(x => `${x.code} ${x.purged}`).join(', ')}`);
const positive = family.filter(x => x.mean > 0);
const cv = {};
for (const [name, set] of [['all', family], ['positive', positive]]) {
  if (set.length < 2) continue;
  const r = cv[name] = selectionTest(set.map(x => x.row));
  console.log(`${name === 'all' ? 'whole family' : 'positive ones only'} (${set.length}): pick makes money out of sample in ${(r.positive * 100).toFixed(0)}% of ${r.splits} splits, mean ${f3(r.meanR)}R, below the middle rank in ${(r.pbo * 100).toFixed(0)}% · picked ${set.map((x, i) => `${x.code} ${r.picks[i]}`).filter(s => !s.endsWith(' 0')).join(', ')}`);
}
for (const x of positive) console.log(`${x.code.padEnd(4)} R per fold  ${x.row.map(c => (c.n ? f3(c.sum / c.n) : '  none')).join(' ')}`);

const out = 'results/statstrict.json';
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), sdSharpe, cv, family: family.map(({ code, file, trades, mean, blocks, sharpe, dsr, row, purged }) => ({ code, file, n: trades.length, mean, blocks, weeklySharpe: sharpe, dsr, folds: row, purged })) }, null, 2));
console.log(`\n→ ${out}\n`);
