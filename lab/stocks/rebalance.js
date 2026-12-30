// ══════════════════════════════════════════════════════════════════
// STOCKS 10 · AHEAD OF THE FUNDS THAT MUST REBALANCE
//
// T32  Reason: pension, target-date and balanced funds hold fixed shares of stocks and bonds. When stocks have risen more than bonds they must
//      sell stocks and buy bonds, soon after a limit is passed or at the end of the month, whatever the price. That pushes stocks down
//      against bonds for a day or more, and the other way round. The rule stands ahead of them.
//
// Where it comes from
//      Harvey, Mazzoleni and Melone, "The Unintended Consequences of Rebalancing" (2025, section 4 and appendix B): September 1997 to March 2023, 10.2% a year at 9.2%
//      scatter before costs, Sharpe ratio 1.11, about 1 after costs, 0.90 without the two crashes. A second replication got 0.94 before costs. Every number
//      below is theirs. Their years cover nearly all of ours, so a pass here confirms a published result; only April 2023 to December 2024 is new.
//
// Signals    a make-believe fund with 60% in the S&P 500 and 40% in Treasuries, worked out at each close, carried on without a break since January 1994
//            limit     how far its stock share stands from 60% if it goes back to 60% whenever it is d or more away; the average over d = 0, 0.1, ... 2.5 points.
//                      Going back happens at the close and the next day's move counts, also for d = 0. The paper's formula can be read otherwise, but its table D.6 fits only this
//            calendar  the same for a fund that goes back only at the end of the month
// Position   stocks against Treasuries, the same dollars on both sides. w = the average of
//            - limit / 1.5 points, on every day
//            - the sign of calendar on the last five trading days of a month; + the sign it had four trading days ago on the first day of the next; else 0
// Trade      decided at the close (16:00 New York) and held to the next close. Both futures trade on until 17:00
// Return     w × (stocks − Treasuries). Stocks: S&P 500 index plus 1.8% a year of dividends. Treasuries: a seven-year bond worked out from FRED's daily yield,
//            because the ten-year future follows the cheapest bond to deliver, of about seven years (scatter 6.0% a year; the paper's future 6.1%; a ten-year bond 7.7%).
//            The yield is taken at about 15:30, half an hour before the stock close, which works slightly against the rule. Bills earned on both sides cancel out
// Cost       0.02% of what the position changes by (0.01% on each side); the paper uses 0.015%
// Calendar   the end of the month is counted with the published holiday rules, never with the days in the data
// One bet    the position of one day; the judge resamples 21 days at a time
//
// First period 10 September 1997 to 2010, second 2011 to 2024. It holds overnight, against the user's present rule for real trades.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { World } from '../core/clock.js';
import { SEALED } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { nyToUtcMs } from '../../src/markets/us-session.js';

export const RULE = Object.freeze({ share: 0.6, limits: Object.freeze(Array.from({ length: 26 }, (_, k) => k / 1000)), scale: 0.015, last: 5, back: 4, dividends: 0.018, cost: 0.0002, years: 7, warm: 500 });
const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10);

/** Return of a bond bought at par at yield y0 (percent) with `years` to run, sold `days` later at yield y1, interest included. */
export function bond(y0, y1, days, years = RULE.years) {
  const c = y0 / 200, q = y1 / 200, passed = days / (365.25 / 2);
  let price = 0;
  for (let k = 1; k <= 2 * years; k++) price += (c + (k === 2 * years ? 1 : 0)) * (1 + q) ** -(k - passed);
  return price - 1;
}

/** Days on which the New York stock or bond market is closed by a rule published in advance. */
const closed = new Map();
export function holidays(year) {
  if (closed.has(year)) return closed.get(year);
  const out = new Set(), day = (m, d) => Date.UTC(year, m - 1, d), wd = (t) => new Date(t).getUTCDay();
  const nth = (m, weekday, n) => { let t = day(m, 1); while (wd(t) !== weekday) t += DAY; return t + (n - 1) * 7 * DAY; };
  const fixed = (t, saturday = true) => { if (wd(t) === 0) out.add(iso(t + DAY)); else if (wd(t) === 6) { if (saturday) out.add(iso(t - DAY)); } else out.add(iso(t)); };
  fixed(day(1, 1), false); fixed(day(7, 4)); fixed(day(11, 11), false); fixed(day(12, 25));
  if (year >= 2022) fixed(day(6, 19));
  out.add(iso(nth(1, 1, 3))); out.add(iso(nth(2, 1, 3))); out.add(iso(nth(9, 1, 1))); out.add(iso(nth(10, 1, 2))); out.add(iso(nth(11, 4, 4)));
  let t = day(5, 31); while (wd(t) !== 1) t -= DAY; out.add(iso(t));
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;      // Easter
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), e = h + l - 7 * m + 114;
  out.add(iso(day(Math.floor(e / 31), (e % 31) + 1) - 2 * DAY));
  closed.set(year, out);
  return out;
}

/** Trading days still to come in the month of `date`, by the published calendar. 0 on the last one. */
export function left(date) {
  let n = 0;
  for (let t = Date.parse(date) + DAY; iso(t).slice(0, 7) === date.slice(0, 7); t += DAY) if (![0, 6].includes(new Date(t).getUTCDay()) && !holidays(+date.slice(0, 4)).has(iso(t))) n++;
  return n;
}

/** The two signals after each row. rows [{ date, s, b }] ascending: returns of stocks and Treasuries since the row before. */
export function signals(rows) {
  const { share, limits } = RULE, drift = (w, r) => (w * (1 + r.s)) / (w * (1 + r.s) + (1 - w) * (1 + r.b)), w = limits.map(() => share), out = [];
  let c = share;
  rows.forEach((r, i) => {
    if (i && rows[i - 1].date.slice(0, 7) !== r.date.slice(0, 7)) c = share;
    c = drift(c, r);
    let sum = 0;
    for (let k = 0; k < w.length; k++) { if (Math.abs(w[k] - share) >= limits[k]) w[k] = share; w[k] = drift(w[k], r); sum += w[k] - share; }
    out.push({ limit: sum / w.length, calendar: c - share });
  });
  return out;
}

/** Stocks against Treasuries after the close of the last row but `ago`. */
export function position(rows, sig, ago = 0) {
  const i = rows.length - 1 - ago, first = rows[i - 1].date.slice(0, 7) !== rows[i].date.slice(0, 7);
  const month = left(rows[i].date) < RULE.last ? -Math.sign(sig[i].calendar) : first ? Math.sign(sig[i - RULE.back].calendar) : 0;
  return (month - sig[i].limit / RULE.scale) / 2;
}

function load() {
  const spx = new Map(JSON.parse(fs.readFileSync('data/cboe/spx.json', 'utf8'))), rows = [];
  let last = null;
  const yields = JSON.parse(fs.readFileSync('data/long/fred/DGS7.json', 'utf8'));
  for (const [date, v] of yields) {
    const px = spx.get(date);
    if (!(px > 0) || !(v > 0) || date < '1994' || nyToUtcMs(date, '16:20') >= SEALED.stocks) continue;
    if (last) { const days = (Date.parse(date) - Date.parse(last.date)) / DAY; rows.push({ known: nyToUtcMs(date, '16:20'), date, s: px / last.px - 1 + (RULE.dividends * days) / 365, b: bond(last.v, v, days) }); }
    last = { date, px, v };
  }
  const world = new World({ sealedFrom: SEALED.stocks }).add('day', rows), index = new Map(rows.map((r, i) => [r.known, i]));
  const make = () => (view) => {
    const d = view.tail('day', rows.length);
    if (d.length < RULE.warm) return [];
    const sig = signals(d);
    return [{ key: 'PAIR', side: 1, w: position(d, sig), was: position(d, sig, 1) }];
  };
  const outcome = (t, bet) => { const n = rows[index.get(t) + 1]; return n ? { ret: bet.w * (n.s - n.b), cost: RULE.cost * Math.abs(bet.w - bet.was), start: t, end: n.known } : null; };
  return { world, times: rows.map(r => r.known), make, outcome, datesKnown: 'every trading day at its close; the end of the month is counted with published holiday rules' };
}

export const theories = [
  { id: 'T32', round: 19, title: 'Stocks against Treasuries, ahead of funds that go back to 60/40', market: 'stocksLong', block: 21,
    periods: { find: [Date.UTC(1997, 8, 10), Date.UTC(2011, 0, 1)], confirm: [Date.UTC(2011, 0, 1), SEALED.stocks] }, files: rulesOf(['lab/stocks/rebalance.js']), load },
];
