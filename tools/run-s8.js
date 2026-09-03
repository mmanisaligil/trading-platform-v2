// ══════════════════════════════════════════════════════════════════
// TOOL · S8 cross-sectional momentum run  (the factor layer)
//
//   node tools/run-s8.js --tf 4h --from 2021-01-01
//   node tools/run-s8.js --symbols BTCUSDT,ETHUSDT,... --lookback 180 --hold 6 --k 3
//
// S8 ranks the universe by trailing (vol-adjusted) momentum each rebalance and
// holds a market-neutral book (long top-k, short bottom-k). The run reports the
// book's annualized return and Sharpe — and, given the S9 lesson that carry had
// decayed, ALSO the 2024→ out-of-sample slice inline. See
// tools/harness/xsection.js and docs/S8-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { simulateXSection, summarizeXSection, XS_DEFAULTS } from './harness/xsection.js';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const DEFAULT_UNIVERSE = [
  'BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT','ADAUSDT','LINKUSDT','AVAXUSDT','DOGEUSDT',
  'RLCUSDT','ZRXUSDT','YFIUSDT','KNCUSDT','QTUMUSDT','KSMUSDT','BANDUSDT','BATUSDT','XTZUSDT',
];

const symbols  = (arg('symbols') ? arg('symbols').split(',').map(s => s.trim().toUpperCase()) : DEFAULT_UNIVERSE);
const tf       = arg('tf', '4h');
const from     = arg('from', '2021-01-01');
const lookback = parseInt(arg('lookback', String(XS_DEFAULTS.lookback)), 10);
const hold     = parseInt(arg('hold', String(XS_DEFAULTS.hold)), 10);
const k        = parseInt(arg('k', String(XS_DEFAULTS.k)), 10);
const cost     = parseFloat(arg('cost', String(XS_DEFAULTS.cost)));
const volAdjust = arg('voladj', '1') !== '0';
const label    = arg('label', 'S8R1');
const opts = { tf, from, lookback, hold, k, cost, volAdjust };

console.log(`\n⬡ S8 ${label} · cross-sectional momentum · ${symbols.length} names · ${tf} · from ${from}`);
console.log(`lookback ${lookback} bars · rebalance every ${hold} bars · long/short top&bottom ${k} · ${volAdjust ? 'vol-adjusted' : 'raw'} · cost ${(cost * 100).toFixed(2)}%/reb`);
console.log(`market-neutral book: return = mean(fwd long) − mean(fwd short).\n`);

const result = simulateXSection(symbols, opts);
if (!result.rebalances.length) { console.log('No rebalances — check the universe/cache.\n'); process.exit(1); }

const full = summarizeXSection(result);
const oosMs = Date.parse('2024-01-01T00:00:00Z');
const oosRebs = result.rebalances.filter(r => r.t >= oosMs);
const oos = summarizeXSection({ ...result, rebalances: oosRebs });

const line = (tag, s) => console.log(
  `${tag.padEnd(22)} annual ${String(s.annualReturnPct ?? '-').padStart(7)}% · Sharpe ${String(s.sharpe ?? '-').padStart(5)} · ` +
  `WR ${String(s.winRate ?? '-').padStart(5)}% · ${String(s.rebalances).padStart(4)} rebals · ${s.years ?? '-'}y`
);

console.log(`── FULL SAMPLE ──────────────────────────────────────────────`);
line(`full (${from}→)`, full);
console.log(`\n── OUT-OF-SAMPLE (2024→) ────────────────────────────────────`);
line('held out 2024→', oos);
console.log(oos.sharpe >= 1
  ? `\nSharpe ≥ 1 out-of-sample — the factor persists (before short-borrow/execution frictions).`
  : `\n⚠ Sharpe < 1 out-of-sample — the factor has decayed on held-out data (the carry pattern).`);

// a peek at the most recent book, so the ranking is legible
const last = result.rebalances[result.rebalances.length - 1];
console.log(`\nlast book · LONG ${last.longs.join(',')} · SHORT ${last.shorts.join(',')}`);

const outPath = path.join('results', `s8_${label}_${tf}_${from}.json`);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(), label, symbols, opts,
  full, oos, rebalanceCount: result.rebalances.length,
}, null, 2));
console.log(`\n→ ${outPath}\n`);
