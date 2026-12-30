// ══════════════════════════════════════════════════════════════════
// CURRENCIES 1 · DOLLARS SOLD AT TOKYO'S FIXING ON PAYMENT DAYS
//
// T30  Reason: at 09:55 in Tokyo Japan's banks set the rate at which they settle the day's dollar orders of their customers. Importers must buy
//      dollars there, most of all on the days when bills fall due. The banks buy ahead and the price is pushed up until 09:55. When the orders are
//      filled the push ends and the price falls back. The buyers can't wait, and they don't look at the rate.
//
// Where the numbers come from
//      1. Our own training years, 2003 to 2014, which no test period touches (middle prices, before costs): 2.8 ± 0.35 bp from 09:54:55 to 10:20 (846
//         trades), 2.7 in 2003 to 2008 and 2.9 in 2009 to 2014. Selling anywhere from ten seconds before 09:55 to one second after gives 2.7 to 2.8, ten
//         seconds after only 2.2: the fall begins at once. So the sale comes five seconds before, without a race. Ordinary bank days made 1.2 and
//         weekday holidays 1.1 ± 0.6: about what a trade costs. The rule has to beat zero after costs, not those days.
//      2. Others, before costs, on payment days: 2.1 bp a trade in 2015 to 2019 and 2.5 in 2020 to 2024 to 10:15 (Mk, ticks); about 2.3 bp in 2016 to 2020 and more
//         since, to 10:20 (Akato, Dukascopy quotes). Others find no fall on Japanese holidays, without a fixing; we can't say. Krohn, Mueller and Whelan (Journal of Finance 2024) find
//         the same shape at the world's fixings from 1999 to 2019. Their years cover both of our periods, so a pass confirms a published claim with
//         our own code and prices. It isn't fresh evidence.
//      3. Buying at 09:30 for the rise before the fixing made another 2.0 bp in the training years. Left out before any test: published figures for 2015 to 2026
//         are 1.1 to 1.3 bp, about what the second round trip costs, so it would only have added scatter.
//
// Days       5th, 10th, 15th, 20th, 25th and last day of the month. When banks are closed, the bank day before. Japan's official list of holidays;
//            banks also close from 31 December to 3 January
// Trade      sell dollars against yen at 09:54:55, buy back at 10:20:00, Tokyo time
// Prices     the last quote at or before each moment, at most 60 seconds old. Without one at the sale there is no trade. At the end, when the
//            last quote is older, the first one after it counts, whatever it is. Sold at the bid, bought back at the ask
// Clock      the files follow New York's clock with its summer time until 2018, and from 2019 five hours behind UTC with Europe's summer time. Found on
//            the size of the moves around 09:54 in the weeks when the two calendars differ
// Cost       the spreads that were quoted then, and 0.7 bp commission for both ways
// Judge      one day is one observation, resampled six at a time (about a month)
//
// First period 2015 to 2019, second 2020 to 2024. Held for 25 minutes, flat the rest of the day.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { rulesOf } from '../core/run.js';
import { SEALED } from '../core/sealed.js';
import { nyOffsetMinutes } from '../../src/markets/us-session.js';

const clock = (h, m, s = 0) => (h * 3600 + m * 60 + s) * 1000;
export const RULE = Object.freeze({ days: [5, 10, 15, 20, 25], sell: clock(9, 54, 55), buy: clock(10, 20), old: 60, commission: 0.00007 });
const DAY = 864e5, TOKYO = 9 * 36e5, iso = (t) => new Date(t).toISOString().slice(0, 10);

const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay()); }, shifts = new Map();
/** A moment in UTC as the files' own clock writes it. */
export function fileClock(t) {
  const k = iso(t), y = +k.slice(0, 4), d = Date.parse(k);
  if (!shifts.has(k)) shifts.set(k, y < 2019 ? nyOffsetMinutes(k) * 6e4 : (d >= lastSunday(y, 2) && d < lastSunday(y, 9) ? -4 : -5) * 36e5);
  return t + shifts.get(k);
}

/** Is this calendar day (00:00 UTC of its date) a day on which Japan's banks are open? */
export const bankDay = (t, holidays) => { const d = new Date(t), md = iso(t).slice(5), w = d.getUTCDay(); return w > 0 && w < 6 && !holidays.has(iso(t)) && md !== '12-31' && md !== '01-01' && md !== '01-02' && md !== '01-03'; };

/** Payment days from `from` to before `to`: [date as 00:00 UTC]. */
export function paymentDays(from, to, holidays, days = RULE.days) {
  const out = new Set();
  for (let y = new Date(from).getUTCFullYear(), m = new Date(from).getUTCMonth(); Date.UTC(y, m, 1) < to; m++) {
    for (const t of [...days.map(d => Date.UTC(y, m, d)), Date.UTC(y, m + 1, 0)]) {
      let d = t;
      while (!bankDay(d, holidays)) d -= DAY;
      if (d >= from && d < to) out.add(d);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** Quotes by month: { '201601': Float64Array [t on the files' clock, bid, ask, …] }. */
export class Quotes {
  constructor(months, holidays) { this.months = months; this.holidays = holidays; this.sealedFrom = SEALED.stocks; }

  static load(pair = 'USDJPY') {
    const months = {};
    for (const f of fs.readdirSync('data/fx')) {
      const m = new RegExp(`^${pair}-(\\d{6})\\.bin$`).exec(f)?.[1];
      if (!m) continue;
      const b = fs.readFileSync(`data/fx/${f}`);
      months[m] = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    }
    const holidays = new Set(fs.readFileSync('data/fx/japan-holidays.csv', 'utf8').split(/\r?\n/).map(l => /^(\d+)\/(\d+)\/(\d+)/.exec(l)).filter(Boolean).map(([, y, m, d]) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`));
    return new Quotes(months, holidays);
  }

  /** Only the calendar is known before the trade, and nothing else is used. */
  at(now) {
    if (!(now < this.sealedFrom)) throw new Error('asked for a moment inside the sealed period');
    return Object.freeze({ now, holidays: this.holidays });
  }

  withFutureChanged(cut, change) {
    const c = fileClock(cut);
    return new Quotes(Object.fromEntries(Object.entries(this.months).map(([m, a]) => [m, a.map((x, i) => (i % 3 && a[i - (i % 3)] > c ? x * change.factor() : x))])), this.holidays);
  }

  /** The last quote at or before `t` (UTC ms), at most `old` seconds old, or with `wait` else the first one after it: { bid, ask } or null. */
  quote(t, { old = RULE.old, wait = false } = {}) {
    const c = fileClock(t), a = this.months[iso(c).slice(0, 7).replace('-', '')];
    if (!a) return null;
    let lo = 0, hi = a.length / 3;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid * 3] <= c) lo = mid + 1; else hi = mid; }
    const good = (i) => i >= 0 && a[i + 1] > 0 && a[i + 2] >= a[i + 1], q = (i) => ({ bid: a[i + 1], ask: a[i + 2] });
    let i = 3 * (lo - 1);
    if (good(i) && c - a[i] <= old * 1000) return q(i);
    if (!wait) return null;
    do i += 3; while (i < a.length && !good(i));
    return i < a.length ? q(i) : null;
  }
}

/** One day: what a dollar bought at the sale's time and sold at the end returned at middle prices, and what the spreads and the commission cost. */
export function trade(world, d, rule = RULE) {
  const a = world.quote(d - TOKYO + rule.sell, { old: rule.old });
  if (!a) return null;
  const b = world.quote(d - TOKYO + rule.buy, { old: rule.old, wait: true }), mid = (q) => (q.bid + q.ask) / 2;
  return { ret: mid(b) / mid(a) - 1, cost: (a.ask - a.bid + b.ask - b.bid) / 2 / mid(a) + rule.commission };
}

const dayOf = (t) => Math.floor((t + TOKYO) / DAY) * DAY, make = () => (view) => [{ key: 'USDJPY', side: bankDay(dayOf(view.now), view.holidays) ? -1 : 0 }];
const FIRST = Date.UTC(2015, 0, 1), SECOND = Date.UTC(2020, 0, 1);

let quotes = null;
export function load() {
  const world = (quotes ??= Quotes.load()), times = paymentDays(FIRST, SEALED.stocks, world.holidays).map(d => d - TOKYO + RULE.sell);
  return {
    world, times, make, datesKnown: 'payment days and bank holidays are fixed by law long in advance',
    outcome: (t) => { const x = trade(world, dayOf(t)); return x && { ...x, end: t + RULE.buy - RULE.sell }; },
  };
}

export const theories = [
  { id: 'T30', round: 17, title: 'Dollars sold against yen just before the Tokyo fixing of 09:55 on payment days, bought back at 10:20', market: 'fx', block: 6,
    periods: { find: [FIRST, SECOND], confirm: [SECOND, SEALED.stocks] },
    files: rulesOf(['lab/fx/fixing.js']), load },
];
