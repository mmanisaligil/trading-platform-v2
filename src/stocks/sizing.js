// ══════════════════════════════════════════════════════════════════
// STOCKS · POSITION SIZING + ORDER TICKET   (pure — browser and node)
//
// The user's account rules (2026-10-11): a $50 account, $10 margin per
// ticker at 3x (about $30 notional), at most 5 positions open, intraday
// only, manual entry on Binance. Exits: 50% at TP1, 50% at TP2, stop to
// break-even after TP1.
//
// Binance facts that shape the numbers:
//   - quantity moves in steps (0.01 on the equity perps), always rounded
//     DOWN — the deployed notional is usually below $30 (SPY ≈ $23);
//   - the $5 minimum notional applies to opening orders; reduce-only exits
//     are exempt, so a TP leg may be smaller than $5;
//   - a 50/50 split needs at least 2 steps. An odd step count puts the
//     extra step on TP1 (bank more early); 1 step cannot be split at all.
//
// Nothing here places an order. The ticket is what the operator types in.
// ══════════════════════════════════════════════════════════════════

export const ACCOUNT = Object.freeze({
  equityUsd: 50,
  marginPerPositionUsd: 10,
  leverage: 3,
  maxPositions: 5,
  tp1Fraction: 0.5,
  breakEvenAfterTp1: true,
  // Binance USDT-M VIP0 standard schedule (taker 0.05%, maker 0.02%). The crypto
  // backtests assumed taker 0.04%; the stock track takes the conservative rate
  // until the account's own rate for TradFi contracts is confirmed.
  takerFee: 0.0005,
  makerFee: 0.0002,
});

const EPS = 1e-9;
/** Decimals a step is written with: 0.01 → 2, 0.25 → 2, 1e-7 → 7. Not log10(step), which gives 0.25 only one. */
const decimalsOf = (step) => {
  const [digits, exp = 0] = String(step).split('e');
  return Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(exp));
};
/** The nearest multiple of an exchange step or tick, without float residue. */
export const roundTo = (v, step) => Number((Math.round(v / step) * step).toFixed(decimalsOf(step)));

/**
 * planSize({ price, stepSize, minNotional, account }) →
 *   { steps, qty, notional, margin, tp1Qty, tp2Qty, splitExact, feasible, reasons[] }
 */
export function planSize({ price, stepSize = 0.01, minNotional = 5, account = ACCOUNT }) {
  const reasons = [];
  if (!(price > 0)) return { steps: 0, qty: 0, notional: 0, margin: 0, tp1Qty: 0, tp2Qty: 0, splitExact: false, feasible: false, reasons: ['no price'] };
  const target = account.marginPerPositionUsd * account.leverage;
  const steps = Math.floor(target / price / stepSize + EPS);
  const qty = roundTo(steps * stepSize, stepSize);
  const notional = qty * price;
  const tp1Steps = Math.ceil(steps * account.tp1Fraction - EPS);
  const tp1Qty = roundTo(tp1Steps * stepSize, stepSize);
  const tp2Qty = roundTo((steps - tp1Steps) * stepSize, stepSize);
  if (steps < 1) reasons.push(`one step (${stepSize}) costs $${(price * stepSize).toFixed(2)} — above the $${target} budget`);
  else if (steps < 2) reasons.push('only one step: TP1/TP2 cannot be split');
  if (steps >= 1 && notional + EPS < minNotional) reasons.push(`notional $${notional.toFixed(2)} below the $${minNotional} minimum`);
  return {
    steps, qty, notional, margin: notional / account.leverage,
    tp1Qty, tp2Qty, splitExact: steps >= 2 && steps % 2 === 0,
    feasible: reasons.length === 0, reasons,
  };
}

/** Approximate isolated-margin liquidation price (ignores fees and funding). */
export function liquidationPrice({ side, entry, leverage = ACCOUNT.leverage, maintPct = 0.025 }) {
  return side === 'LONG' ? entry * (1 - 1 / leverage) / (1 - maintPct)
                         : entry * (1 + 1 / leverage) / (1 + maintPct);
}

/**
 * ticket({ side, entry, sl, tp1, tp2, size, account, maintPct }) → the order ticket
 * Dollar outcomes per path, fees included (entry taker, TP legs maker as
 * resting limits, stop taker):
 *   stop       — the whole position at SL
 *   tp1ThenBE  — TP1 leg at TP1, the rest stopped at entry
 *   tp1ThenTp2 — both targets
 */
export function ticket({ side, entry, sl, tp1, tp2, size, account = ACCOUNT, maintPct = 0.025 }) {
  const errors = [];
  const isLong = side === 'LONG';
  if (!['LONG', 'SHORT'].includes(side)) errors.push('side must be LONG or SHORT');
  const priced = [entry, sl, tp1, tp2].every(v => Number.isFinite(v) && v > 0);
  const ordered = isLong ? sl < entry && entry < tp1 && tp1 <= tp2 : sl > entry && entry > tp1 && tp1 >= tp2;
  if (!priced) errors.push('entry, SL, TP1 and TP2 must all be prices above zero');
  else if (!ordered) errors.push(isLong ? 'LONG needs SL < entry < TP1 ≤ TP2' : 'SHORT needs SL > entry > TP1 ≥ TP2');
  if (!size?.feasible) errors.push(...(size?.reasons ?? ['no size']));
  if (errors.length) return { ok: false, errors };

  const dir = isLong ? 1 : -1;
  const { qty, tp1Qty, tp2Qty } = size;
  const fee = (px, q, rate) => px * q * rate;
  const entryFee = fee(entry, qty, account.takerFee);
  const leg = (exit, q, rate) => dir * (exit - entry) * q - fee(exit, q, rate);

  const stop = leg(sl, qty, account.takerFee) - entryFee;
  const tp1Leg = leg(tp1, tp1Qty, account.makerFee);
  const tp1ThenBE = tp1Leg + leg(entry, tp2Qty, account.takerFee) - entryFee;
  const tp1ThenTp2 = tp1Leg + leg(tp2, tp2Qty, account.makerFee) - entryFee;
  const risk = -stop;
  const liq = liquidationPrice({ side, entry, leverage: account.leverage, maintPct });

  return {
    ok: true, errors: [],
    side, entry, sl, tp1, tp2, qty, tp1Qty, tp2Qty,
    notional: qty * entry, margin: (qty * entry) / account.leverage,
    stopDistPct: Math.abs(entry - sl) / entry * 100,
    usd: { stop, tp1ThenBE, tp1ThenTp2, fees: entryFee },
    r: { tp1ThenBE: tp1ThenBE / risk, tp1ThenTp2: tp1ThenTp2 / risk },
    riskPctOfAccount: risk / account.equityUsd * 100,
    liquidation: liq,
    stopInsideLiquidation: isLong ? sl > liq : sl < liq,
    breakEvenAfterTp1: account.breakEvenAfterTp1,
  };
}

/** Slots: how many of the account's positions are free, and the margin they leave. */
export function slots(openCount, account = ACCOUNT) {
  const used = Math.min(openCount, account.maxPositions);
  return { used, free: account.maxPositions - used, marginFreeUsd: (account.maxPositions - used) * account.marginPerPositionUsd };
}
