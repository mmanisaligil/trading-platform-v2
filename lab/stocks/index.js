// ══════════════════════════════════════════════════════════════════
// STOCKS 5 · TWO INDEX EFFECTS WITH TWENTY AND FIFTY YEARS OF DATA
//
// T17  Selling crash insurance. Reason: investors pay for protection, so VIX futures usually
//      cost more than the index turns out to be, and lose value as they come due. Whoever
//      sells them earns that and carries the crash.
//      Signal    settlement prices of today: the nearest monthly future is cheaper than the
//                next one, so there is no panic now
//      Position  short the 30-day mix of these two futures (the one that VIX funds hold) with a
//                quarter of the money; otherwise nothing
//      Clock     decided after the settlement, entered at the next day's settlement, held a day
//      Cost      1.5 bp a day of the size held, for rolling and fund fees, and 20 bp of the size
//                whenever it is put on or taken off
//      Must beat holding the S&P 500 with the same market sensitivity (slope of this short
//                position on the index over the last 252 days). Shorting fear is mostly a bet
//                on rising stocks, and that alone is not worth the crash.
//
// T18  The turn of the month. Reason: salaries, pensions and fund flows arrive around the last
//      day of the month and are invested at once.
//      Position  S&P 500 from the close before the last session of a month to the close of the
//                third session of the next one: four sessions
//      Clock     the exchange calendar is public; decided at eleven that morning
//      Cost      3 bp a round trip
//      Must beat four average days of the five years before.
//
// T17 and T18 were locked first with a gap in the futures (November and December 2012) that
// stopped the run before any result was seen; b marks the repaired locks.
// Cboe's files have no settlements from January to May 2013; the last trade of the day stands in.
// First period up to 2015 (T17 from 2006, T18 from 1980), second 2016 to 2024. Prices leave
// out dividends, which T18's comparison leaves out as well. The judge resamples 63 sessions
// (T17) and 12 months (T18) at a time. Both hold overnight.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { World } from '../core/clock.js';
import { PERIODS, SEALED } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { nyToUtcMs } from '../../src/markets/us-session.js';

const read = (f) => JSON.parse(fs.readFileSync(`data/cboe/${f}.json`, 'utf8')), at = (date) => nyToUtcMs(date, '16:20');
const SIZE = 0.25, YEAR = 252;

/**
 * One row a day: { date, f1, f2, w } with the two nearest futures and the share w of the nearest in the 30-day mix.
 * The share falls evenly from 1 on the day a future expires to 0 on the day before the next one does.
 */
export function curve(futures, dates) {
  const by = futures.map(f => ({ expiry: f.expiry, px: new Map(f.days) })), index = new Map(dates.map((d, i) => [d, i])), rows = [];
  // expiries lie on trading days; those after the last known day are counted in weekdays
  const position = (date) => { if (index.has(date)) return index.get(date); let n = dates.length - 1; for (let t = Date.parse(dates.at(-1)) + 864e5; t <= Date.parse(date); t += 864e5) if (![0, 6].includes(new Date(t).getUTCDay())) n++; return n; };
  const ends = by.map(f => position(f.expiry));
  dates.forEach((date, i) => {
    const k = ends.findIndex(e => e > i);                  // the nearest future that has not expired today
    if (k < 1 || k + 1 >= by.length || ends[k] - ends[k - 1] > 30 || ends[k + 1] - ends[k] > 30) return;      // a missing month in 2004 and 2005
    const f1 = by[k].px.get(date), f2 = by[k + 1].px.get(date);
    if (f1 > 0 && f2 > 0) rows.push({ date, f1, f2, w: (ends[k] - 1 - i) / (ends[k] - ends[k - 1] - 1), a: by[k], b: by[k + 1] });
  });
  return rows;
}

/** What a dollar of the mix of day x became by day y. */
const grow = (x, y) => { const a = x.a.px.get(y.date), b = x.b.px.get(y.date), n1 = x.w, n2 = 1 - x.w; return (n1 * (a ?? x.f1) + n2 * b) / (n1 * x.f1 + n2 * x.f2) - 1; };

function loadInsurance() {
  const spx = read('spx'), price = new Map(spx), rows = curve(read('vix-futures'), spx.map(r => r[0]).filter(d => d >= '2004-03-26'));
  rows.forEach((r, i) => { const y = rows[i - 1]; r.mix = y ? grow(y, r) : NaN; r.market = y ? price.get(r.date) / price.get(y.date) - 1 : NaN; });
  const world = new World({ sealedFrom: SEALED.stocks }).add('day', rows.map(({ date, f1, f2, mix, market }) => ({ known: at(date), date, f1, f2, mix, market })));
  const index = new Map(rows.map((r, i) => [at(r.date), i])), times = rows.slice(YEAR, -2).map(r => at(r.date));
  const make = () => (view) => {
    const d = view.tail('day', YEAR + 1);
    if (d.length <= YEAR || !(d[YEAR].f1 < d[YEAR].f2)) return [];
    let mx = 0, my = 0, xy = 0, xx = 0;
    const h = d.slice(1).filter(r => Number.isFinite(r.mix));
    for (const r of h) { mx += r.market / h.length; my += r.mix / h.length; }
    for (const r of h) { xy += (r.market - mx) * (r.mix - my); xx += (r.market - mx) ** 2; }
    return [{ key: 'VIX', side: -1, slope: xy / xx, fresh: !(d[YEAR - 1].f1 < d[YEAR - 1].f2) }];
  };
  const outcome = (t, bet) => {
    const i = index.get(t), a = rows[i + 1], b = rows[i + 2], stays = b && a.f1 < a.f2;
    if (!b) return null;
    const cost = SIZE * (0.00015 + 0.002 * ((bet.fresh ? 1 : 0) + (stays ? 0 : 1)));      // tomorrow's signal decides whether it is taken off the day after
    return { ret: SIZE * b.mix, cost, start: at(a.date), end: at(b.date), base: SIZE * bet.slope * b.market - cost };       // short, so the cost lowers what is left over
  };
  return { world, times, make, outcome };
}

function loadTurn() {
  const spx = read('spx'), price = spx.map(r => r[1]), known = spx.map(r => at(r[0])), entry = [];
  for (let i = 1; i + 4 < spx.length; i++) if (spx[i + 1][0].slice(0, 7) !== spx[i + 2]?.[0].slice(0, 7)) entry.push(i);      // i + 1 is the last session of its month
  const calendar = new Map(entry.map(i => [known[i] - 320 * 60_000, i]));      // 11:00 New York time, before any early close
  const world = new World({ sealedFrom: SEALED.stocks }).add('day', spx.map(([date, c], i) => ({ known: known[i], date, c })));
  const make = () => (view) => {
    const d = view.tail('day', 5 * YEAR + 1);
    return calendar.has(view.now) && d.length > 5 * YEAR ? [{ key: 'SPX', side: 1, usual: d.slice(1).reduce((s, r, k) => s + r.c / d[k].c - 1, 0) / (5 * YEAR) }] : [];
  };
  const outcome = (t, bet) => { const i = calendar.get(t); return { ret: price[i + 4] / price[i] - 1, cost: 0.0003, start: known[i], end: known[i + 4], base: 4 * bet.usual + 0.0003 }; };
  return { world, times: [...calendar.keys()], make, outcome };
}

const common = { round: 5, market: 'stocksLong', periods: PERIODS.stocksLong, files: rulesOf(['lab/stocks/index.js']) };
export const theories = [
  { ...common, id: 'T17b', title: 'Short VIX futures while the nearest is cheaper than the next, must beat the same market exposure', block: 63, load: loadInsurance },
  { ...common, id: 'T18b', title: 'S&P 500 around the turn of the month, must beat average days', block: 12, load: loadTurn },
];
