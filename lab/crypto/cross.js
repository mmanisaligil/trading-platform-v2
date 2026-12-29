// ══════════════════════════════════════════════════════════════════
// CRYPTO ROUND 2 · RANKING ALL COINS
//
// Every coin contract that traded on Binance at that moment, dead ones included.
// Each rule makes one book: half the money long, half short, equal weights. The bet
// that is judged is the whole book, so coins that move together count once.
//
// Common rules
//   Universe   90 days old, traded in the last 24 hours, funding on record, at least $5 million a day over
//              the last 30 days; at least 20 such coins, otherwise no book.
//   Timing     decide at 00:00 UTC, trade at 01:00 UTC, hold until the next book's 01:00.
//              Prices end on 2026-08-31, so the last book is the last one that closes by then.
//   Cost       on every trade: 8 bp a side when the coin trades $100 million a day, otherwise
//              12 bp. What is traded is the gap between the old holding, after its price moves,
//              and the new weight. Real funding. A coin that dies leaves at its last price.
//   Weekly books start on Mondays. "Fifth" means the top or bottom 20% of the ranking.
//
// T7   Low premium long, high premium short (average of the last 7 days, contract against
//      index). Reason: crowded buyers overpay and then pay funding. Weekly, fifths.
// T8   Losers of weeks 2 to 9 long, winners short, among the more volatile half of the 70
//      largest coins. Reason: insiders and late buyers sell into rallies. Weekly, fifths.
// T9   Reversal after quiet trading. Yesterday's losers long and winners short, only the third
//      of them with the least unusual volume. Reason: a move without volume is a price paid for
//      speed, not news. Daily, thirds.
// T10  Calm coins long, wild coins short (daily moves over 30 days). Reason: buyers overpay
//      for lottery tickets. Weekly, fifths.
// T11  A model weighs 14 facts about each coin: the average ranking of a logistic regression
//      and boosted trees, refitted every quarter on all earlier weeks, first after one year.
//      It predicts whether a coin beats the middle coin next week. Weekly, fifths.
//
// Round 3
// T12  Trend in the 30 largest coins, each on its own: long after a rise over 28 days, short
//      after a fall. Weights by calmness (1 ÷ daily volatility over 30 days), all sizes add up
//      to 1. Reason: money follows moves slowly. Weekly. Unlike the books above it may be all
//      long or all short, so it must also beat holding the same 30 coins.
// ══════════════════════════════════════════════════════════════════

import { fitLogistic, fitTrees } from '../core/learn.js';
import { PERIODS } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { Panel, HOUR } from './panel.js';

const DAY = 24 * HOUR, WEEK = 7 * DAY, D = 24, W = 168;
const START = Date.UTC(2020, 0, 6);                        // a Monday

let panel = null;
const thePanel = () => (panel ??= Panel.load());

/** Coins that may be traded now, with their daily volume. */
export function universe(view) {
  const out = [];
  for (const c of view.live(90 * D)) {
    if (!(view.sum(c, 'qv', D) > 0) || view.fundingAge(c) > 24) continue;
    const adv = view.sum(c, 'qv', 30 * D) / 30;
    if (adv >= 5e6) out.push({ c, adv });
  }
  return out.length >= 20 ? out : [];
}

/** Longs from the top of the ranking, shorts from the bottom, half the money each. rows: [{ c, adv, score }] */
export function book(rows, share) {
  const r = rows.filter(x => Number.isFinite(x.score)).sort((a, b) => b.score - a.score || (a.c.sym < b.c.sym ? -1 : 1)), k = Math.floor(r.length * share);
  if (k < 3) return null;
  const w = {};
  for (const x of r.slice(0, k)) w[x.c.sym] = { w: 0.5 / k, fee: x.adv >= 1e8 ? 0.0008 : 0.0012 };
  for (const x of r.slice(-k)) w[x.c.sym] = { w: -0.5 / k, fee: x.adv >= 1e8 ? 0.0008 : 0.0012 };
  return w;
}

/** Turns a weighting rule into a theory's load(): one bet per date, costs on the change of weights. */
export function asBook(rule, step, benchmark = null) {
  return () => {
    const world = thePanel(), times = [];
    for (let t = START; t + step + HOUR < world.until; t += step) times.push(t);
    const make = (w) => {
      const weights = rule(w), memo = new Map(), at = (t) => { if (!memo.has(t)) memo.set(t, t < START ? null : weights(w.at(t))); return memo.get(t); };
      return (view) => { const now = at(view.now), before = at(view.now - step); return now || before ? [{ key: 'BOOK', side: 1, now: now ?? {}, before: before ?? {} }] : []; };
    };
    const outcome = (t, { now, before }) => {
      const run = (weights, from) => {                     // what a book really held, and what each holding became
        const rows = Object.entries(weights).map(([sym, x]) => ({ sym, ...x, r: world.held(sym, from, from + step) })).filter(x => x.r !== null);
        return { rows, ret: rows.reduce((s, x) => s + x.w * x.r, 0) };
      };
      const next = run(now, t + HOUR), last = run(before, t + HOUR - step), { ret } = next;
      const old = new Map(last.rows.map(x => [x.sym, { fee: x.fee, w: x.w * (1 + x.r) / (1 + last.ret) }])), target = new Map(next.rows.map(x => [x.sym, x]));
      let cost = 0;
      for (const sym of new Set([...old.keys(), ...target.keys()])) cost += Math.abs((target.get(sym)?.w ?? 0) - (old.get(sym)?.w ?? 0)) * (target.get(sym) ?? old.get(sym)).fee;
      const base = benchmark ? run(benchmark(world.at(t)), t + HOUR).ret : undefined;
      return { ret, cost, start: t + HOUR, end: t + HOUR + step, ...(benchmark ? { base } : {}) };
    };
    return { world, times, make, outcome };
  };
}

const premium = () => (view) => book(universe(view).map(x => ({ ...x, score: -view.premium(x.c, W) })), 0.2);

const slowReversal = () => (view) => {
  const big = universe(view).map(x => ({ ...x, size: view.sum(x.c, 'qv', 90 * D) })).sort((a, b) => b.size - a.size).slice(0, 70)
    .filter(x => view.age(x.c) >= 15 * W).map(x => {
      const r = Array.from({ length: 13 }, (_, i) => view.move(x.c, W, (i + 1) * W)), m = r.reduce((a, b) => a + b, 0) / 13;
      return { ...x, wild: Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / 12), score: -view.move(x.c, 8 * W, W) };
    }).filter(x => Number.isFinite(x.wild));
  return book(big.sort((a, b) => b.wild - a.wild).slice(0, Math.floor(big.length / 2)), 0.2);
};

const quietReversal = () => (view) => {
  const rows = universe(view).map(x => {
    const q = Array.from({ length: 30 }, (_, i) => view.sum(x.c, 'qv', D, (i + 1) * D)), l = q.map(Math.log), m = l.reduce((a, b) => a + b, 0) / 30;
    const sd = Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / 29);
    return { ...x, r: view.move(x.c, D), odd: Math.log(view.sum(x.c, 'qv', D) / (q.reduce((a, b) => a + b, 0) / 30)) / sd };
  }).filter(x => Number.isFinite(x.r) && Number.isFinite(x.odd)).sort((a, b) => a.r - b.r);
  const third = Math.floor(rows.length / 3), k = Math.floor(third / 3);
  if (k < 2) return null;
  const quiet = (part) => part.sort((a, b) => a.odd - b.odd).slice(0, k), w = {};
  for (const x of quiet(rows.slice(0, third))) w[x.c.sym] = { w: 0.5 / k, fee: x.adv >= 1e8 ? 0.0008 : 0.0012 };
  for (const x of quiet(rows.slice(-third))) w[x.c.sym] = { w: -0.5 / k, fee: x.adv >= 1e8 ? 0.0008 : 0.0012 };
  return w;
};

const calm = () => (view) => book(universe(view).map(x => ({ ...x, score: -view.vol(x.c, 30 * D) })), 0.2);

/** Ranks from −0.5 to 0.5; equal values share the middle of their places. */
function ranks(v) {
  const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), out = new Array(v.length).fill(0), n = v.length - 1;
  for (let i = 0; i <= n;) {
    let j = i;
    while (j < n && o[j + 1][0] === o[i][0]) j++;
    for (let k = i; k <= j; k++) out[o[k][1]] = n ? (i + j) / 2 / n - 0.5 : 0;
    i = j + 1;
  }
  return out;
}

/** Fourteen facts about each coin, as ranks between −0.5 and 0.5 among the coins of that moment. */
export function facts(view) {
  const rows = universe(view).map(x => {
    const { c } = x, q7 = view.sum(c, 'qv', W), q30 = view.sum(c, 'qv', 30 * D);
    let top = -Infinity;
    for (let d = 0; d < 30; d++) top = Math.max(top, view.move(c, D, d * D));
    return { ...x, f: [
      view.move(c, D), view.move(c, W), view.move(c, 4 * W), view.move(c, 8 * W, W), view.vol(c, 30 * D), top,
      view.funding(c, W), view.premium(c, W), x.adv, q7 / 7 / (q30 / 30), view.sum(c, 'tb', W) / q7, view.age(c),
      Math.abs(view.move(c, W)) / q7, view.price(c) / Math.max(...Array.from({ length: 13 }, (_, i) => view.price(c, i * W)).filter(p => p > 0)),
    ] };
  }).filter(x => x.f.every(Number.isFinite));
  const cols = Array.from({ length: 14 }, (_, j) => ranks(rows.map(x => x.f[j])));
  return rows.map((x, i) => ({ ...x, f: cols.map(c => c[i]) }));
}

const model = (world) => {
  const seen = new Map(), fits = new Map(), at = (t) => { if (!seen.has(t)) seen.set(t, facts(world.at(t))); return seen.get(t); };
  const fitFor = (now) => {
    const d = new Date(now), start = Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1);
    if (fits.has(start)) return fits.get(start);
    const X = [], y = [];
    let weeks = 0;
    for (let t = START; t + WEEK + HOUR <= start; t += WEEK) {
      const rows = at(t).map(x => ({ f: x.f, r: world.held(x.c.sym, t + HOUR, t + HOUR + WEEK) })).filter(x => x.r !== null);
      if (!rows.length) continue;
      weeks++;
      const mid = rows.map(x => x.r).sort((a, b) => a - b)[rows.length >> 1];
      for (const x of rows) { X.push(x.f); y.push(x.r > mid ? 1 : 0); }
    }
    const m = weeks >= 52 ? [fitLogistic(X, y), fitTrees(X, y)] : null;
    fits.set(start, m);
    return m;
  };
  return (view) => {
    const m = fitFor(view.now);
    if (!m) return null;
    const rows = at(view.now), [a, b] = m.map(predict => ranks(rows.map(x => predict(x.f))));
    return book(rows.map((x, i) => ({ ...x, score: a[i] + b[i] })), 0.2);
  };
};

const largest = (view) => universe(view).sort((a, b) => b.adv - a.adv).slice(0, 30).map(x => ({ ...x, calm: 1 / view.vol(x.c, 30 * D), up: Math.sign(view.move(x.c, 28 * D)) })).filter(x => Number.isFinite(x.calm) && Number.isFinite(x.up));
const sized = (rows, side) => {
  const total = rows.reduce((s, x) => s + x.calm, 0);
  return Object.fromEntries(rows.map(x => [x.c.sym, { w: side(x) * x.calm / total, fee: x.adv >= 1e8 ? 0.0008 : 0.0012 }]));
};
const trend = () => (view) => { const rows = largest(view); return rows.length ? sized(rows, x => x.up) : null; };
const hold = (view) => sized(largest(view), () => 1);

const base = { round: 2, market: 'crypto', periods: PERIODS.crypto, files: rulesOf(['lab/crypto/cross.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js', 'lab/core/learn.js']) };
export const theories = [
  { ...base, id: 'T7', title: 'All coins, weekly: low premium long, high premium short', block: 4, load: asBook(premium, WEEK) },
  { ...base, id: 'T8', title: 'Volatile large coins, weekly: eight-week losers long, winners short', block: 8, load: asBook(slowReversal, WEEK) },
  { ...base, id: 'T9', title: 'All coins, daily: reversal of moves on unusually low volume', block: 10, load: asBook(quietReversal, DAY) },
  { ...base, id: 'T10', title: 'All coins, weekly: calm coins long, wild coins short', block: 8, load: asBook(calm, WEEK) },
  { ...base, id: 'T11', title: 'All coins, weekly: model on 14 facts', block: 4, load: asBook(model, WEEK) },
  { ...base, id: 'T12', round: 3, title: 'Thirty largest coins, weekly: each follows its own 28-day trend, must beat holding them', block: 8, load: asBook(trend, WEEK, hold) },
];
