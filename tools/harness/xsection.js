// ══════════════════════════════════════════════════════════════════
// HARNESS · cross-sectional engine  (the S8 layer, beside the contract)
//
// S8 is a FACTOR, not a single-instrument signal: it ranks the whole universe
// by momentum each rebalance and holds a market-neutral book — long the top,
// short the bottom. So it needs all symbols aligned by timestamp, which the
// per-symbol replay cannot do. This engine loads the cached klines for a
// universe, builds one master timeline, and walks it rebalance by rebalance.
//
// Momentum score at rebalance t: trailing return over L bars, optionally
// volatility-adjusted (÷ the stdev of the L bar-returns) so the highest-vol
// alt does not permanently top the ranking. Book return over the hold H is
// mean(forward return of longs) − mean(forward return of shorts), charged a
// per-rebalance turnover cost. Non-compounded (returns on constant notional).
// ══════════════════════════════════════════════════════════════════

import { readCache } from '../lib/binance.js';

const T_OPEN = 0, K_CLOSE = 4;

export const XS_DEFAULTS = Object.freeze({
  tf:        '4h',
  lookback:  180,     // L bars of trailing return (≈30d on 4h)
  hold:      42,      // H bars between rebalances (≈7d on 4h) — weekly, a-priori standard

  k:         3,       // long the top k, short the bottom k
  cost:      0.0010,  // per-rebalance book turnover cost (~0.1%)
  volAdjust: true,    // divide trailing return by its volatility
  market:    'perp',
});

const barsPerYear = (tf) => ({ '15m': 4 * 24 * 365, '1h': 24 * 365, '4h': 6 * 365, '1d': 365 }[tf] ?? 6 * 365);

/**
 * loadUniverse(symbols, tf, market) → { times, close }
 * close[symbol] is a Map<openTime, closePrice>; times is the sorted union of
 * all timestamps. 4h/1d bars are synchronised across symbols, so a symbol
 * simply has no entry before it listed (→ excluded from that rebalance).
 */
export function loadUniverse(symbols, tf, market) {
  const close = {};
  const tsSet = new Set();
  for (const s of symbols) {
    const k = readCache(market, s, tf);
    if (!k || !k.length) continue;
    const m = new Map();
    for (const row of k) { const t = row[T_OPEN]; m.set(t, parseFloat(row[K_CLOSE])); tsSet.add(t); }
    close[s] = m;
  }
  return { times: [...tsSet].sort((a, b) => a - b), close };
}

function stdev(a) {
  if (a.length < 2) return 0;
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length);
}

/**
 * simulateXSection(symbols, opts) → { rebalances, barsYr }
 * rebalances: [{ t, gross, net, longs, shorts }] — one market-neutral book
 * return per rebalance, over the hold H.
 */
export function simulateXSection(symbols, opts = {}) {
  const cfg = { ...XS_DEFAULTS, ...opts };
  const { times, close } = loadUniverse(symbols, cfg.tf, cfg.market);
  const fromMs = cfg.from ? Date.parse(`${cfg.from}T00:00:00Z`) : -Infinity;

  // index each symbol's series against the master timeline for O(1) lookups
  const idxAt = times.map(() => null);   // placeholder; we look up by Map directly
  const L = cfg.lookback, H = cfg.hold, k = cfg.k;
  const rebalances = [];

  for (let ti = L; ti + H < times.length; ti += H) {
    const t = times[ti];
    if (t < fromMs) continue;
    const tThen = times[ti - L];
    const tFwd = times[ti + H];

    const scored = [];
    for (const s of symbols) {
      const m = close[s]; if (!m) continue;
      const cNow = m.get(t), cThen = m.get(tThen), cFwd = m.get(tFwd);
      if (!(cNow > 0) || !(cThen > 0) || !(cFwd > 0)) continue;
      const ret = cNow / cThen - 1;
      let score = ret;
      if (cfg.volAdjust) {
        const rets = [];
        for (let j = ti - L + 1; j <= ti; j++) {
          const a = m.get(times[j]), b = m.get(times[j - 1]);
          if (a > 0 && b > 0) rets.push(a / b - 1);
        }
        const v = stdev(rets);
        score = v > 0 ? ret / v : 0;
      }
      const fwdRet = cFwd / cNow - 1;
      scored.push({ symbol: s, score, fwdRet });
    }
    if (scored.length < 2 * k) continue;   // not enough names to form both legs

    scored.sort((a, b) => b.score - a.score);
    const longs = scored.slice(0, k);
    const shorts = scored.slice(-k);
    const mean = (arr) => arr.reduce((x, y) => x + y.fwdRet, 0) / arr.length;
    const gross = mean(longs) - mean(shorts);     // market-neutral
    const net = gross - cfg.cost;                 // per-rebalance turnover cost
    rebalances.push({ t, gross, net, longs: longs.map(x => x.symbol), shorts: shorts.map(x => x.symbol) });
  }

  return { rebalances, barsYr: barsPerYear(cfg.tf), cfg };
}

/**
 * summarizeXSection({rebalances, barsYr, cfg}) → stats
 * Each rebalance return spans H bars; annualize by rebalances-per-year.
 */
export function summarizeXSection(result) {
  const { rebalances, barsYr, cfg } = result;
  const rets = rebalances.map(r => r.net);
  const n = rets.length;
  if (!n) return { rebalances: 0 };
  const rebPerYear = barsYr / cfg.hold;
  const total = rets.reduce((a, b) => a + b, 0);
  const mean = total / n;
  const sd = stdev(rets);
  const sharpe = sd > 1e-12 ? (mean / sd) * Math.sqrt(rebPerYear) : 0;   // 1e-12 guards float-epsilon variance
  const wins = rets.filter(r => r > 0).length;
  const years = n / rebPerYear;
  return {
    rebalances: n,
    annualReturnPct: +(mean * rebPerYear * 100).toFixed(2),
    sharpe: +sharpe.toFixed(2),
    winRate: +(100 * wins / n).toFixed(1),
    avgPerRebPct: +(mean * 100).toFixed(3),
    years: +years.toFixed(2),
  };
}
