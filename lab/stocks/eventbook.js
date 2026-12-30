// ══════════════════════════════════════════════════════════════════
// LAB · A BOOK OF EVENTS          (shared by earnings.js and insiders.js)
//
// Every event buys (or sells short) one stock at an opening and holds it for a fixed number of
// sessions, to the opening. Each position's share of the money is set when it is opened, from the
// number of events alone, so nothing is traded in between. Money without a position lies idle.
// Halts, takeovers and bankruptcies are treated as in weekly.js.
//
// Measure   return beyond SPY over the same days
// Cost      10 bp a round trip for the 1,000 busiest stocks and 20 for the rest, 2 for SPY, and
//           1% a year for borrowing a stock that is sold short; all of it paid on the first day
// Must beat the same book with every stock replaced by the average of the 2,000 busiest, so a
//           year that was good for ordinary stocks proves nothing
// The judge sees one return a session.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { loadCompanies } from './company.js';
import { held } from './weekly.js';
import { memo } from './model.js';

export const BEFORE = 600_000, TOP = 2000, SKIP = 200, BUSY = 1000, NEED = 62;

/** What is known before the opening of session i: { rank: Map(ticker → place by dollar volume), own(name) → last 61 moves beyond the average stock }. */
const recent = new WeakMap();                              // the last few sessions of each panel: rules ask for neighbours
export function knownBefore(view) {
  const seen = recent.get(view.panel) ?? new Map();
  recent.set(view.panel, seen);
  if (!seen.has(view.known)) { seen.set(view.known, work(view)); if (seen.size > 4) seen.delete(seen.keys().next().value); }
  return seen.get(view.known);
}

function work(view) {
  const liquid = view.liquid(TOP), n = 61, average = new Float64Array(n), count = new Float64Array(n), known = view.known;
  for (const { c } of liquid) for (let k = 0; k < n; k++) { const x = Math.log(c[known - n + k] / c[known - n + k - 1]); if (Number.isFinite(x)) { average[k] += x; count[k]++; } }
  const market = Array.from(average, (x, k) => x / count[k]);
  const own = (name) => { const c = view.tail(name, 'c', n + 1); return c && Array.from({ length: n }, (_, k) => Math.log(c[k + 1] / c[k]) - market[k]); };
  return { rank: new Map(liquid.map((x, r) => [x.sym, r])), own };
}

/** Worth at the opening of session k of a dollar put in at the opening of session j; a missing opening keeps the last worth. */
export function worth(panel, sym, j, k, long, hold) {
  if (k === j) return 1;
  if (k === j + hold) return 1 + held(panel, j, sym, long, hold);
  const { o } = panel.byName.get(sym);
  while (k > j && !(o[k] > 0)) k--;
  return o[k] / o[j];
}

/** Average open-to-open return of the 2,000 busiest stocks from session i to i + 1. */
const averageStock = (panel) => memo(i => {
  let s = 0, n = 0;
  for (const x of panel.at(panel.days[i].open - BEFORE).liquid(TOP)) if (x.o[i] > 0 && x.o[i + 1] > 0) { s += x.o[i + 1] / x.o[i] - 1; n++; }
  return n ? s / n : 0;
});

let link = null, spy = null;
export const companies = () => (link ??= loadCompanies());
function spyOpens(days) {
  if (spy) return spy;
  const b = fs.readFileSync('data/equity/daily/SPY.bin'), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), opens = new Map();
  for (let r = 0; r < a.length; r += 6) opens.set(new Date(a[r] + 12 * 36e5).toISOString().slice(0, 10), a[r + 1]);                // with dividends, like the stocks
  return (spy = days.map(d => opens.get(d.date)));
}

/**
 * eventBook({ hold, entries }) → load() for the runner.
 * entries(panel, i) → [{ sym, side, busy, share }], the positions opened at session i, from what `panel` knew before that opening
 */
export const eventBook = ({ hold, entries }) => () => {
  const { panel } = companies(), { days } = panel, index = new Map(days.map((d, i) => [d.open - BEFORE, i])), opens = spyOpens(days), average = averageStock(panel);
  const make = (p) => {
    const of = memo(i => (i < NEED ? [] : entries(p, i)));
    return (view) => {
      const i = index.get(view.now), parts = [];
      for (let j = Math.max(NEED, i - hold + 1); j <= i; j++) if (of(j).length) parts.push({ from: j, bets: of(j) });
      return parts.length ? [{ key: 'BOOK', side: 1, parts }] : [];
    };
  };
  const outcome = (t, bet) => {
    const i = index.get(t);
    let ret = 0, cost = 0, base = 0;
    for (const { from, bets } of bet.parts) for (const { sym, side, busy, share } of bets) {
      if (!(panel.byName.get(sym).o[from] > 0)) continue;  // never opened: not bought
      const market = (opens[i + 1] - opens[i]) / opens[from];
      ret += share * side * (worth(panel, sym, from, i + 1, side > 0, hold) - worth(panel, sym, from, i, side > 0, hold) - market);
      base += share * side * (average(i) - market);
      if (from === i) cost += share * ((busy ? 0.0010 : 0.0020) + 0.0002 + (side < 0 ? (0.01 * hold) / 252 : 0));
    }
    return { ret, cost, base, start: days[i].open, end: days[i + 1].open };
  };
  return { world: panel, times: days.slice(0, -1).map(d => d.open - BEFORE), make, outcome };
};
