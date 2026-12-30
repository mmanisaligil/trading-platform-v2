// ══════════════════════════════════════════════════════════════════
// CRYPTO ROUND 16 · RESTING BUY ORDERS FAR BELOW THE PRICE
//
// T29  Reason: when a coin falls fast, positions bought with borrowed money are closed by force, and stop orders sell into an empty book. Those
//      sellers don't choose their price. An order that was already waiting below buys from them, and the price comes back part of the way once
//      they are done. It pays for standing ready with money while others are forced out. It needs no speed: the order is there before the fall.
//      Rounds 6 and 7 lost to the cost of market orders on both sides. Here the way in is a resting order, which costs a fifth.
//
// Where the numbers come from
//      1. Binance's spot market from November 2017 to August 2019, before either of our periods: every distance from 4% to 15% and every holding
//         time from 1 to 12 hours made money after costs, 347 bp a fill for the pair used here (138 fills, t 2.2), nearly all of it in the first half.
//      2. A Korean study of undisclosed deep orders on the same contracts (AlgoLab, 2026-12-17): 5,770 fills, net per fill 3.2, 4.5, 1.5, 3.4, 3.8, 0.6 and
//         0.8% in 2020 to 2026. 10% was taken because it gives about as many fills a year as that study had.
//      Their years cover both of our periods. So a pass confirms their claim with our own code and prices. It isn't fresh evidence.
//
// Which      at 00:00 UTC the 50 busiest coin contracts of the last 30 days, at least 30 days old and $20 million a day, dead ones included
// Order      at the start of every hour one buy order a coin, 10% below the last price of the hour before, for a fiftieth of the money; taken away
//            when the hour ends. None while the coin is held, none after an hour without trades. No borrowing: 50 fills are the whole account
// Filled     only when the price went at least 0.1% below the order. The price paid is the order's, never better
// Comes out  at the first trade of the fifth hour after: held between four and five hours. Funding is paid. A coin that is halted then is held until it
//            trades again, one that never does is worth its last price
// Cost       0.02% in (resting order). Out with a market order: 0.10% for coins above $100 million a day, otherwise 0.15%, fee and slipping
// One bet    a whole day of the whole book, days without a fill count as zero. A coin bought after 19:00 is sold up to four hours into the next day;
//            its result belongs to the day it was bought. The judge resamples two weeks at a time
//
// First period 2020 to 2023, second 2024 to 2 September 2026.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { PERIODS } from '../core/sealed.js';
import { Panel, HOUR } from './panel.js';

export const RULE = Object.freeze({ below: 0.10, through: 0.001, hold: 5, places: 50, volume: 2e7, age: 720, in: 0.0002, out: [0.0010, 0.0015], busy: 1e8 });
const D = 24 * HOUR, FEWEST = 10;

/**
 * One coin for `hours` hours from index `a`. Each order uses only the hour before it. `free` is the first hour without a holding.
 * → { fills: [{ i, b, ret }], free }: the hours of the fill and of the sale, and what a dollar earned, funding included, before costs.
 */
export function dips(c, a, rule = RULE, hours = 24, free = 0) {
  const fills = [];
  for (let i = Math.max(a, 1, free); i < Math.min(a + hours, c.n); i++) {
    const order = c.c[i - 1] * (1 - rule.below);
    if (!(c.trades[i - 1] > 0) || !(c.l[i] < order * (1 - rule.through))) continue;
    let b = i + rule.hold;
    while (b < c.n && !(c.trades[b] > 0 && c.o[b] > 0)) b++;                            // halted: held until it trades again
    let exit = b < c.n ? c.o[b] : NaN;
    for (let j = Math.min(b, c.n) - 1; !(exit > 0) && j >= i; j--) exit = c.c[j];         // it never does: the last price
    b = Math.min(b, c.n);
    fills.push({ i, b, ret: exit / order - 1 - (c.bill ? (c.bill[b] - c.bill[i]) / order : 0) });
    free = b;
    i = b - 1;
  }
  return { fills, free };
}

/** The coins that get orders today: { sym: cost of a round trip }. */
export function choose(view, rule = RULE) {
  const able = [];
  for (const c of view.live(rule.age)) {
    const adv = view.sum(c, 'qv', 720) / 30;
    if (adv >= rule.volume && view.fundingAge(c) <= 24) able.push({ sym: c.sym, adv });
  }
  return Object.fromEntries(able.sort((x, y) => y.adv - x.adv || (x.sym < y.sym ? -1 : 1)).slice(0, rule.places).map(x => [x.sym, rule.in + (x.adv >= rule.busy ? rule.out[0] : rule.out[1])]));
}

const make = (world) => {
  const seen = new Map(), at = (t) => { if (!seen.has(t)) seen.set(t, choose(world.at(t))); return seen.get(t); };
  return (view) => { const now = at(view.now); return Object.keys(now).length >= FEWEST ? [{ key: 'BOOK', side: 1, now, before: at(view.now - D) }] : []; };
};

/** The whole book over one day: a fiftieth on every fill. `before` is yesterday's list: what it still holds at midnight gets no order. */
export function day(world, t, { now, before = {} }, rule = RULE) {
  const zero = world.until / HOUR - Math.max(...world.coins.map(x => x.first + x.n)), fills = [];
  let ret = 0, cost = 0;
  for (const [sym, fee] of Object.entries(now)) {
    const c = world.byName.get(sym), a = t / HOUR - zero - c.first, free = sym in before ? dips(c, a - 24, rule).free : 0;
    for (const x of dips(c, a, rule, 24, free).fills) { ret += x.ret / rule.places; cost += fee / rule.places; fills.push({ sym, fee, ...x }); }
  }
  return { ret, cost, fills };
}

let panel = null;
export function load() {
  const world = (panel ??= Panel.load()), lasts = new Set(Object.values(PERIODS.crypto).map(p => p[1] - D)), times = [];
  for (let t = Date.UTC(2019, 9, 1); t + 2 * D < world.until && t + 2 * D < world.sealedFrom; t += D) if (!lasts.has(t)) times.push(t);
  return { world, times, make, datesKnown: 'every midnight UTC', outcome: (t, bet) => { const { ret, cost } = day(world, t, bet); return { ret, cost, end: t + D }; } };
}

export const theories = [
  { id: 'T29', round: 16, title: 'Resting buy orders 10% below the price on the 50 busiest coins, sold five hours later', market: 'crypto', block: 14,
    files: rulesOf(['lab/crypto/dips.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js', 'lab/core/learn.js']), load },
];
