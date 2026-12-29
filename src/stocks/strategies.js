// ══════════════════════════════════════════════════════════════════
// STOCKS · INTRADAY CANDIDATES E1, E2, E3   (pure — browser and node)
//
// The rules of docs/STOCKS-P2-SPEC.md, in one place: the backtest and any
// live view read a day through the same functions. Nothing here is a
// confirmed edge; the verdicts are in docs/STOCKS-P2-FINDINGS.md.
//
// A day is slots of 5 minutes from the open:
//   { n, o[], h[], l[], c[], v[], prevClose, atr, volMean[] }
// n is the whole session's slot count; the arrays may be shorter (the day so
// far) or hold NaN (no trades in that bar). volMean[i] is the mean cumulative
// volume from the open to the end of slot i over the 14 previous sessions.
//
// A signal: { slot, dir, close, stop, relVol, vetoes[] }, read at the close of
// `slot`. Every function looks only at slots up to the one it answers for.
// ══════════════════════════════════════════════════════════════════

export const SLOT_MS = 300_000;
export const ATR_DAYS = 14;
export const MIN_COVERAGE = 0.9;                          // share of a day's bars that must exist up to the signal
export const FEES = Object.freeze({ taker: 0.0005, maker: 0.0002, funding: 0.0001 });
export const COST_ROOM = 4;                               // the stop must be this many losing round trips away
export const MAX_STOP_ATR = 1.0;

/** Minimum stop distance (share of price) for a slippage per market fill. */
export const minStopPct = (slippage) => COST_ROOM * 2 * (FEES.taker + slippage);

/** Running values of the day: VWAP and cumulative volume at the end of each slot, and the bars missing so far. */
export function sessionStats(day) {
  const len = day.c.length, vwap = new Float64Array(len), vol = new Float64Array(len), missing = new Int32Array(len);
  let pv = 0, v = 0, m = 0;
  for (let i = 0; i < len; i++) {
    if (Number.isFinite(day.c[i])) { pv += (day.h[i] + day.l[i] + day.c[i]) / 3 * day.v[i]; v += day.v[i]; } else m++;
    vwap[i] = v > 0 ? pv / v : NaN; vol[i] = v; missing[i] = m;
  }
  return { vwap, vol, missing };
}

const extreme = (a, from, to, pick) => { let x = NaN; for (let i = Math.max(0, from); i <= to; i++) if (Number.isFinite(a[i])) x = Number.isFinite(x) ? pick(x, a[i]) : a[i]; return x; };
const lowest = (a, from, to) => extreme(a, from, to, Math.min);
const highest = (a, from, to) => extreme(a, from, to, Math.max);

/** Fewer than MIN_COVERAGE of the bars up to `slot` exist. The margin keeps exactly 90% on the right side of 0.1 × 10 = 0.99…. */
export const tooThin = (missing, bars) => missing > (1 - MIN_COVERAGE) * bars + 1e-9;

/** Attach the relative volume and every veto that applies. Null when the day's data can't support a signal. */
function finish(day, st, { slot, dir, stop, minRelVol, volSlot = slot, extra = [] }, slippage) {
  if (tooThin(st.missing[slot], slot + 1)) return null;
  const close = day.c[slot], relVol = st.vol[volSlot] / day.volMean[volSlot];
  const risk = dir === 'LONG' ? close - stop : stop - close;
  if (!(risk > 0) || !Number.isFinite(relVol)) return null;
  const vetoes = [...extra];
  if (relVol < minRelVol) vetoes.push('volume');
  if (risk / close < minStopPct(slippage)) vetoes.push('too-tight');
  if (risk > MAX_STOP_ATR * day.atr) vetoes.push('too-wide');
  return { slot, dir, close, stop, relVol, vetoes };
}

/** E1 · opening-range breakout. p: { rangeSlots, minRelVol, lastSlot } */
export function openingRange(day, st, p, slippage) {
  const k = p.rangeSlots;
  if (day.c.length <= k) return null;
  const hi = highest(day.h, 0, k - 1), lo = lowest(day.l, 0, k - 1);
  if (!(hi > lo)) return null;
  for (let i = k; i <= p.lastSlot && i < day.c.length; i++) {
    const dir = day.c[i] > hi ? 'LONG' : day.c[i] < lo ? 'SHORT' : null;
    if (dir) return finish(day, st, { slot: i, dir, stop: dir === 'LONG' ? lo : hi, minRelVol: p.minRelVol, volSlot: k - 1 }, slippage);
  }
  return null;
}

/** E2 · relative-strength pullback to VWAP. p: { leadAtr, minRelVol, firstSlot, endGapSlots, stopSlots, stopPadAtr }; `market` is SPY's day. */
export function strengthPullback(day, st, p, slippage, market) {
  if (!market || !Number.isFinite(day.o[0]) || !Number.isFinite(market.o[0])) return null;
  const need = p.leadAtr * day.atr / day.prevClose;
  for (let i = p.firstSlot; i <= day.n - 1 - p.endGapSlots && i < day.c.length; i++) {
    const c = day.c[i], m = market.c[i];
    if (!Number.isFinite(c) || !Number.isFinite(m)) continue;
    const lead = c / day.o[0] - m / market.o[0], w = st.vwap[i];
    const long = lead >= need && day.l[i] <= w && c > w && c > day.o[i];
    const short = lead <= -need && day.h[i] >= w && c < w && c < day.o[i];
    if (!long && !short) continue;
    const from = i - p.stopSlots + 1, pad = p.stopPadAtr * day.atr;
    return finish(day, st, { slot: i, dir: long ? 'LONG' : 'SHORT', stop: long ? lowest(day.l, from, i) - pad : highest(day.h, from, i) + pad, minRelVol: p.minRelVol }, slippage);
  }
  return null;
}

/** E3 · gap continuation. p: { gapAtr, minRelVol, slot } */
export function gapContinuation(day, st, p, slippage) {
  const i = p.slot, open = day.o[0], gap = open - day.prevClose;
  if (day.c.length <= i || !Number.isFinite(open) || !Number.isFinite(day.c[i]) || !(Math.abs(gap) >= p.gapAtr * day.atr)) return null;
  const long = gap > 0;
  if (long ? day.c[i] <= open : day.c[i] >= open) return null;
  const lo = lowest(day.l, 0, i), hi = highest(day.h, 0, i), half = day.prevClose + gap / 2;
  return finish(day, st, { slot: i, dir: long ? 'LONG' : 'SHORT', stop: long ? lo : hi, minRelVol: p.minRelVol, extra: (long ? lo < half : hi > half) ? ['gap-given-back'] : [] }, slippage);
}

const E1 = { rangeSlots: 3, minRelVol: 1.5, lastSlot: 23 };
const E2 = { leadAtr: 0.5, minRelVol: 1.0, firstSlot: 11, endGapSlots: 24, stopSlots: 6, stopPadAtr: 0.05 };
const E3 = { gapAtr: 0.5, minRelVol: 1.5, slot: 5 };

/** The nine registered trials. Only `main` versions can pass. */
export const TRIALS = Object.freeze([
  { id: 'E1',  code: 'E1', label: 'Opening-range breakout',      main: true,  find: openingRange,     p: E1 },
  { id: 'E1a', code: 'E1', label: '5-minute range',              main: false, find: openingRange,     p: { ...E1, rangeSlots: 1 } },
  { id: 'E1b', code: 'E1', label: '30-minute range',             main: false, find: openingRange,     p: { ...E1, rangeSlots: 6 } },
  { id: 'E2',  code: 'E2', label: 'Relative-strength pullback',  main: true,  find: strengthPullback, p: E2 },
  { id: 'E2a', code: 'E2', label: 'leader at 0.25 ATR',          main: false, find: strengthPullback, p: { ...E2, leadAtr: 0.25 } },
  { id: 'E2b', code: 'E2', label: 'leader at 1.0 ATR',           main: false, find: strengthPullback, p: { ...E2, leadAtr: 1.0 } },
  { id: 'E3',  code: 'E3', label: 'Gap continuation',            main: true,  find: gapContinuation,  p: E3 },
  { id: 'E3a', code: 'E3', label: 'gap of 0.25 ATR',             main: false, find: gapContinuation,  p: { ...E3, gapAtr: 0.25 } },
  { id: 'E3b', code: 'E3', label: 'gap of 1.0 ATR',              main: false, find: gapContinuation,  p: { ...E3, gapAtr: 1.0 } },
]);

/** Entry-side plan of a signal: TP1 at 1R, TP2 at 2R, measured from the signal bar's close. */
export function levelsOf({ dir, close, stop }) {
  const s = dir === 'LONG' ? 1 : -1, risk = Math.abs(close - stop);
  return { risk, tp1: close + s * risk, tp2: close + 2 * s * risk };
}
