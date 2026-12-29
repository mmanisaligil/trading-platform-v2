// ══════════════════════════════════════════════════════════════════
// STOCKS 4 · DRIFT AFTER A JUMP ON HEAVY VOLUME
//
// T16  Reason: investors read company news quickly but change their minds slowly, and holders
//      sell into good news. The published drift after earnings reports is measured from the
//      report; free filing times were not available, so the news is recognised by what it
//      does: a large own move on several times the usual volume. T1 took every large move,
//      with news or without, for one day; this takes only the heavy ones, for a month.
//
// Universe   the 2,000 stocks with the most dollar volume over 60 sessions, dead ones included,
//            with 82 full sessions
// Signal     yesterday's own movement (return minus sensitivity × the average stock) of at
//            least 3 of its standard deviations over the 60 sessions before, on at least 3
//            times the average volume of the 20 sessions before
// Position   with the move: long after a rise, short after a fall
// Clock      known at yesterday's close; trade at the opening; hold for 20 sessions, to the
//            opening. Halts, takeovers and bankruptcies as in weekly.js.
// Measure    return beyond SPY over the same days, so the market's direction is not counted
// Cost       10 bp for the 1,000 busiest and 20 for the rest, 2 for SPY, and 1% a year for
//            borrowing a stock that is sold short
// Book       each session's jumps get a twentieth of the money, split equally among them; a
//            session without jumps leaves its part idle, and so does a stock that never opens. The judge sees one return a session and
//            resamples 63 sessions at a time, three times the holding period.
//
// It holds overnight, against the user's present rule for real stock trades.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { rulesOf } from '../core/run.js';
import { StockPanel } from './panel.js';
import { held } from './weekly.js';
import { describe, memo, spread, sum } from './model.js';

const TOP = 2000, BUSY = 1000, NEED = 82, HOLD = 20, JUMP = 3, HEAVY = 3, BEFORE = 600_000;

/** The jumps known before the opening of a session: [{ sym, side, busy }]. */
export function jumps(view) {
  const liquid = view.liquid(TOP), rank = new Map(liquid.map((n, i) => [n.sym, i])), out = [];
  for (const x of describe(view, liquid, NEED)) {
    const z = x.own.at(-1) / spread(x.own.slice(-61, -1)), v = view.tail(x.name, 'v', 21);
    if (v && Math.abs(z) >= JUMP && v[20] >= HEAVY * sum(v.subarray(0, 20)) / 20) out.push({ sym: x.name.sym, side: Math.sign(z), busy: rank.get(x.name.sym) < BUSY });
  }
  return out;
}

const make = (panel) => {
  const { days } = panel, at = new Map(days.map((d, i) => [d.open - BEFORE, i])), of = memo(i => (i < NEED ? [] : jumps(panel.at(days[i].open - BEFORE))));
  return (view) => {                                       // the twenty parts, oldest first, each with the session it was bought
    const i = at.get(view.now), parts = [];
    for (let j = Math.max(NEED, i - HOLD + 1); j <= i; j++) if (of(j).length) parts.push({ from: j, bets: of(j) });
    return i >= NEED ? [{ key: 'BOOK', side: 1, parts }] : [];
  };
};

/** Worth at the opening of session k of a dollar put in at the opening of session j; a missing opening keeps the last worth. */
export function worth(panel, sym, j, k, long) {
  if (k === j) return 1;
  if (k === j + HOLD) return 1 + held(panel, j, sym, long, HOLD);
  const { o } = panel.byName.get(sym);
  while (k > j && !(o[k] > 0)) k--;
  return o[k] / o[j];
}

/** One session of the book, opening to opening, on all the money: each part is a twentieth, split equally among its stocks. */
export function sessionOf(panel, spy, i, parts) {
  let ret = 0, cost = 0;
  for (const { from, bets } of parts) {
    const real = bets.filter(b => panel.byName.get(b.sym).o[from] > 0), w = 1 / HOLD / bets.length;
    for (const { sym, side, busy } of real) {
      ret += w * side * (worth(panel, sym, from, i + 1, side > 0) - worth(panel, sym, from, i, side > 0) - (spy[i + 1] - spy[i]) / spy[from]);
      if (from === i) cost += w * ((busy ? 0.0010 : 0.0020) + 0.0002 + (side < 0 ? (0.01 * HOLD) / 252 : 0));
    }
  }
  return { ret, cost };
}

let panel = null;
export function load() {
  const p = (panel ??= StockPanel.load({ top: TOP })), index = new Map(p.days.map((d, i) => [d.open - BEFORE, i]));
  const b = fs.readFileSync('data/equity/daily/SPY.bin'), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), opens = new Map();
  for (let r = 0; r < a.length; r += 6) opens.set(new Date(a[r] + 12 * 36e5).toISOString().slice(0, 10), a[r + 1]);      // with dividends, like the stocks
  const spy = p.days.map(d => opens.get(d.date));
  const outcome = (t, bet) => { const i = index.get(t); return { ...sessionOf(p, spy, i, bet.parts), start: p.days[i].open, end: p.days[i + 1].open }; };
  return { world: p, times: p.days.slice(0, -1).map(d => d.open - BEFORE), make, outcome };
}

export const theories = [
  { id: 'T16', round: 4, title: 'Drift for 20 sessions after a jump of 3 deviations on 3 times the usual volume', market: 'stocks', block: 63,
    files: rulesOf(['lab/stocks/drift.js', 'lab/stocks/weekly.js', 'lab/stocks/model.js', 'lab/stocks/panel.js', 'lab/stocks/not-stocks.js']), load },
];
