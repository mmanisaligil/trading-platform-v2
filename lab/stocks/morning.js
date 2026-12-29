// ══════════════════════════════════════════════════════════════════
// STOCKS 3 · RANKING STOCKS AT TEN IN THE MORNING
//
// T13  Reason: hurried traders push single stocks too far, and different people trade at
//      night and by day, so the gap, the first half hour and the last weeks say something
//      about the rest of the day. T1 found such a trace with four inputs and no morning data.
//
// Universe   the 500 stocks with the most dollar volume over 60 sessions, dead ones included;
//            those with fewer than 64 full sessions are left out. Shortened sessions are skipped.
// Clock      decide at 10:00 New York time with the bars closed by then; trade at the first
//            price after 10:05; leave at the closing price. Never overnight. To trade this for
//            real needs live prices of all exchanges; the free Alpaca feed is 15 minutes late.
// Inputs     nineteen, as ranks among that day's stocks (see INPUTS)
// Model      ridge regression and boosted trees, ranks averaged; refitted each quarter on the
//            last 756 sessions, first after 504. Target: return beyond the day's average, cut
//            at ±8% for learning only.
// Book       five groups of market sensitivity, four best long and four worst short in each:
//            20 names a side, equal money, sizes add up to 1.
// Cost       10 bp for a round trip. An ordinary US broker costs about 2 to 10 bp in such
//            stocks; stock contracts at a crypto exchange 10 to 16.
// A stock without a trade between 10:05 and 10:10 is not bought and costs nothing. One that was
// bought and has no closing price leaves at its last morning price and pays the cost.
// The judge resamples a quarter's length (63 sessions) at a time, because each model lives for a quarter.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { Mornings, OPEN, CLOSE, VOLUME, FIRST, LAST } from './mornings.js';
import { balanced, describe, example, fitBoth, memo, peerMean, peersOf, quarterOf, ranks, spread, sum } from './model.js';

const COST = 0.0010, TOP = 500, NEED = 64, TRAIN = 756, FIRST_FIT = 504, HALF_HOUR = 1_800_000, MIN5 = 300_000;

export const INPUTS = [
  'yesterday’s return ÷ its 20-day spread', 'yesterday beyond peers', 'own movement, 5 days', 'own movement, 20 days', 'spread of 63 daily returns',
  'before the opening ÷ yesterday’s close', 'opening gap', 'first half hour', 'first half hour beyond peers', 'first half hour’s volume ÷ its average on the last 14 days (at least 10)',
  'first half hour when that volume is above average', 'yesterday from 10:05 to the close', 'day part, 21 days', 'night part, 21 days', 'peers’ day part, 21 days',
  'peers’ night part, 21 days', 'market sensitivity × market so far', 'market sensitivity', 'yesterday’s volume ÷ its 20-day average',
];

/** One decision date: the stocks, their inputs as ranks and their beta. `peers` were fixed at the start of the month. */
export function factsAt(world, i, peersAt) {
  const day = world.panel.days[i], view = world.at(day.open + HALF_HOUR), rows = describe(view, view.names.slice(0, TOP), NEED), peers = peersAt(i);
  if (!rows.length || !peers) return null;
  for (const x of rows) {
    const { name } = x, last = name.close[view.known - 1], p = (j, f) => view.bar(name, j, f);
    x.open = p(FIRST, OPEN);
    let before = NaN, now = NaN, volume = 0;
    for (let j = 0; j < FIRST; j++) if (p(j, CLOSE) > 0) before = p(j, CLOSE);
    for (let j = FIRST; j <= LAST; j++) if (p(j, CLOSE) > 0) { now = p(j, CLOSE); volume += p(j, VOLUME); }
    x.gap = Math.log(x.open / last); x.before = Math.log(before / last); x.first = Math.log(now / x.open); x.soFar = Math.log(now / last);
    let past = 0, days = 0;
    for (let b = 1; b <= 14; b++) { const v = world.firstVolume(i - b, name.sym); if (v > 0) { past += v; days++; } }
    x.busy = days >= 10 ? Math.log(volume / (past / days)) : NaN;
    x.yesterday = Math.log(last / world.entry(i - 1, name.sym));
    x.r1 = x.r.at(-1); x.day21 = sum(x.day.slice(-21)); x.night21 = sum(x.night.slice(-21));
  }
  const by = (k) => new Map(rows.map(x => [x.name.sym, x[k]])), first = by('first'), r1 = by('r1'), day21 = by('day21'), night21 = by('night21');
  const moved = rows.map(x => x.soFar).filter(Number.isFinite), market = sum(moved) / moved.length;
  const raw = rows.map(x => {
    const s = x.name.sym, v = view.tail(x.name, 'v', 21);
    return [
      x.r1 / spread(x.r.slice(-21, -1)), x.r1 - peerMean(peers, s, r1), sum(x.own.slice(-5)), sum(x.own.slice(-20)), spread(x.r.slice(-63)),
      x.before, x.gap, x.first, x.first - peerMean(peers, s, first), x.busy, x.busy > 0 ? x.first : 0, x.yesterday, x.day21, x.night21,
      peerMean(peers, s, day21), peerMean(peers, s, night21), x.beta * market, x.beta, v ? Math.log(v[20] / (sum(v.subarray(0, 20)) / 20)) : NaN,
    ];
  });
  // a stock that has not opened or traded by ten can't be judged
  const ok = rows.map((x, q) => q).filter(q => Number.isFinite(rows[q].first));
  return { syms: ok.map(q => rows[q].name.sym), beta: ok.map(q => rows[q].beta), x: INPUTS.map((_, j) => ranks(ok.map(q => raw[q][j]))) };
}

const make = (world) => {
  const { days } = world.panel, at = new Map(days.map((d, i) => [d.open + HALF_HOUR, i])), full = (i) => days[i].close - days[i].open === 6.5 * 36e5;
  const monthStart = memo(key => days.findIndex(d => d.date.startsWith(key)));
  const peersOn = memo(i => { const v = world.panel.at(days[i].open), rows = describe(v, v.liquid(TOP), NEED); return rows.length ? peersOf(rows) : null; });
  const facts = memo(i => (world.days[i] && i >= NEED && full(i) ? factsAt(world, i, k => peersOn(monthStart(days[k].date.slice(0, 7)))) : null));
  const model = memo(start => {
    const known = [];
    for (let i = 0; i < days.length && days[i].close < start; i++) if (facts(i)) known.push(i);
    if (known.length < FIRST_FIT) return null;
    return fitBoth(known.slice(-TRAIN).map(i => { const f = facts(i); return example(f.x, f.syms.map(s => world.dayReturn(i, s)), 0.08); }));
  });
  return (view) => {
    const i = at.get(view.now), f = i === undefined ? null : facts(i), m = f && model(quarterOf(view.now));
    if (!m) return [];
    const score = m(f.x, f.syms.length), w = balanced(f.syms.map((sym, q) => ({ sym, beta: f.beta[q], score: score[q] })), 4);
    return w ? [{ key: 'BOOK', side: 1, w }] : [];
  };
};

let world = null;
export const theMornings = () => (world ??= Mornings.load());

/** What the book returned from 10:05 to the close, on the money of the whole book. */
export function outcomeOf(w) {
  const at = new Map(w.panel.days.map((d, i) => [d.open + HALF_HOUR, i]));
  return (t, bet) => {
    const i = at.get(t), d = w.panel.days[i];
    let ret = 0, traded = 0;
    for (const [sym, size] of Object.entries(bet.w)) { const r = w.dayReturn(i, sym); if (Number.isFinite(r)) { ret += size * r; traded += Math.abs(size); } }
    return traded ? { ret, cost: COST * traded, start: d.open + HALF_HOUR + MIN5, end: d.close } : null;
  };
}

export const load = () => { const w = theMornings(); return { world: w, times: w.panel.days.filter((d, i) => w.days[i]).map(d => d.open + HALF_HOUR), make, outcome: outcomeOf(w) }; };

export const theories = [
  { id: 'T13', round: 3, title: 'Stocks ranked at 10:00 by a model on 19 inputs, held from 10:05 to the close, 20 long and 20 short', market: 'stocks', block: 63,
    files: rulesOf(['lab/stocks/morning.js', 'lab/stocks/mornings.js', 'lab/stocks/model.js', 'lab/stocks/panel.js', 'lab/stocks/not-stocks.js']), load },
];
