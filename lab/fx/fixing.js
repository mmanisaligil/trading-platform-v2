// ══════════════════════════════════════════════════════════════════
// CURRENCIES 1 · DOLLARS SOLD AFTER TOKYO'S FIXING ON PAYMENT DAYS
//
// T30  Reason: at 09:55 in Tokyo Japan's banks set the rate at which they settle the day's dollar orders of their customers. Importers must buy
//      dollars there, most of all on the days when bills fall due. The banks buy ahead and the price is pushed up until 09:55. When the orders are
//      filled the push ends and the price falls back. The buyers can't wait, and they don't look at the rate.
//
// Outside evidence, all after spread: +2.3 pips a trade to 10:30, 737 trades 2016 to 2026 (XM quotes; on ticks 1.9 with ten seconds of delay);
//      +3.2 to 10:55 and +3.7 to 10:20, 527 trades 2016 to 2026 (Dukascopy quotes); +3.4 bp on 573 trades 2015 to 2022 and +4.5 bp on 225 trades 2023 to
//      2026 (KruegerAlgorithms, buying before the fixing included). On Japanese holidays, without a fixing, there is no fall. One pip is 0.01 yen, about 0.9 bp.
//      Their years cover our second period. Our first one, 2003 to 2015, is not in any of them.
//
// Days       5th, 10th, 15th, 20th, 25th and last day of the month. When banks are closed, the bank day before. Japan's official list of holidays;
//            banks also close from 31 December to 3 January
// Trade      sell dollars against yen at 09:55:10, buy back at 10:30:00, Tokyo time
// Prices     the last quote at or before each moment, at most 60 seconds old; without one there is no trade. Sold at the bid, bought back at the ask
// Cost       the spread that was quoted then, and 0.7 bp commission for both ways
// Judge      one trade is one observation, resampled six at a time (about a month)
//
// First period 2003 to 2015, second 2016 to 2024. Held for 35 minutes, flat the rest of the day.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { rulesOf } from '../core/run.js';
import { SEALED } from '../core/sealed.js';

export const RULE = Object.freeze({ days: [5, 10, 15, 20, 25], sell: 9 * 3600 + 55 * 60 + 10, buy: 10 * 3600 + 30 * 60, old: 60, commission: 0.00007 });
const DAY = 864e5, TOKYO = 9 * 36e5, iso = (t) => new Date(t).toISOString().slice(0, 10);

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

/** Quotes by month: { '201601': Float64Array [t, bid, ask, …] }. */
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
    return new Quotes(Object.fromEntries(Object.entries(this.months).map(([m, a]) => [m, a.map((x, i) => (i % 3 && a[i - (i % 3)] > cut ? x * change.factor() : x))])), this.holidays);
  }

  /** The last quote at or before `t` (UTC ms), at most `old` seconds old: { bid, ask } or null. */
  quote(t, old = RULE.old) {
    const a = this.months[iso(t).slice(0, 7).replace('-', '')];
    if (!a) return null;
    let lo = 0, hi = a.length / 3;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid * 3] <= t) lo = mid + 1; else hi = mid; }
    const i = 3 * (lo - 1);
    return i >= 0 && t - a[i] <= old * 1000 && a[i + 1] > 0 && a[i + 2] >= a[i + 1] ? { bid: a[i + 1], ask: a[i + 2] } : null;
  }
}

/** What one dollar bought at `buy` and sold at `sell` (UTC ms) returned at the middle price, and what the spread and commission cost. */
export function trade(world, from, to) {
  const a = world.quote(from), b = world.quote(to);
  if (!a || !b) return null;
  const p = (a.bid + a.ask) / 2, q = (b.bid + b.ask) / 2;
  return { ret: q / p - 1, cost: (a.ask - a.bid + b.ask - b.bid) / 2 / p + RULE.commission };
}

const make = () => (view) => [{ key: 'USDJPY', side: bankDay(Math.floor((view.now + TOKYO) / DAY) * DAY, view.holidays) ? -1 : 0 }];

let quotes = null;
export function load() {
  const world = (quotes ??= Quotes.load()), clock = (d, s) => d - TOKYO + s * 1000;
  const times = paymentDays(Date.UTC(2003, 0, 1), Date.UTC(2025, 0, 1), world.holidays).map(d => clock(d, RULE.sell));
  return {
    world, times, make, datesKnown: 'payment days and bank holidays are fixed by law long in advance',
    outcome: (t) => { const x = trade(world, t, t + (RULE.buy - RULE.sell) * 1000); return x && { ...x, end: t + (RULE.buy - RULE.sell) * 1000 }; },
  };
}

export const theories = [
  { id: 'T30', round: 16, title: 'Dollars sold against yen from 09:55 to 10:30 in Tokyo on payment days', market: 'fx', block: 6,
    periods: { find: [Date.UTC(2003, 0, 1), Date.UTC(2016, 0, 1)], confirm: [Date.UTC(2016, 0, 1), SEALED.stocks] },
    files: rulesOf(['lab/fx/fixing.js']), load },
];
