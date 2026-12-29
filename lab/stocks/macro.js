// ══════════════════════════════════════════════════════════════════
// STOCKS 2 and 3 · MACRO NEWS AND THE INDEX
//
// T2  After a Fed decision, inflation or jobs release, the first reaction goes on
//     until the close. Reason: slow investors adjust later.
//     Reaction = the last price before the release (08:30 or 14:00) → 10:00 or 14:30.
//     Enter five minutes later, leave at 15:45. SPY and QQQ, each its own reaction, 12 bp.
//
// T3  A fall in the 2-year yield over the past 21 trading days is good for the index
//     next week, a rise is bad. Reason: borrowing costs work through slowly.
//     Decide after the last session of each week, enter at the next close, hold five
//     sessions. Nasdaq Composite, 10 bp. The bet must make money as it stands, and also
//     beat the index's own average week up to that day, so being long isn't enough.
//     A week-long hold breaks the "no overnight" rule: a pass would need the user.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { World } from '../core/clock.js';
import { SEALED } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { macroRows, releases } from '../macro/data.js';
import { usCalendar } from '../macro/sessions.js';

const BAR = 300_000, MIN = 60_000, TICKERS = ['SPY', 'QQQ'];

/** Extended-hours 5-minute bars: price(t) = the last close of a bar that ended by t, at most an hour old; openAt(t) = that bar's open. */
function extended(ticker) {
  const b = fs.readFileSync(`data/equity/ext/${ticker}.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), bars = new Map();
  for (let i = 0; i < a.length; i += 6) if (a[i] + BAR <= SEALED.stocks) bars.set(a[i], [a[i + 1], a[i + 4]]);
  return {
    price: (t) => { for (let k = 1; k <= 12; k++) { const x = bars.get(t - k * BAR); if (x) return x[1]; } return NaN; },
    openAt: (t) => bars.get(t)?.[0] ?? NaN,
  };
}

export function loadReleases() {
  const world = new World({ sealedFrom: SEALED.stocks }), times = new Set(), result = new Map(), day = new Map(usCalendar().map(d => [d.date, d]));
  const events = releases().filter(e => day.has(e.date) && !day.get(e.date).early);
  for (const k of TICKERS) {
    const p = extended(k), rows = [];
    for (const e of events) {
      const d = day.get(e.date), t = e.kind === 'fomc' ? e.at + 30 * MIN : d.open + 30 * MIN, exit = d.open + 375 * MIN;
      rows.push({ known: e.at, what: 'before', v: p.price(e.at) }, { known: t, what: 'after', v: p.price(t) });
      const into = p.openAt(t + BAR), out = [exit, exit - BAR, exit - 2 * BAR].map(p.openAt).find(x => x > 0) ?? p.price(exit);
      times.add(t);
      if (into > 0) result.set(`${k} ${t}`, { ret: out / into - 1, cost: 0.0012, end: d.close });
    }
    world.add(k, rows);
  }
  const make = () => (view) => TICKERS.map(key => {
    const [before, after] = view.tail(key, 2);
    return { key, side: after.known === view.now && before.what === 'before' ? Math.sign(after.v / before.v - 1) || 0 : 0 };
  });
  return { world, times: [...times].sort((a, b) => a - b), make, outcome: (t, { key }) => result.get(`${key} ${t}`) ?? null };
}

export function loadYield() {
  const world = new World({ sealedFrom: SEALED.stocks }).add('IXIC', macroRows('NASDAQCOM')).add('DGS2', macroRows('DGS2'));
  const index = macroRows('NASDAQCOM').filter(r => r.known < SEALED.stocks), week = (d) => Math.floor((Date.parse(d) / 864e5 + 3) / 7);
  const times = [], result = new Map();
  let sum = 0, n = 0;
  for (let i = 0; i + 6 < index.length; i++) {
    if (i >= 5) { sum += index[i].v / index[i - 5].v - 1; n++; }      // the average week known on day i
    if (week(index[i].date) === week(index[i + 1].date) || n < 52 || index[i].date < '1976-07-15') continue;
    times.push(index[i].known);
    result.set(index[i].known, { ret: index[i + 6].v / index[i + 1].v - 1, base: sum / n, cost: 0.001, start: index[i + 1].known, end: index[i + 6].known });
  }
  const make = () => (view) => {
    const y = view.tail('DGS2', 22);
    return y.length < 22 ? [] : [{ key: 'IXIC', side: -Math.sign(y[21].v - y[0].v) || 0 }];
  };
  return { world, times, make, outcome: (t) => result.get(t) ?? null };
}

const files = rulesOf(['lab/stocks/macro.js']);
export const theories = [
  { id: 'T2', round: 1, market: 'stocks', title: 'First reaction to Fed, inflation and jobs releases lasts until the close', files, block: 3, load: loadReleases },
  { id: 'T3', round: 1, market: 'stocksLong', title: '2-year yield change over a month predicts next week\'s Nasdaq', files, block: 8, load: loadYield },
];
