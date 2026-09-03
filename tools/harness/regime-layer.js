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

import { computeRegime } from '../../src/core/regime.js';
import { emaArr } from '../../src/core/math.js';

const C = 4; // close column

/**
 * classifyTrend(closes, {fast, slow}) → 'BULL' | 'BEAR' | 'CHOP' | 'UNKNOWN'
 * Classic moving-average stack. BULL = fast above slow AND price above fast;
 * BEAR = the mirror; anything mixed (a transition) is CHOP. No magnitude
 * threshold — the only inputs are the sign of (fast−slow) and (price−fast),
 * so there is nothing here fitted to the outcome.
 */
export function classifyTrend(closes, { fast = 50, slow = 200 } = {}) {
  if (!closes || closes.length < slow + 2) return 'UNKNOWN';
  const ef = emaArr(closes, fast);
  const es = emaArr(closes, slow);
  const i = closes.length - 1;
  const price = closes[i], f = ef[i], s = es[i];
  if (![price, f, s].every(Number.isFinite)) return 'UNKNOWN';
  if (f > s && price > f) return 'BULL';
  if (f < s && price < f) return 'BEAR';
  return 'CHOP';
}

/**
 * regimeAt(klines, i, {window, fast, slow}) → { vol, trend }
 * Classify the market state at bar i from the trailing `window` bars ending at
 * i (default 400 — the 4h TFC candle count; computeRegime uses only the last
 * ~100, the EMA stack needs `slow`+ bars).
 */
export function regimeAt(klines, i, { window = 400, fast = 50, slow = 200 } = {}) {
  const start = Math.max(0, i - window + 1);
  const slice = klines.slice(start, i + 1);
  const vol = safeVol(slice);
  const closes = slice.map(k => parseFloat(k[C]));
  const trend = classifyTrend(closes, { fast, slow });
  return { vol, trend };
}

function safeVol(slice) {
  try {
    const r = computeRegime(slice);
    return typeof r === 'string' ? r : (r?.regime ?? 'NORMAL');
  } catch { return 'NORMAL'; }
}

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
