// ══════════════════════════════════════════════════════════════════
// CRYPTO ROUND 7 · YOUNG COINS AGAINST OLD ONES
//
// T21  Reason: a new coin is sold with a small part of its supply. Founders, funds and airdrop
//      receivers get the rest over the following year and sell it, whatever the price. Buyers
//      know, but shorting is awkward: funding, and rallies that wipe out the impatient. A book of
//      many small shorts can wait.
//
// Age        counted from the contract's first hour on Binance. For contracts listed in 2020 and
//            2021 on coins that were already old this is wrong, which blurs the first period.
// Book       weekly, Mondays. Short every coin aged 14 to 365 days, long every coin older than
//            365 days: half the money each side, equal weights. At least ten coins a side.
// Universe   $5 million a day (over 30 days, or since the first day), funding on record.
// Timing, costs, funding and dead coins as in cross.js. The settings follow from the reason
//            (first two weeks: listing rush; one year: usual end of the first releases). One version only.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { asBook } from './cross.js';
import { HOUR } from './panel.js';

const DAY = 24, YOUNG = 14 * DAY, OLD = 365 * DAY, FEWEST = 10;

export const youngAgainstOld = () => (view) => {
  const young = [], old = [];
  for (const c of view.live(YOUNG)) {
    if (!(view.sum(c, 'qv', DAY) > 0) || view.fundingAge(c) > 24) continue;
    const age = view.age(c), days = Math.min(30, Math.floor(age / DAY)), adv = view.sum(c, 'qv', days * DAY) / days;
    if (adv >= 5e6) (age > OLD ? old : young).push({ sym: c.sym, fee: adv >= 1e8 ? 0.0008 : 0.0012 });
  }
  if (young.length < FEWEST || old.length < FEWEST) return null;
  return Object.fromEntries([...old.map(x => [x.sym, { w: 0.5 / old.length, fee: x.fee }]), ...young.map(x => [x.sym, { w: -0.5 / young.length, fee: x.fee }])]);
};

export const theories = [
  { id: 'T21', round: 7, title: 'Coins listed 14 to 365 days ago short, older coins long, weekly', market: 'crypto', block: 8,
    files: rulesOf(['lab/crypto/young.js', 'lab/crypto/cross.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js', 'lab/core/learn.js']), load: asBook(youngAgainstOld, 7 * DAY * HOUR) },
];
