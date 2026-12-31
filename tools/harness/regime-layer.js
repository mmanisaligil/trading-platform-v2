// ══════════════════════════════════════════════════════════════════
// HARNESS · REGIME LAYER  (offline — shared market-state classifier)
//
// The whole project's most-repeated finding is that edges are REGIME-DEPENDENT
// (S1's sign flips 10/10 across calendar windows; S2 is a hump; S9 decayed).
// The scenarios were measured pooled across all history, which is exactly why
// the pooled numbers mislead. This layer classifies the market state each signal
// fired in, so the allocator (tools/portfolio.js) can route/condition by regime
// instead of averaging across regimes.
//
// TWO dimensions, deliberately from different sources:
//   • VOLATILITY — reuses the ENGINE's computeRegime verbatim (LOW/NORMAL/
//     ELEVATED/CHAOS). Golden, byte-identical, no divergent second definition.
//   • TREND — a harness-layer 50/200 EMA stack (BULL/BEAR/CHOP). The engine has
//     no trend/direction regime, and adding one to src/core would break golden.
//     This is the standard MA-stack classification — a-priori, NOT tuned to
//     returns (pure sign/stack logic, zero magnitude threshold to fit).
//
// Both are evaluated on the TRAILING window ending at the signal bar — the same
// tail the engine saw — so the tag is what was knowable at signal time, never
// hindsight.
// ══════════════════════════════════════════════════════════════════

import { regimeAt } from '../../src/live/regime-tag.js';

export { classifyTrend, regimeAt } from '../../src/live/regime-tag.js';

/**
 * tagTrades(trades, klinesBySymbol, opts) — mutate each trade in place, adding
 * `volRegime` and `trendRegime` from the market state at its signal bar
 * (matched by openTime against the symbol's kline cache). Returns counts of
 * tagged / untagged for reporting.
 */
export function tagTrades(trades, klinesBySymbol, opts = {}) {
  const indexBySymbol = {};
  for (const [sym, kl] of Object.entries(klinesBySymbol)) {
    const m = new Map();
    for (let i = 0; i < kl.length; i++) m.set(kl[i][0], i);
    indexBySymbol[sym] = m;
  }
  let tagged = 0, untagged = 0;
  for (const t of trades) {
    const kl = klinesBySymbol[t.symbol];
    const idx = kl && indexBySymbol[t.symbol].get(t.openTime);
    if (kl == null || idx == null) { t.volRegime = 'UNKNOWN'; t.trendRegime = 'UNKNOWN'; untagged++; continue; }
    const r = regimeAt(kl, idx, opts);
    t.volRegime = r.vol; t.trendRegime = r.trend; tagged++;
  }
  return { tagged, untagged };
}
