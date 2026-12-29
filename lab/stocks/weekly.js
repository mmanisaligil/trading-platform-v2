// ══════════════════════════════════════════════════════════════════
// STOCKS 3 · RANKING STOCKS FOR A WEEK
//
// T14  Reason: the same own shocks, peers and night-against-day habits as in T13, plus the
//      slower facts with long published records. Held for five sessions, so one round trip
//      is paid once for five days of movement instead of every day.
//
// Universe   the 1,000 stocks with the most dollar volume over 60 sessions, dead ones included;
//            those with fewer than 253 full sessions are left out.
// Clock      decide ten minutes before the opening of every fifth session, from closed
//            sessions only; trade at the opening price; hold to the opening five sessions later.
//            A stock that is halted then leaves at its next opening within 20 sessions. One that
//            never trades again leaves at its last price; if it had lost half its value in 60
//            sessions it went bankrupt rather than being bought, and a long position loses everything.
//            A model learns from a halted stock only what was known when the model was fitted.
// Inputs     twenty-one, as ranks among that date's stocks (see INPUTS)
// Model      ridge regression and boosted trees, ranks averaged; refitted each quarter on all
//            earlier dates, first after 104. Target: return beyond the date's average, cut at
//            ±20% for learning only.
// Book       five groups of market sensitivity, ten best long and ten worst short in each:
//            50 names a side, equal money.
// Cost       5 bp on every dollar traded (10 for a round trip), on the gap between the old
//            holding, after its price moves, and the new weight; 1% a year for borrowing.
// The judge resamples a quarter's length (13 weeks) at a time, because each model lives for a quarter.
//
// This one holds overnight. The user's rule for real stock trades is intraday only, so a
// pass would need that rule to change.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { StockPanel } from './panel.js';
import { balanced, describe, example, fitBoth, memo, peerMean, peersOf, quarterOf, ranks, spread, sum } from './model.js';

const SIDE = 0.0005, BORROW = 0.01 / 52, TOP = 1000, NEED = 253, STEP = 5, FIRST_FIT = 104, BEFORE = 600_000;

export const INPUTS = [
  'yesterday’s return ÷ its 20-day spread', 'own movement, 5 days', 'own movement, 21 days', '5 days beyond peers', 'months 2 to 12', 'months 2 to 6',
  'price ÷ highest close of a year', 'spread of 21 daily returns', 'spread of 252 daily returns', 'spread of own movement, 60 days', 'market sensitivity',
  'best day of 21', 'day part, 21 days', 'night part, 21 days', 'peers, 21 days', 'peers, 5 days', 'peers’ night part, 21 days',
  'volume of 5 days ÷ 60 days', 'dollar volume', 'movement of 21 days per dollar traded in 60', 'the same month a year ago',
];

export function factsAt(view, peers) {
  const rows = describe(view, view.liquid(TOP), NEED), i = view.known - 1;
  if (!rows.length || !peers) return null;
  for (const x of rows) { x.r5 = sum(x.r.slice(-5)); x.r21 = sum(x.r.slice(-21)); x.day21 = sum(x.day.slice(-21)); x.night21 = sum(x.night.slice(-21)); }
  const by = (k) => new Map(rows.map(x => [x.name.sym, x[k]])), r5 = by('r5'), r21 = by('r21'), night21 = by('night21');
  const raw = rows.map(x => {
    const { name, r } = x, s = name.sym, c = view.tail(name, 'c', NEED), v = view.tail(name, 'v', 60), dv = name.dv[i];
    let push = 0;
    for (let k = r.length - 21; k < r.length; k++) push += Math.abs(r[k]);
    return [
      r.at(-1) / spread(r.slice(-21, -1)), sum(x.own.slice(-5)), sum(x.own.slice(-21)), x.r5 - peerMean(peers, s, r5), sum(r.slice(-252, -21)), sum(r.slice(-126, -21)),
      c[NEED - 1] / Math.max(...c), spread(r.slice(-21)), spread(r), spread(x.own.slice(-60)), x.beta,
      Math.max(...r.slice(-21)), x.day21, x.night21, peerMean(peers, s, r21), peerMean(peers, s, r5), peerMean(peers, s, night21),
      v ? Math.log(sum(v.subarray(55)) / 5 / (sum(v) / 60)) : NaN, dv, push / dv, sum(r.slice(0, 21)),
    ];
  });
  return { syms: rows.map(x => x.name.sym), beta: rows.map(x => x.beta), x: INPUTS.map((_, j) => ranks(raw.map(q => q[j]))) };
}

/** Open to open over `step` sessions from i, as the header says; null when it never opened. No session after `until` is read. */
export function held(panel, i, sym, long = false, step = STEP, until = Infinity) {
  const n = panel.byName.get(sym), from = n.o[i], last = Math.min(i + step + 20, n.o.length - 1, until);
  if (!(from > 0)) return null;
  for (let k = i + step; k <= last; k++) if (n.o[k] > 0) return n.o[k] / from - 1;
  for (let k = i + step - 1; k >= i; k--) if (n.c[k] > 0) return long && n.c[k] < 0.5 * n.c[Math.max(0, k - 60)] ? -1 : n.c[k] / from - 1;
  return null;
}

const make = (panel) => {
  const { days } = panel, at = new Map(days.map((d, i) => [d.open - BEFORE, i])), view = (i) => panel.at(days[i].open - BEFORE);
  const peersOn = memo(block => { const v = view(block * 20), rows = describe(v, v.liquid(TOP), 64); return rows.length ? peersOf(rows) : null; });    // renewed every 20 sessions
  const facts = memo(i => (i >= NEED ? factsAt(view(i), peersOn(Math.floor(i / 20))) : null));
  const model = memo(start => {
    const past = [], until = days.findLastIndex(d => d.open < start);
    for (let i = 0; i + STEP < days.length && days[i + STEP].open < start; i += STEP) {
      const f = facts(i);
      if (f) past.push(example(f.x, f.syms.map(s => held(panel, i, s, false, STEP, until) ?? NaN), 0.2));
    }
    return past.length >= FIRST_FIT ? fitBoth(past) : null;
  });
  const book = memo(i => {
    const f = i >= 0 ? facts(i) : null, m = f && model(quarterOf(days[i].open));
    if (!m) return null;
    const score = m(f.x, f.syms.length);
    return balanced(f.syms.map((sym, q) => ({ sym, beta: f.beta[q], score: score[q] })), 10);
  });
  return (v) => { const i = at.get(v.now), now = book(i), before = book(i - STEP); return now || before ? [{ key: 'BOOK', side: 1, now: now ?? {}, before: before ?? {} }] : []; };
};

let panel = null;
export function load() {
  const p = (panel ??= StockPanel.load({ top: TOP })), index = new Map(p.days.map((d, i) => [d.open - BEFORE, i])), times = [];
  for (let i = 0; i + STEP < p.days.length; i += STEP) times.push(p.days[i].open - BEFORE);
  const outcome = (t, bet) => {
    const i = index.get(t);
    const run = (weights, k) => {
      const rows = Object.entries(weights).map(([sym, w]) => ({ sym, w, r: held(p, k, sym, w > 0) })).filter(x => x.r !== null);
      return { rows, ret: sum(rows.map(x => x.w * x.r)) };
    };
    const next = run(bet.now, i), last = run(bet.before, i - STEP);
    const old = new Map(last.rows.map(x => [x.sym, x.w * (1 + x.r) / (1 + last.ret)])), target = new Map(next.rows.map(x => [x.sym, x.w]));
    let traded = 0, short = 0;
    for (const sym of new Set([...old.keys(), ...target.keys()])) traded += Math.abs((target.get(sym) ?? 0) - (old.get(sym) ?? 0));
    for (const w of target.values()) if (w < 0) short -= w;
    return { ret: next.ret, cost: SIDE * traded + BORROW * short, start: p.days[i].open, end: p.days[i + STEP].open };
  };
  return { world: p, times, make, outcome };
}

export const theories = [
  { id: 'T14', round: 3, title: 'Stocks ranked for five sessions by a model on 21 inputs, 50 long and 50 short', market: 'stocks', block: 13,
    files: rulesOf(['lab/stocks/weekly.js', 'lab/stocks/model.js', 'lab/stocks/panel.js', 'lab/stocks/not-stocks.js']), load },
];
