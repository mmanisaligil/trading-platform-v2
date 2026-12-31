// ══════════════════════════════════════════════════════════════════
// HARNESS · funding-carry simulator  (the S9 layer, beside the contract)
//
// S9 is not a directional kline signal — it is a delta-neutral CARRY position
// (perp hedged against spot), so it has no `d`, no geometry, no stop/target.
// Its return is the funding STREAM, and because the two price legs cancel, the
// first-order return is a function of the funding series alone — which is why
// this simulator walks funding, not OHLC.
//
// Model: hold the RECEIVING side while funding is favourable and elevated.
//   funding > 0  ⇒ longs pay shorts  ⇒ receive by holding SHORT perp / LONG spot
//   funding < 0  ⇒ shorts pay longs  ⇒ receive by holding LONG perp / SHORT spot
// Enter when |funding| ≥ enterAbs; accrue |funding| each 8h settlement; exit
// when funding decays below exitAbs OR flips sign (never accrue an adverse
// settlement). One round-trip cost per episode (both legs, in and out).
//
// ── Declared approximation ────────────────────────────────────────
// "Price legs cancel" assumes a clean continuous hedge. For BTC/ETH-class
// names with deep spot that is a good first order; basis drift and the tail
// risk that the hedge breaks in a liquidation cascade are NOT modelled and
// would erode the Sharpe. This is a carry FLOOR, not a promise.
// ══════════════════════════════════════════════════════════════════

const SETTLE_PER_YEAR = 3 * 365;   // 8h funding → 3 per day

export const CARRY_DEFAULTS = Object.freeze({
  enterAbs: 0.0003,   // 0.03%/8h — elevated funding (baseline ≈ 0.01%)
  exitAbs:  0.0001,   // exit when funding returns to ~baseline
  cost:     0.0025,   // round-trip: both legs in+out + slippage (~0.25%)
});

/**
 * simulateCarry(rows, opts) → { perPeriod, episodes }
 * rows: [{ fundingTime, fundingRate }, …] ascending (fetch-funding output).
 * perPeriod: net return contributed at each settlement (0 while flat) — the
 * series used for Sharpe. episodes: one per completed carry hold.
 */
export function simulateCarry(rows, opts = {}) {
  const cfg = { ...CARRY_DEFAULTS, ...opts };
  const perPeriod = [];
  const episodes = [];

  let inPos = false, side = 0, gross = 0, holdN = 0, sign = 0;

  for (const { fundingRate: f } of rows) {
    let r = 0;
    if (inPos) {
      sign = f > 0 ? 1 : f < 0 ? -1 : 0;
      if (sign !== side || Math.abs(f) < cfg.exitAbs) {
        // exit — charge the round-trip cost, close the episode, DO NOT accrue
        // this (decayed or adverse) settlement.
        r -= cfg.cost;
        episodes.push({ gross, net: +(gross - cfg.cost).toFixed(6), holdN, holdDays: +(holdN * 8 / 24).toFixed(2) });
        inPos = false; side = 0; gross = 0; holdN = 0;
      } else {
        r += Math.abs(f); gross += Math.abs(f); holdN++;
      }
    } else if (Math.abs(f) >= cfg.enterAbs) {
      inPos = true; side = f > 0 ? 1 : -1;
      r += Math.abs(f); gross += Math.abs(f); holdN++;   // receive from entry settlement
    }
    perPeriod.push(r);
  }
  if (inPos) episodes.push({ gross, net: +(gross - cfg.cost).toFixed(6), holdN, holdDays: +(holdN * 8 / 24).toFixed(2) });

  return { perPeriod, episodes };
}

/**
 * summarizeCarry(perPeriod, episodes, settlements) → stats
 * Annualized return is the summed net divided by the span in years; Sharpe is
 * over the full per-settlement series (flat periods included — the honest
 * capital-always-available view).
 */
export function summarizeCarry(perPeriod, episodes) {
  const n = perPeriod.length;
  const totalNet = perPeriod.reduce((a, b) => a + b, 0);
  const years = n / SETTLE_PER_YEAR;
  const annualReturn = years > 0 ? totalNet / years : 0;

  const mean = totalNet / (n || 1);
  const varr = perPeriod.reduce((a, b) => a + (b - mean) ** 2, 0) / (n || 1);
  const sd = Math.sqrt(varr);
  const sharpe = sd > 0 ? (mean / sd) * Math.sqrt(SETTLE_PER_YEAR) : 0;

  const nEp = episodes.length;
  const wins = episodes.filter(e => e.net > 0).length;
  const avgHoldDays = nEp ? episodes.reduce((a, e) => a + e.holdDays, 0) / nEp : 0;
  const deployedSettlements = episodes.reduce((a, e) => a + e.holdN, 0);

  return {
    totalNetPct: +(totalNet * 100).toFixed(2),
    annualReturnPct: +(annualReturn * 100).toFixed(2),
    sharpe: +sharpe.toFixed(2),
    episodes: nEp,
    winRate: nEp ? +(100 * wins / nEp).toFixed(1) : 0,
    avgHoldDays: +avgHoldDays.toFixed(1),
    deployedPct: n ? +(100 * deployedSettlements / n).toFixed(1) : 0,
    years: +years.toFixed(2),
  };
}
