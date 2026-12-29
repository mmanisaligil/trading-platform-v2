// ══════════════════════════════════════════════════════════════════
// STOCKS ROUND 7 · OUT OF THE USUAL RANGE
//
// T22  Reason: dealers who sold options, and leveraged funds, must trade in the direction of a
//      large move before the close. So a move that is large for its time of day goes on.
//      The rule is published (Zarattini, Aziz, Barbon 2024, S&P 500 fund, 2007 to April 2024)
//      and is copied here without tuning.
//
// Range      for each time of day: the average distance from the opening price over the last 14
//            full sessions. Upper edge = the higher of today's opening and yesterday's close,
//            plus that distance; lower edge = the lower of the two, minus it.
// Decisions  every half hour from 10:00 to 15:30, on the last finished minute. Long when the price is
//            above the upper edge and above the day's average price (by volume); short when it is
//            below the lower edge and below that average; otherwise flat. That also covers the
//            published stop, which is the same line.
// Trade      one full minute after the decision (10:01, 10:31 …); out at the closing price. Never overnight.
// Size       2% ÷ the spread of the last 14 daily returns, at most 4 times the money.
// Cost       0.5 bp of the traded amount each way. The spread is one cent on 200 to 590 dollars (0.2 to 0.5 bp,
//            half of it each way) and commissions are zero to 0.15 bp; the paper charged about 0.11 bp.
//            A minimum fee per order would ruin an account of a few hundred dollars.
// Left out   shortened sessions; dividends in yesterday's close (four small gaps a year).
//
// Warning    both of our periods lie inside the years the authors used. A pass shows that their
//            result can be repeated, no more. Two later papers report that 2025 and 2026 were bad.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { CLOSE, Funds, HIGH, LOW, MINUTE, MINUTES, OPEN, VOLUME, minutesOf } from './funds.js';

const BACK = 14, STEP = 30, LAST_MARK = MINUTES - STEP, TARGET = 0.02, MOST = 4, FEE = 0.00005, WAIT = 1;
const full = (day) => minutesOf(day) === MINUTES;

/** Sessions before i that ran the whole day, newest first. */
function fullBefore(view, i, n) {
  const out = [];
  for (let j = i - 1; j >= 0 && out.length < n; j--) if (full(view.days[j])) out.push(j);
  return out.length === n ? out : null;
}

/** The last price known when `m` minutes of session i have ended. */
function priceAt(view, sym, i, m) {
  for (let k = m - 1; k >= 0; k--) { const p = view.bar(sym, i, k, CLOSE); if (p > 0) return p; }
  return NaN;
}

/** Today's average price by volume, after m minutes. */
function averagePrice(view, sym, i, m) {
  let money = 0, shares = 0;
  for (let k = 0; k < m; k++) {
    const v = view.bar(sym, i, k, VOLUME);
    if (v > 0) { money += v * (view.bar(sym, i, k, HIGH) + view.bar(sym, i, k, LOW) + view.bar(sym, i, k, CLOSE)) / 3; shares += v; }
  }
  return money / shares;
}

/** +1 above the range, −1 below it, 0 inside, when m minutes of today have ended. */
export function direction(view, sym, m) {
  const i = view.today, past = fullBefore(view, i, BACK);
  if (!past) return 0;
  const open = view.open(sym, i), last = view.close(sym, i - 1);
  const usual = past.reduce((s, j) => s + Math.abs(priceAt(view, sym, j, m) / view.open(sym, j) - 1), 0) / BACK;
  const p = priceAt(view, sym, i, m), average = averagePrice(view, sym, i, m);
  if (p > Math.max(Math.max(open, last) * (1 + usual), average)) return 1;
  if (p < Math.min(Math.min(open, last) * (1 - usual), average)) return -1;
  return 0;
}

/** How many times the money: calm markets get more. */
export function sizeOf(view, sym) {
  const i = view.today, r = [];
  if (i < BACK + 1) return 0;
  for (let j = i - BACK; j < i; j++) r.push(view.close(sym, j) / view.close(sym, j - 1) - 1);
  const m = r.reduce((a, b) => a + b, 0) / BACK, sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (BACK - 1));
  return sd > 0 ? Math.min(MOST, TARGET / sd) : 0;
}

export const breakout = (sym) => () => (view) => {
  const m = view.done, day = view.days[view.today];
  if (!full(day) || m < STEP || m > LAST_MARK || m % STEP) return [];
  const now = direction(view, sym, m), before = m > STEP ? direction(view, sym, m - STEP) : 0, size = sizeOf(view, sym);
  return size > 0 && (now || before) ? [{ key: sym, side: 1, now, before, size }] : [];
};

/** One half hour on the money of the account. The number of shares is fixed at the day's opening price. */
export function outcomeOf(world, sym, fee = () => FEE) {
  const at = new Map(world.days.map((d, i) => [d.date, i]));
  const fill = (i, m) => { for (let k = m; k < MINUTES; k++) { const p = world.value(sym, i, k, OPEN); if (p > 0) return p; } return NaN; };
  const closing = (i) => { for (let k = MINUTES - 1; k >= 0; k--) { const p = world.value(sym, i, k, CLOSE); if (p > 0) return p; } return NaN; };
  return (t, { now, before, size }) => {
    const i = at.get(new Date(t).toISOString().slice(0, 10)), d = world.days[i], m = (t - d.open) / MINUTE, open = fill(i, 0), last = m === LAST_MARK;
    const a = fill(i, m + WAIT), b = last ? closing(i) : fill(i, m + STEP + WAIT);
    return { ret: now * size * (b - a) / open, cost: fee(open) * size * (Math.abs(now - before) * a + (last ? Math.abs(now) * b : 0)) / open, start: t + WAIT * MINUTE, end: last ? d.close : t + (STEP + WAIT) * MINUTE };
  };
}

/** Every decision moment: 10:00, 10:30 … 15:30 of full sessions. */
export const marksOf = (world) => world.days.filter(full).flatMap(d => Array.from({ length: LAST_MARK / STEP }, (_, k) => d.open + (k + 1) * STEP * MINUTE));

const worlds = new Map();
const theFund = (sym) => { if (!worlds.has(sym)) worlds.set(sym, Funds.load([sym])); return worlds.get(sym); };
export const loadFor = (sym) => () => {
  const world = theFund(sym);
  return { world, times: marksOf(world), make: breakout(sym), outcome: outcomeOf(world, sym) };
};

export const theories = [
  { id: 'T22', round: 7, title: 'S&P 500 fund follows moves out of the usual range for the time of day, flat at the close', market: 'stocks', block: 120,
    files: rulesOf(['lab/stocks/noise.js', 'lab/stocks/funds.js']), load: loadFor('SPY') },
];
