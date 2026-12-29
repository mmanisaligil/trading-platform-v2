// ══════════════════════════════════════════════════════════════════
// HARNESS · INTRADAY EQUITY BACKTEST   (docs/STOCKS-P2-SPEC.md)
//
// Resolves one trade at a time inside its own session (src/stocks/days.js) and
// draws the matched random entries. The
// crypto simulator is not reused: it knows no session, and the running paper
// book freezes it. The conventions are the same — next-bar entry, stop first
// when a bar touches both, maker targets, taker stops, break-even after TP1.
// ══════════════════════════════════════════════════════════════════

import { SLOT_MS, FEES, minStopPct, levelsOf } from '../../src/stocks/strategies.js';

const FUNDING_UTC_HOUR = 16;

/**
 * resolve(day, sig, cost) → { R, ret, reason, entrySlot, exitSlot, … } | null
 * ret is the net return on the position's notional; R is that over the planned risk.
 * cost: { slippage, mult } — mult scales every cost (the 1.5× test).
 */
export function resolve(day, sig, { slippage, mult = 1 }) {
  const e = sig.slot + 1, lastSlot = day.n - 1;
  if (e >= lastSlot || !Number.isFinite(day.o[e])) return null;
  const long = sig.dir === 'LONG', s = long ? 1 : -1;
  const { risk, tp1, tp2 } = levelsOf(sig);
  const taker = (FEES.taker + slippage) * mult, maker = FEES.maker * mult;
  const entry = day.o[e];
  let stop = sig.stop, left = 1, ret = -taker, reason = null, i = e;
  const close = (price, part, fee) => { ret += part * (s * (price / entry - 1) - fee * price / entry); left -= part; };

  for (; i < lastSlot; i++) {
    if (!Number.isFinite(day.c[i])) continue;
    const worst = long ? day.l[i] : day.h[i], best = long ? day.h[i] : day.l[i];
    if (s * (worst - stop) <= 0) {
      close(s * (day.o[i] - stop) < 0 ? day.o[i] : stop, left, taker);
      reason = stop === entry ? 'BE' : 'SL'; break;
    }
    if (left === 1 && s * (best - tp1) >= 0) { close(tp1, 0.5, maker); stop = entry; }
    if (left < 1 && s * (best - tp2) >= 0) { close(tp2, left, maker); reason = 'TP2'; break; }
  }
  if (!reason) {                                          // the forced exit, at the open of the last bar
    let px = day.o[lastSlot];
    for (let j = lastSlot - 1; !Number.isFinite(px); j--) px = day.c[j];
    close(px, left, taker);
    reason = stop === entry ? 'TP1+CLOSE' : 'CLOSE';
    i = lastSlot;
  }
  const entryTime = day.open + e * SLOT_MS, exitTime = day.open + i * SLOT_MS;
  const settle = Date.parse(`${day.date}T${FUNDING_UTC_HOUR}:00:00Z`);
  if (entryTime < settle && exitTime >= settle) ret -= FEES.funding * mult;
  const riskPct = risk / sig.close;
  return { R: ret / riskPct, ret, riskPct, reason, entrySlot: e, exitSlot: i, entryTime, exitTime };
}
/** Every session in range where a trade like `t` could have been placed at random: Map(day index → R). */
export function matchedEntries(days, t, cost, [from, to], span = 60) {
  const out = new Map();
  for (let i = Math.max(from, t.dayIndex - span); i <= Math.min(to, t.dayIndex + span); i++) {
    const day = days[i];
    if (i === t.dayIndex || !day || !(day.c[t.slot] > 0)) continue;
    const risk = t.riskAtr * day.atr, close = day.c[t.slot];
    if (risk / close < minStopPct(cost.slippage)) continue;   // "too wide" is in ATR, so it already holds
    const x = resolve(day, { slot: t.slot, dir: t.dir, close, stop: t.dir === 'LONG' ? close - risk : close + risk }, cost);
    if (x) out.set(i, x.R);
  }
  return out;
}

/** findTrades(ticker, days, market, trial, cost, range) → { trades, signals, vetoes } for calendar indexes in range. */
export function findTrades(ticker, days, market, trial, cost, [from, to]) {
  const trades = [], vetoes = {};
  let signals = 0;
  if (trial.code === 'E2' && ticker === 'SPY') return { trades, signals, vetoes };
  for (let i = from; i <= to; i++) {
    const day = days[i];
    if (!day) continue;
    const sig = trial.find(day, day.stats, trial.p, cost.slippage, market[i]);
    if (!sig) continue;
    signals++;
    for (const v of sig.vetoes) vetoes[v] = (vetoes[v] ?? 0) + 1;
    if (sig.vetoes.length) continue;
    const x = resolve(day, sig, cost);
    if (x) trades.push({ ticker, date: day.date, dayIndex: i, slot: sig.slot, dir: sig.dir, relVol: sig.relVol, riskAtr: Math.abs(sig.close - sig.stop) / day.atr, ...x });
  }
  return { trades, signals, vetoes };
}

/** replayAccount(trades) — five slots, $30 a position, first come first served, higher relative volume wins a tie. */
export function replayAccount(trades, { start = 50, notional = 30, slots = 5 } = {}) {
  const queue = [...trades].sort((a, b) => a.entryTime - b.entryTime || b.relVol - a.relVol);
  let open = [], equity = start, peak = start, maxDrawdown = 0, taken = 0;
  const settle = (until) => {
    for (const t of open.filter(t => t.exitTime <= until).sort((a, b) => a.exitTime - b.exitTime)) {
      equity += notional * t.ret; peak = Math.max(peak, equity); maxDrawdown = Math.max(maxDrawdown, peak - equity);
    }
    open = open.filter(t => t.exitTime > until);
  };
  for (const t of queue) { settle(t.entryTime); if (open.length < slots) { open.push(t); taken++; } }
  settle(Infinity);
  return { taken, skipped: trades.length - taken, end: +equity.toFixed(2), maxDrawdown: +maxDrawdown.toFixed(2) };
}
