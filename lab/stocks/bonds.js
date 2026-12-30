// ══════════════════════════════════════════════════════════════════
// STOCKS 9 · TREASURY BONDS AT THE END OF THE MONTH
//
// T27  Reason: bond indexes take in the month's new long bonds and drop the ones that have become
//      short at the close of the last trading day. Index funds, insurers and pension funds follow
//      and must buy length then, whatever the price. Published for 1990 to 2018 (Hartley and
//      Schwarz): ten-year bonds earned 25 bp more than cash in the last three days of a month.
//      2019 to 2024 lies after the paper's data.
//
// Position   10-year Treasury from the close three trading days before the last one of the month to
//            the close of the last: three days
// Clock      the calendar is public; decided at eleven that morning
// Return     worked out from the daily 10-year yield (FRED, taken at about 15:30 New York time): a bond that
//            trades at 100 at the first yield, priced again at the second, with the interest of the days
//            between; less the 3-month bill rate, because the money would otherwise lie in bills
// Cost       2 bp a round trip, what a 7-to-10-year fund (IEF) costs
// Must beat  three average days of the five years before
//
// First period 1976 to 2015, second 2016 to 2024. The judge resamples 12 months at a time.
// It holds overnight, against the user's present rule for real trades.
// ══════════════════════════════════════════════════════════════════

import { World } from '../core/clock.js';
import { PERIODS, SEALED } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { macroRows } from '../macro/data.js';
import { nyToUtcMs } from '../../src/markets/us-session.js';

const HOLD = 3, YEARS = 5 * 250, COST = 0.0002, HALVES = 20, DAY = 864e5;

/** Return of a bond bought at par at yield y0 (percent) with ten years to run, sold `days` later at yield y1, interest included. */
export function bondReturn(y0, y1, days) {
  const c = y0 / 200, q = y1 / 200, passed = days / (365.25 / 2);
  let price = 0;
  for (let k = 1; k <= HALVES; k++) price += (c + (k === HALVES ? 1 : 0)) * (1 + q) ** -(k - passed);
  return price - 1;
}

/** rows [{ date, y, bill }] ascending → return beyond bills from each row to the next. */
export const excess = (a, b) => { const days = (Date.parse(b.date) - Date.parse(a.date)) / DAY; return bondReturn(a.y, b.y, days) - (a.bill / 100) * (days / 360); };

function load() {
  const bills = new Map(macroRows('DTB3').map(r => [r.date, r.v])), rows = [];
  let bill = NaN;
  for (const r of macroRows('DGS10')) { bill = bills.get(r.date) ?? bill; if (r.v > 0 && Number.isFinite(bill)) rows.push({ known: r.known, date: r.date, y: r.v, bill }); }
  const entry = new Map();
  for (let i = HOLD; i + 1 < rows.length; i++) if (rows[i].date.slice(0, 7) !== rows[i + 1].date.slice(0, 7)) entry.set(nyToUtcMs(rows[i - HOLD].date, '11:00'), i - HOLD);   // i is the last trading day of its month
  const world = new World({ sealedFrom: SEALED.stocks }).add('day', rows), times = [...entry.keys()].filter(t => t < SEALED.stocks);
  const make = () => (view) => {
    const d = view.tail('day', YEARS + 1);
    return entry.has(view.now) && d.length > YEARS ? [{ key: 'BOND', side: 1, usual: d.slice(1).reduce((s, r, k) => s + excess(d[k], r), 0) / YEARS }] : [];
  };
  const at = (i) => nyToUtcMs(rows[i].date, '15:30');
  const outcome = (t, bet) => {
    const i = entry.get(t);
    let ret = 0;
    for (let k = i; k < i + HOLD; k++) ret += excess(rows[k], rows[k + 1]);
    return { ret, cost: COST, start: at(i), end: at(i + HOLD), base: HOLD * bet.usual + COST };                 // the cost lowers what is left over
  };
  return { world, times, make, outcome };
}

export const theories = [
  { id: 'T27', round: 9, title: 'Ten-year Treasuries over the last three trading days of the month, must beat average days', market: 'stocksLong', periods: PERIODS.stocksLong, block: 12,
    files: rulesOf(['lab/stocks/bonds.js']), load },
];
