// ══════════════════════════════════════════════════════════════════
// PREDICTIVE · ORDER-FLOW BOOK — live microstructure, display only  (pure)
//
// Rebuilds v0.8's live metrics without its three defects:
//   M-03  CVD windows read ring-buffer POSITIONS and rotated only when a trade
//         arrived → here buckets are keyed by wall-clock minute, so "5m" is the
//         current minute plus the previous four, trades or not.
//   M-02  OBI was computed from diff-stream deltas → here it is computed from a
//         partial-depth SNAPSHOT (depth10), top N levels, in notional.
//   M-04  frozen values when the socket died → the book reports each feed's
//         last-update time; the screen shows the age and goes stale.
//
// No scenario reads any of this. S5 is the scenario that would, and it is
// untestable in backtest (docs/S5-FINDINGS.md) — so this is context, labelled so.
// ══════════════════════════════════════════════════════════════════

const MIN = 60_000;

export function createFlowBook({ keepMinutes = 15, liqKeepMs = 15 * MIN, topLevels = 10 } = {}) {
  const buckets = new Map();                 // minute index → { buy, sell, n }  (quote notional)
  let liqs = [];
  let depth = null;
  let last = null;
  let first = null;                          // earliest trade seen — how much of a window is real

  function prune(t) {
    const floor = Math.floor(t / MIN) - keepMinutes;
    for (const k of buckets.keys()) if (k <= floor) buckets.delete(k);
    liqs = liqs.filter(l => t - l.time <= liqKeepMs).slice(-200);
  }

  return {
    /** aggTrade: buyerIsMaker=true means the aggressor SOLD (hit the bid). */
    addTrade({ price, qty, buyerIsMaker, time }) {
      const k = Math.floor(time / MIN);
      const b = buckets.get(k) ?? { buy: 0, sell: 0, n: 0 };
      const quote = price * qty;
      if (buyerIsMaker) b.sell += quote; else b.buy += quote;
      b.n++;
      buckets.set(k, b);
      if (!last || time >= last.time) last = { price, time };
      if (first === null || time < first) first = time;
    },

    /** Partial-depth snapshot: bids/asks as [[price, qty], …], best first. */
    setDepth({ bids, asks, time }) {
      const notional = (levels) => levels.slice(0, topLevels).reduce((s, [p, q]) => s + (+p) * (+q), 0);
      const bid = notional(bids), ask = notional(asks);
      depth = { bid, ask, obi: bid + ask > 0 ? (bid - ask) / (bid + ask) : 0, time };
    },

    /** forceOrder: side SELL = a LONG was liquidated (forced to sell); BUY = a SHORT. */
    addLiquidation({ side, price, qty, time }) {
      liqs.push({ side, price, qty, usd: price * qty, time, liquidated: side === 'SELL' ? 'LONG' : 'SHORT' });
    },

    metrics(t = Date.now()) {
      prune(t);
      const cur = Math.floor(t / MIN);
      const win = (m) => {
        let buy = 0, sell = 0, n = 0;
        for (const [k, b] of buckets) if (k > cur - m) { buy += b.buy; sell += b.sell; n += b.n; }
        return { buy, sell, delta: buy - sell, n };
      };
      const sum = (who) => liqs.filter(l => l.liquidated === who).reduce((s, l) => s + l.usd, 0);
      return {
        cvd1m: win(1), cvd5m: win(5), cvd15m: win(15),
        // How long the book has been collecting. A 15m window over 10s of data
        // is a 10s number — the screen must say so rather than label it 15m.
        coverageMs: first === null ? 0 : Math.max(0, t - first),
        depth, last,
        liqs: [...liqs].reverse(),
        liqLongUsd: sum('LONG'), liqShortUsd: sum('SHORT'),
      };
    },
  };
}
