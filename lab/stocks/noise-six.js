// ══════════════════════════════════════════════════════════════════
// STOCKS ROUND 7 · SIX FUNDS OUT OF THEIR USUAL RANGE
//
// T23  The rule of T22, unchanged, on six funds side by side: S&P 500, Nasdaq 100, small stocks,
//      Dow, long Treasury bonds and gold. Reason: hedging near the close was measured in stocks,
//      bonds and commodities (Baltussen, Da, Lammers, Martens 2021), and a basket of markets had far
//      less noise than one. The six were chosen before any result, for size and for being different.
//      Written after T22 failed its first period, so it is a second attempt at the same idea.
//
// Money      a sixth for each fund; a fund without a signal leaves its sixth idle.
// Cost       each way half a cent of spread plus 0.2 bp, at least 0.5 bp in all.
// The rest   ranges, times, delay, sizes and closing as in noise.js.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { Funds } from './funds.js';
import { breakout, marksOf, outcomeOf } from './noise.js';

export const SIX = ['SPY', 'QQQ', 'IWM', 'DIA', 'TLT', 'GLD'];
export const feeAt = (price) => Math.max(0.00005, 0.005 / price + 0.00002);

export const basket = (names) => () => {
  const each = names.map(s => breakout(s)());
  return (view) => { const parts = each.flatMap(decide => decide(view)); return parts.length ? [{ key: 'BOOK', side: 1, parts }] : []; };
};

export function basketOutcome(world, names) {
  const pay = Object.fromEntries(names.map(s => [s, outcomeOf(world, s, feeAt)]));
  return (t, { parts }) => {
    const x = parts.map(p => pay[p.key](t, p)), add = (k) => x.reduce((s, r) => s + r[k], 0) / names.length;
    return { ret: add('ret'), cost: add('cost'), start: x[0].start, end: x[0].end };
  };
}

let world = null;
const load = () => { world ??= Funds.load(SIX); return { world, times: marksOf(world), make: basket(SIX), outcome: basketOutcome(world, SIX) }; };

export const theories = [
  { id: 'T23', round: 7, title: 'Six funds follow moves out of their usual range for the time of day, flat at the close', market: 'stocks', block: 200,
    files: rulesOf(['lab/stocks/noise-six.js', 'lab/stocks/noise.js', 'lab/stocks/funds.js']), load },
];
