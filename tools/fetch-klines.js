// ══════════════════════════════════════════════════════════════════
// TOOL · fetch klines into the local cache
//
//   node tools/fetch-klines.js --symbols BTCUSDT,ETHUSDT --tfs 1h,4h --from 2021-01-01
//   node tools/fetch-klines.js --symbols BTCUSDT --tfs 1h --from 2020-01-01 --market perp
//
// Defaults to the perp market, because that is what the panel trades and
// therefore the only market a calibration run may use (audit H-01).
// ══════════════════════════════════════════════════════════════════

import { loadKlines, checkSeries, readMeta, MARKETS } from './lib/binance.js';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const market  = arg('market', 'perp');
const symbols = arg('symbols', 'BTCUSDT').split(',').map(s => s.trim().toUpperCase());
const tfs     = arg('tfs', '1h,4h').split(',').map(s => s.trim());
const from    = arg('from', '2021-01-01');
const to      = arg('to', null);
const refresh = process.argv.includes('--refresh');

if (!MARKETS[market]) {
  console.error(`Unknown market "${market}". Expected one of: ${Object.keys(MARKETS).join(', ')}`);
  process.exit(1);
}

const startMs = Date.parse(`${from}T00:00:00Z`);
const endMs   = to ? Date.parse(`${to}T00:00:00Z`) : Date.now();
if (!Number.isFinite(startMs)) { console.error(`Bad --from "${from}" (expected YYYY-MM-DD)`); process.exit(1); }

console.log(`\n⬡ FETCH · market=${market} (${MARKETS[market].host}) · ${from} → ${to ?? 'now'}\n`);

for (const symbol of symbols) {
  for (const interval of tfs) {
    try {
      const k = await loadKlines({ market, symbol, interval, startMs, endMs, refresh });
      const integ = checkSeries(k, interval);
      const meta  = readMeta(market, symbol, interval);
      const span  = k.length
        ? `${new Date(k[0][0]).toISOString().slice(0, 10)} → ${new Date(k[k.length - 1][0]).toISOString().slice(0, 10)}`
        : 'empty';
      const missing = integ.gaps.reduce((s, g) => s + g.missingBars, 0);
      console.log(
        `  ${symbol} ${interval.padEnd(3)} ${String(k.length).padStart(7)} bars  ${span}` +
        `  gaps:${integ.gaps.length}${missing ? ` (${missing} bars)` : ''}` +
        `  cached:${meta?.bars ?? k.length}`
      );
    } catch (e) {
      console.error(`  ${symbol} ${interval}  ✗ ${e.message}`);
      process.exitCode = 1;
    }
  }
}
console.log('');
