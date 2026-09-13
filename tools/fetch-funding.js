// ══════════════════════════════════════════════════════════════════
// TOOL · fetch funding-rate history into the local cache
//
//   node tools/fetch-funding.js --symbols BTCUSDT,ETHUSDT --from 2021-01-01
//
// Funding is the ONE positioning input with multi-year history on Binance
// (fapi/v1/fundingRate). Open interest and long/short ratio retain only ~30
// days, so a multi-year S5 backtest can only use funding — see
// docs/S5-FINDINGS.md. Cached one file per symbol, mirroring the kline cache:
//
//     data/perp/BTCUSDT_funding.json   [{ fundingTime, fundingRate }, …] asc
//
// Funding settles every 8h (3/day), so ~6,200 points cover 2021→2026.
// Fetch/cache logic lives in tools/lib/funding.js (shared with the paper book).
// ══════════════════════════════════════════════════════════════════

import { fetchFundingRange, writeFunding } from './lib/funding.js';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const symbols = arg('symbols', 'BTCUSDT').split(',').map(s => s.trim().toUpperCase());
const from    = arg('from', '2021-01-01');
const to      = arg('to', null);
const startMs = Date.parse(`${from}T00:00:00Z`);
const endMs   = to ? Date.parse(`${to}T00:00:00Z`) : Date.now();

if (!Number.isFinite(startMs)) { console.error(`bad --from "${from}"`); process.exit(1); }

console.log(`\n⬡ FETCH FUNDING · fapi.binance.com · ${from} → ${to ?? 'now'}\n`);

for (const symbol of symbols) {
  try {
    const clean = await fetchFundingRange(symbol, startMs, endMs);
    writeFunding(symbol, clean);
    const span = clean.length
      ? `${new Date(clean[0].fundingTime).toISOString().slice(0,10)} → ${new Date(clean[clean.length-1].fundingTime).toISOString().slice(0,10)}`
      : 'empty';
    const rates = clean.map(r => r.fundingRate);
    const absMax = rates.length ? Math.max(...rates.map(Math.abs)) : 0;
    console.log(`  ${symbol.padEnd(9)} ${String(clean.length).padStart(6)} points  ${span}  |max| ${(absMax*100).toFixed(4)}%/8h`);
  } catch (e) {
    console.error(`  ${symbol}  ✗ ${e.message}`);
    process.exitCode = 1;
  }
}
console.log('');
