// ══════════════════════════════════════════════════════════════════
// HARNESS · positioning-data providers  (funding only, for now)
//
// The replay accepts per-bar funding/oi/ls providers: fn(bar) → value. This
// builds the funding provider from the cache `tools/fetch-funding.js` writes.
// OI and long/short ratio have no multi-year history on Binance (~30-day
// retention), so there is nothing to build for them here — S5 declares them
// declared gaps and requires only funding. See docs/S5-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { DATA_ROOT } from '../lib/binance.js';

const T_OPEN = 0;

/**
 * loadFunding(symbol) → { provider, count } | null
 *
 * provider(bar) returns the funding rate in force at the bar's open time —
 * the most recent settlement at or before it — or null before the first
 * settlement (so a scenario that requires funding correctly hard-fails on
 * the warm-up edge instead of reading a rate that did not exist yet).
 */
export function loadFunding(symbol) {
  const file = path.join(DATA_ROOT, 'perp', `${symbol}_funding.json`);
  if (!fs.existsSync(file)) return null;
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(rows) || !rows.length) return null;

  const times = rows.map(r => r.fundingTime);
  const rates = rows.map(r => r.fundingRate);

  const provider = (bar) => {
    const t = bar[T_OPEN];
    // rightmost settlement with fundingTime <= t (binary search).
    let lo = 0, hi = times.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= t) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return ans === -1 ? null : rates[ans];
  };

  return { provider, count: rows.length };
}
