// ══════════════════════════════════════════════════════════════════
// STOCKS 7 · DRIFT AFTER EARNINGS
//
// T25  Reason: investors read a company's results quickly but change their forecasts slowly, and
//      holders sell into good news. T16 looked for this with extreme jumps on heavy volume, for
//      a month, and found nothing. Here the filing says when the results came out, ordinary
//      reactions count too, and the position is kept until shortly before the next results,
//      which is how the published effect is measured and pays the cost once a quarter.
//
// Universe   places 201 to 2,000 by dollar volume over 60 sessions, dead companies included,
//            with a company that files with the SEC (company.js)
// Event      a report on Form 8-K with item 2.02 (results), at its acceptance time; amendments are
//            left out, and so is one that follows another of the same company within 30 days
// Signal     the stock's move beyond the average stock on the reaction session, the first whose close comes
//            after the acceptance, divided by the spread of the same number over the 60 sessions before
// Position   long from +2.5 on, short from −2.5 on: about the best and the worst fifth of the 40,000 reactions of
//            the first period (counted before the lock, without looking at any later price)
// Clock      known at that close; bought at the next opening, held for 60 sessions
// Book       1/700 of the money each; about 670 are open at a time. Measure, cost and the rule to beat: eventbook.js
//            The judge resamples 63 sessions at a time.
//
// It holds overnight, against the user's present rule for real stock trades.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { secFile } from './company.js';
import { BEFORE, BUSY, NEED, SKIP, companies, eventBook, knownBefore } from './eventbook.js';
import { memo, spread } from './model.js';

const HOLD = 60, SHARE = 1 / 700, FAR = 2.5, APART = 30 * 864e5;

/** Index of the first session whose close comes after t. */
export function reactionOf(days, t) {
  let lo = 0, hi = days.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (days[mid].close > t) hi = mid; else lo = mid + 1; }
  return lo;
}

/** Drops an announcement within 30 days after the one before it (that one may itself have been dropped). */
export const spaced = (times) => times.filter((t, k) => k === 0 || t - times[k - 1] >= APART);

/** session → [cik] of the companies whose results were first priced in that session. */
const reporting = memo(() => {
  const { days } = companies().panel, out = new Map();
  for (const [cik, times] of Object.entries(secFile('results'))) for (const t of spaced(times)) {
    const r = reactionOf(days, t);
    if (r > 0 && r < days.length) { const a = out.get(r) ?? []; if (!a.includes(cik)) a.push(cik); out.set(r, a); }
  }
  return out;
});

/** All reactions of session i − 1 in the universe: [{ sym, z, busy }]. */
export function reactions(panel, i) {
  const ciks = reporting().get(i - 1) ?? [];
  if (!ciks.length) return [];
  const { rank } = knownBefore(panel.at(panel.days[i - 1].open - BEFORE)), { own } = knownBefore(panel.at(panel.days[i].open - BEFORE)), out = [];
  for (const cik of ciks) {
    const name = companies().tickerOf(cik, i - 2), place = name ? rank.get(name.sym) : undefined;       // the place before the news, so its volume doesn't count
    if (!(place >= SKIP)) continue;
    const x = own(panel.byName.get(name.sym));
    if (x) out.push({ sym: name.sym, z: x[60] / spread(x.slice(0, 60)), busy: place < BUSY });
  }
  return out;
}

const entries = (panel, i) => (i <= NEED ? [] : reactions(panel, i).filter(x => Math.abs(x.z) >= FAR).map(({ sym, z, busy }) => ({ sym, side: Math.sign(z), busy, share: SHARE })));

export const theories = [
  { id: 'T25', round: 9, title: 'Drift for 60 sessions after the best and worst fifth of reactions to results', market: 'stocks', block: 63,
    files: rulesOf(['lab/stocks/earnings.js', 'lab/stocks/eventbook.js', 'lab/stocks/company.js', 'lab/stocks/sec.js', 'lab/stocks/build-sec.js', 'lab/stocks/weekly.js', 'lab/stocks/model.js', 'lab/stocks/panel.js', 'lab/stocks/not-stocks.js']),
    load: eventBook({ hold: HOLD, entries }) },
];
