// ══════════════════════════════════════════════════════════════════
// STOCKS 8 · SEVERAL INSIDERS BUY
//
// T26  Reason: officers and directors who put their own money in know the business. One purchase
//      can be a gesture; two people within days are harder to explain away. Outsiders notice
//      late, mostly in smaller companies.
//
// Universe   places 201 to 2,000 by dollar volume over 60 sessions, dead companies included,
//            with a company that files with the SEC (company.js)
// Event      Form 4 (amendments left out), purchase on the open market (code P) by an officer or director. Forms
//            that speak of an offering, a private placement, reinvestment or an automatic plan are
//            left out, and so is a purchase on the same day and at the same price as another
//            insider's: that is an allotment, not a decision
// Signal     within 10 calendar days, two different people each bought for at least $25,000, no
//            more than 10 days before they reported it. Joint filers are one person.
// Position   long
// Clock      the files give the filing date without a time, and forms are accepted until ten at night: a
//            form counts from the next session on. Bought at that opening, held for 20 sessions. The same
//            company again after 60 sessions at the earliest.
// Book       each session's events get a twentieth of the money together, and none more than a fortieth, so
//            the book never holds more than all the money (237 were open at once in spring 2020). Measure, cost and the rule to beat: eventbook.js
//            The judge resamples 63 sessions at a time.
//
// It holds overnight, against the user's present rule for real stock trades.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { secFile } from './company.js';
import { BEFORE, BUSY, SKIP, companies, eventBook, knownBefore } from './eventbook.js';
import { memo } from './model.js';

const HOLD = 20, MOST = 1 / 40, LEAST = 25_000, WITHIN = 10 * 864e5, AGAIN = 60;

/** Number of different people among purchase forms: forms that share an owner are one person's. Those under the least amount don't count. */
export function buyers(forms, least = LEAST) {
  const people = [];
  for (const f of forms) {
    const same = people.filter(p => f.owners.some(o => p.owners.has(o))), one = { owners: new Set(f.owners), dollars: f.dollars };
    for (const p of same) { p.owners.forEach(o => one.owners.add(o)); one.dollars += p.dollars; people.splice(people.indexOf(p), 1); }
    people.push(one);
  }
  return people.filter(p => p.dollars >= least).length;
}

/** Leaves out forms with a purchase on the same day and at the same price as someone else's in the list. */
export const ownChoice = (forms) => forms.filter(f => !forms.some(g => g !== f && !g.owners.some(o => f.owners.includes(o)) && g.prices.some(([d, p]) => f.prices.some(([e, q]) => d === e && p === q))));

/** dates 'YYYY-MM-DD' of the sessions, forms of one company by filing date → the sessions at whose opening its insiders' buying became known. */
export function clusters(forms, dates) {
  const good = forms.filter(f => f.role && !f.plan && f.from && f.owners.length && Date.parse(f.filed) - Date.parse(f.from) <= WITHIN && f.from <= f.filed), out = [];
  let i = 0, last = -Infinity;
  for (const f of good) {
    while (i < dates.length && dates[i] <= f.filed) i++;   // the first session after the filing date
    if (i >= dates.length) break;
    if (i - last < AGAIN) continue;
    const day = Date.parse(f.filed), near = ownChoice(good.filter(g => g.filed <= f.filed && day - Date.parse(g.filed) <= WITHIN));
    if (buyers(near) >= 2) { out.push(i); last = i; }
  }
  return out;
}

const signals = memo(() => {
  const dates = companies().panel.days.map(d => d.date), of = new Map(), out = new Map();
  for (const b of secFile('buys')) { const a = of.get(b.cik); if (a) a.push(b); else of.set(b.cik, [b]); }
  for (const [cik, forms] of of) for (const i of clusters(forms, dates)) { const a = out.get(i); if (a) a.push(cik); else out.set(i, [cik]); }
  return out;
});

function entries(panel, i) {
  const ciks = signals().get(i) ?? [];
  if (!ciks.length) return [];
  const { rank } = knownBefore(panel.at(panel.days[i].open - BEFORE)), out = [];
  for (const cik of ciks) {
    const name = companies().tickerOf(cik, i - 1), place = name ? rank.get(name.sym) : undefined;
    if (place >= SKIP) out.push({ sym: name.sym, side: 1, busy: place < BUSY });
  }
  return out.map(x => ({ ...x, share: Math.min(MOST, 1 / HOLD / out.length) }));
}

export const theories = [
  { id: 'T26', round: 9, title: 'Two or more insiders buy within ten days, held for 20 sessions', market: 'stocks', block: 63,
    files: rulesOf(['lab/stocks/insiders.js', 'lab/stocks/eventbook.js', 'lab/stocks/company.js', 'lab/stocks/sec.js', 'lab/stocks/build-sec.js', 'lab/stocks/weekly.js', 'lab/stocks/model.js', 'lab/stocks/panel.js', 'lab/stocks/not-stocks.js']),
    load: eventBook({ hold: HOLD, entries }) },
];
