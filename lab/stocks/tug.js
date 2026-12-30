// ══════════════════════════════════════════════════════════════════
// STOCKS 9 · THE DAY AGAINST THE NIGHT, FROM AUCTION TO AUCTION
//
// T31  Reason: different people trade at the opening and at the close. Some stocks are bought at the opening again and again, by small investors
//      with orders from the evening before, and are pushed too high there; during the day traders who want to be flat by the evening push them back.
//      Other stocks are sold at the opening again and again. So a stock that kept rising overnight and falling by day goes on doing so for weeks.
//      The rule sells the first kind at the opening auction, buys the second kind, and is flat after the closing auction.
//      T1 and T13 looked for something like it with market orders and lost to the cost. In the two auctions there is no spread: a small
//      order gets the auction's own price. That is the change that makes another test worth it.
//
// Where the numbers come from
//      1. Lou, Polk and Skouras, "A tug of war" (Journal of Financial Economics 2019): US stocks 1993 to 2013, sorted by the overnight return of the last
//         month: the day part of the next month is 3.2% lower for the highest tenth than for the lowest (t 9.3), 1.4% with middle quotes at the
//         opening. The same in nine other countries. A check on February 2022 to November 2026 (Rome) found 1.4% a month.
//      2. Our own training years, 2016 to 2018, with real auction prices: this book made 6.2 bp a day before costs (t 6.1), alike in each year. Every single
//         part of the signal worked alone or did no harm, in each third of the 2,000 stocks. All choices below were made there.
//      T13 (2018 to 2021, 500 stocks, from 10:05) and T1 used cousins of these inputs, and their averages are known.
//
// Stocks     the 2,000 with the most dollar volume over the 60 sessions before, dead ones included; last closing auction above $5
// Signal     seven sums over closed sessions, each as a rank among that day's stocks, added up: the night part (closing auction to opening auction, dividends
//            and splits taken out) over 1, 5, 21, 63 and 120 sessions, lower is better; the day part (opening to closing auction) over 63 and 120, higher is better
// Book       five groups of the same size by the scatter of the day part over 63 sessions. In each the ten best are bought and the ten worst sold short.
//            100 stocks, 1% of the money each. A stock that fell 10% at some point yesterday isn't sold short: the short-sale rule can keep that order out
// Trade      orders for the opening auction, sent before 09:28 New York time; orders for the closing auction, sent before 15:50. Nothing overnight
// Filled     at the auction price. Without an opening auction there is no trade and no cost. Without a closing auction: the last price of the day
// Cost       0.02% for both ways. Real fees are about 0.003% (SEC and FINRA, on the sale; the broker takes nothing); the rest is for what we can't see
// One bet    the whole book for one day; the judge resamples 20 days at a time
//
// First period 2019 to 2021, second 2022 to 2024.
// Not known here: which stocks could be borrowed for a day. Never more than one day's holding, so the rule for real trades (intraday only) is kept.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { rulesOf } from '../core/run.js';
import { SEALED } from '../core/sealed.js';
import { StockPanel } from './panel.js';

export const RULE = Object.freeze({ stocks: 2000, price: 5, groups: 5, each: 10, scatter: 63, have: 0.85, fell: 0.9, cost: 0.0002, parts: [['night', 1, -1], ['night', 5, -1], ['night', 21, -1], ['night', 63, -1], ['night', 120, -1], ['day', 63, 1], ['day', 120, 1]] });
const NEED = 121, BEFORE_OPEN = 600_000;

/** Day and night parts as logs. A ratio outside 1/3 to 3 is a fault in the prints and is left out of the signals. */
function parts(n, from = 1) {
  for (let i = Math.max(1, from); i < n.c.length; i++) {
    const day = n.ac[i] / n.ao[i], night = n.c[i] / n.c[i - 1] / day;
    n.day[i] = day > 1 / 3 && day < 3 ? Math.log(day) : NaN;
    n.night[i] = night > 0.2 && night < 5 && day > 1 / 3 && day < 3 ? Math.log(night) : NaN;
  }
}

/** The daily panel plus both auctions of every day: ao and ac as traded, NaN without an auction. */
export class Auctions {
  constructor(panel) { this.panel = panel; this.days = panel.days; this.sealedFrom = panel.sealedFrom; }

  static load(dir = 'data/equity/auction') {
    const panel = StockPanel.load({ top: RULE.stocks }), D = panel.days.length, at = new Map(panel.days.map((d, i) => [d.date, i]));
    for (const n of panel.names) for (const k of ['ao', 'ac', 'day', 'night']) n[k] = new Float64Array(D).fill(NaN);
    for (const y of fs.readdirSync(dir)) for (const n of panel.names) {
      const f = `${dir}/${y}/${n.sym}.bin`;
      if (!fs.existsSync(f)) continue;
      const b = fs.readFileSync(f), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      for (let r = 0; r < a.length; r += 5) {
        const i = at.get(new Date(a[r]).toISOString().slice(0, 10));
        if (i === undefined) continue;
        if (a[r + 1] > 0) n.ao[i] = a[r + 1];
        if (a[r + 3] > 0) n.ac[i] = a[r + 3];
      }
    }
    for (const n of panel.names) parts(n);
    return new Auctions(panel);
  }

  at(now) { const v = this.panel.at(now); return new AuctionView(v); }

  withFutureChanged(cut, change) {
    const panel = this.panel.withFutureChanged(cut, change), from = panel.days.findIndex(d => d.close > cut);
    if (from >= 0) for (const n of panel.names) {
      for (const k of ['ao', 'ac', 'day', 'night']) n[k] = n[k].slice();
      for (let i = from; i < n.ao.length; i++) { const x = change({ o: n.ao[i], c: n.ac[i] }); n.ao[i] = x.o; n.ac[i] = x.c; }
      parts(n, from);
    }
    return new Auctions(panel);
  }
}

class AuctionView {
  constructor(daily) { this.daily = daily; this.now = daily.now; this.known = daily.known; }
  names() { return this.daily.liquid(RULE.stocks); }
  /** Values of closed sessions only, the last one first; `back` 1 is yesterday. */
  value(name, field, back) { return back >= 1 && back <= this.known ? name[field][this.known - back] : NaN; }
  /** Sum over the last n closed sessions; NaN when more than 15% are missing. */
  sum(name, field, n, square = false) {
    let s = 0, have = 0;
    for (let k = 1; k <= n; k++) { const x = this.value(name, field, k); if (Number.isFinite(x)) { s += square ? x * x : x; have++; } }
    return have >= RULE.have * n ? s : NaN;
  }
}

/** Places from −0.5 to 0.5 by size. Equal values keep the order of the list. */
export function places(v) {
  const out = new Float64Array(v.length);
  Array.from(v, (x, k) => [x, k]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, k], q) => { out[k] = (q + 0.5) / v.length - 0.5; });
  return out;
}

/** Today's book: [{ sym, side }]. */
export function choose(view, rule = RULE) {
  if (view.known < NEED) return [];
  const rows = [];
  for (const n of view.names()) {
    if (!(view.value(n, 'ac', 1) > rule.price)) continue;
    const x = rule.parts.map(([k, w]) => view.sum(n, k, w)), risk = view.sum(n, 'day', rule.scatter, true);
    if (x.every(Number.isFinite) && risk > 0) rows.push({ n, x, risk });
  }
  if (rows.length < 2 * rule.groups * rule.each * 2) return [];
  const group = places(rows.map(r => r.risk)), book = [];
  for (let g = 0; g < rule.groups; g++) {
    const own = rows.filter((_, k) => Math.min(rule.groups - 1, Math.floor((group[k] + 0.5) * rule.groups)) === g), score = new Float64Array(own.length);
    rule.parts.forEach(([, , sign], j) => places(own.map(r => r.x[j])).forEach((p, k) => { score[k] += sign * p; }));
    const best = own.map((r, k) => ({ n: r.n, score: score[k] })).sort((a, b) => b.score - a.score || (a.n.sym < b.n.sym ? -1 : 1));
    for (const b of best.slice(0, rule.each)) book.push({ sym: b.n.sym, side: 1 });
    const able = best.filter(b => view.value(b.n, 'l', 1) / view.value(b.n, 'c', 2) > rule.fell);
    for (const b of able.slice(-rule.each)) book.push({ sym: b.n.sym, side: -1 });
  }
  return book;
}

/** From the opening auction to the closing auction of session i. null: no opening auction, so nothing was bought. */
export function held(n, i) {
  const o = n.ao[i];
  if (!(o > 0)) return null;
  if (n.ac[i] > 0) return n.ac[i] / o - 1;
  const last = n.c[i] * (n.ac[i - 1] / n.c[i - 1]);                       // the day's last price, as traded
  return last > 0 ? last / o - 1 : 0;
}

export function day(world, i, book, rule = RULE) {
  const each = 1 / (2 * rule.groups * rule.each);
  let ret = 0, cost = 0, filled = 0;
  for (const { sym, side } of book) {
    const r = held(world.panel.byName.get(sym), i);
    if (r === null) continue;
    ret += side * r * each; cost += rule.cost * each; filled++;
  }
  return { ret, cost, filled };
}

const FIRST = Date.UTC(2019, 0, 1), SECOND = Date.UTC(2022, 0, 1);
const make = () => (view) => { const book = choose(view); return book.length ? [{ key: 'BOOK', side: 1, book }] : []; };
let shared = null;
export function load() {
  const world = (shared ??= Auctions.load()), at = new Map(world.days.map((d, i) => [d.open - BEFORE_OPEN, i]));
  return {
    world, times: [...at.keys()].filter(t => t >= FIRST), make, datesKnown: 'the exchange publishes its trading days in advance',
    outcome: (t, bet) => { const i = at.get(t), { ret, cost } = day(world, i, bet.book); return { ret, cost, end: world.days[i].close }; },
  };
}

export const theories = [
  { id: 'T31', round: 18, title: 'Stocks that keep rising overnight sold at the opening auction, stocks that keep falling overnight bought, flat at the closing auction', market: 'stocks', block: 20,
    periods: { find: [FIRST, SECOND], confirm: [SECOND, SEALED.stocks] },
    files: rulesOf(['lab/stocks/tug.js', 'lab/stocks/panel.js', 'lab/stocks/not-stocks.js']), load },
];
