// ══════════════════════════════════════════════════════════════════
// STOCKS 11 · CLOSED-END FUNDS THAT FELL BEHIND THEIR OWN KIND
//
// PREPARED, NEVER LOCKED, NO RESULT WAS LOOKED AT (2026-12-30). At the published speed it earns about 1 bp a week after costs and
// the hedge, against an error of 3, so a test would have had almost no chance. Kept because the panel and the counting are done.
//
//      Reason: a closed-end fund trades away from the value of what it holds, and nobody can turn its shares into that value, so
//      the gap moves with the mood of its small holders. Funds of one kind hold nearly the same things. When one falls behind the
//      others, most of the difference is a wider discount, and discounts come back slowly: about 8.6% of the way a month (Patro,
//      Piccotti and Wu 2017, 377 funds from 1984 to 2011: 14.9% a year for the cheapest against the dearest fifth, before costs;
//      navspread.com for 2016 to 2026: the cheapest fifth 0.5 points ahead after three months, before costs). Large firms stay away:
//      a fund trades about half a million dollars a day.
//
// Which      funds of closed-funds-list.js with 253 sessions of prices and at least $300,000 traded on the middle day of the last 60
// Peers      the ten funds whose weekly returns went most together with the fund's own over the last 52 weeks
// Lag        the fund's return less the average of its peers, week by week over the last 52 weeks, and older weeks count less:
//            2% less for every week, which is the published speed. The last session is left out, so a single odd closing price can't
//            choose a fund
// Book       bought when its lag is among the worst fifth of that day, sold when it is no longer in the worse half. Equal money
// Hedge      the same money short in funds that hold closed-end funds: XMPT for the part of the book that moves with municipal
//            bonds, PCEF for the rest. A fund counts as municipal when its weekly returns went more with XMPT than with PCEF
// Clock      decided ten minutes before the close of every fifth session from closed sessions only, traded at that close
// Cost       on every dollar traded: half the usual quoted spread (0.10% above $1 million a day, 0.16% above $500,000, 0.23% below;
//            0.15% for the hedge), 0.05% for slipping, 0.10% commission ($1 on $1,000). 1.5% a year for borrowing the hedge
// Must beat  all the funds that could have been chosen, in equal parts, hedged and charged in the same way
//
// First period 2016 to 2021 (the first book is from 2017), second 2022 to 2024. The judge resamples 13 weeks at a time.
// Holds overnight and for weeks. The user's rule for real stock trades is intraday only, so a pass would need that rule to change.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';
import { usCalendar } from '../macro/sessions.js';
import { CLOSED_FUNDS } from './closed-funds-list.js';

export const RULE = Object.freeze({ need: 263, dollars: 3e5, peers: 10, weeks: 52, fade: Math.exp(-0.086 * 12 / 52), buy: 0.2, keep: 0.5, step: 5, before: 600_000 });
export const COST = Object.freeze({ slip: 0.0005, commission: 0.001, hedge: 0.0015, borrow: 0.015 / 52, spread: (d) => (d >= 1e6 ? 0.001 : d >= 5e5 ? 0.0016 : 0.0023) });
export const HEDGES = ['XMPT', 'PCEF'];
const DAY = (t) => new Date(t + 12 * 36e5).toISOString().slice(0, 10), W = RULE.step;
const floats = (file) => { const b = fs.readFileSync(file); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

/** Daily closes (adjusted for dividends) and dollars traded (not adjusted). A session is known at its close. */
export class FundPanel {
  constructor(days, names) { this.sealedFrom = SEALED.stocks; this.days = days; this.names = names; this.byName = new Map(names.map(n => [n.sym, n])); }

  static load() {
    const days = usCalendar(), at = new Map(days.map((d, i) => [d.date, i])), D = days.length;
    return new FundPanel(days, [...CLOSED_FUNDS, ...HEDGES].map(sym => {
      const n = { sym, hedge: HEDGES.includes(sym), c: new Float64Array(D).fill(NaN), d: new Float64Array(D) }, a = floats(`data/equity/daily/${sym}.bin`);
      for (let r = 0; r < a.length; r += 6) { const i = at.get(DAY(a[r])); if (i !== undefined) n.c[i] = a[r + 4]; }
      if (!n.hedge) { const p = floats(`data/equity/closed/${sym}.bin`); for (let r = 0; r < p.length; r += 3) { const i = at.get(DAY(p[r])); if (i !== undefined) n.d[i] = p[r + 1] * p[r + 2]; } }
      return n;
    }));
  }

  at(now) {
    if (!(now < this.sealedFrom)) throw new Error('asked for a moment inside the sealed period');
    let lo = 0, hi = this.days.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.days[mid].close <= now) lo = mid + 1; else hi = mid; }
    const known = lo;                                      // sessions 0 … known − 1 have closed
    return Object.freeze({ now, known, names: this.names.map(n => ({ sym: n.sym, hedge: n.hedge, c: n.c.subarray(0, known), d: n.d.subarray(0, known) })) });
  }

  withFutureChanged(cut, change) {
    const from = this.days.findIndex(d => d.close > cut), D = this.days.length;
    return new FundPanel(this.days, this.names.map(n => {
      const c = n.c.slice(), d = n.d.slice();
      for (let i = from; i >= 0 && i < D; i++) { const r = change({ c: c[i], d: d[i] }); c[i] = r.c; d[i] = r.d; }
      return { ...n, c, d };
    }));
  }
}

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const middle = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
/** How closely two series of equal length went together. */
export function together(a, b) {
  const x = mean(a), y = mean(b);
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < a.length; i++) { const u = a[i] - x, v = b[i] - y; xy += u * v; xx += u * u; yy += v * v; }
  return xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : 0;
}

/** Weekly returns that end one session before the last closed one, oldest first; a day without a trade keeps the last price. null when too short. */
export function weekly(c, known) {
  const end = known - 2, start = end - RULE.weeks * W;
  if (known < RULE.need) return null;
  const at =(i) => { for (let k = i; k > i - 5; k--) if (c[k] > 0) return c[k]; return NaN; }, out = [];
  for (let k = start; k < end; k += W) { const r = at(k + W) / at(k) - 1; if (!Number.isFinite(r)) return null; out.push(r); }
  return out;
}

/** Every fund that can be chosen, with its lag (negative = behind its peers) and its hedge. */
export function lags(view) {
  const all = view.names.map(n => ({ ...n, w: weekly(n.c, view.known) })).filter(n => n.w), hedges = HEDGES.map(h => all.find(n => n.sym === h));
  if (hedges.some(h => !h)) return [];
  const funds = all.filter(n => !n.hedge).map(n => ({ ...n, dollars: middle(n.d.subarray(view.known - 60)) })).filter(n => n.dollars >= RULE.dollars);
  if (funds.length < 5 * RULE.peers) return [];
  const near = funds.map(() => []);
  for (let a = 0; a < funds.length; a++) for (let b = a + 1; b < funds.length; b++) { const c = together(funds[a].w, funds[b].w); near[a].push([c, b]); near[b].push([c, a]); }
  return funds.map((f, a) => {
    const peers = near[a].sort((x, y) => y[0] - x[0] || x[1] - y[1]).slice(0, RULE.peers).map(x => funds[x[1]].w);
    let lag = 0;
    for (let k = 0; k < RULE.weeks; k++) lag = lag * RULE.fade + f.w[k] - mean(peers.map(p => p[k]));
    return { sym: f.sym, lag, dollars: f.dollars, hedge: together(f.w, hedges[0].w) > together(f.w, hedges[1].w) ? HEDGES[0] : HEDGES[1] };
  });
}

/** Equal money in the picked funds and the same money short in their hedges: { sym: weight }. */
export function book(funds) {
  const w = {};
  for (const f of funds) { w[f.sym] = 1 / funds.length; w[f.hedge] = (w[f.hedge] ?? 0) - 1 / funds.length; }
  return w;
}

const make = (panel) => {
  const index = new Map(panel.days.map((d, i) => [d.close - RULE.before, i])), memo = new Map();
  const at = (i) => {                                      // the book of session i depends on the one five sessions earlier
    if (i < RULE.need) return null;
    if (memo.has(i)) return memo.get(i);
    const before = at(i - W), f = lags(panel.at(panel.days[i].close - RULE.before)).sort((a, b) => a.lag - b.lag || (a.sym < b.sym ? -1 : 1)), held = new Set(before?.picked);
    const pick = f.filter((x, k) => k < RULE.buy * f.length || (held.has(x.sym) && k < RULE.keep * f.length));
    const now = f.length ? { picked: pick.map(x => x.sym), book: book(pick), all: book(f), dollars: Object.fromEntries(f.map(x => [x.sym, Math.round(x.dollars)])) } : null;
    memo.set(i, now);
    return now;
  };
  return (view) => {
    const i = index.get(view.now), now = at(i), before = at(i - W);
    return now ? [{ key: 'BOOK', side: 1, now, before }] : [];
  };
};

/** Return of one name from close i to close j; the last price when it stopped trading. */
function moved(n, i, j) {
  const last = (k) => { while (k >= 0 && !(n.c[k] > 0)) k--; return n.c[k]; };
  return last(j) / last(i) - 1;
}

/** Return of a book over the week and the money traded to get into it from the drifted old one, by cost. */
export function week(panel, i, now, before, dollars) {
  const ret = (w, a, b) => Object.fromEntries(Object.keys(w).map(s => [s, moved(panel.byName.get(s), a, b)]));
  const r = ret(now, i, i + W), old = before ? ret(before, i - W, i) : {};
  let gain = 0, cost = 0;
  for (const [s, w] of Object.entries(now)) gain += w * r[s];
  for (const s of new Set([...Object.keys(now), ...Object.keys(before ?? {})])) {
    const traded = Math.abs((now[s] ?? 0) - (before?.[s] ? before[s] * (1 + old[s]) : 0)), hedge = HEDGES.includes(s);
    cost += traded * ((hedge ? COST.hedge : COST.spread(dollars[s] ?? 0)) / 2 + COST.slip + COST.commission);
    if (hedge && now[s] < 0) cost -= now[s] * COST.borrow;
  }
  return { gain, cost };
}

export function load() {
  const panel = FundPanel.load(), { days } = panel, times = [], index = new Map();
  for (let i = RULE.need; i + W < days.length && days[i + W].close <= SEALED.stocks; i += W) { times.push(days[i].close - RULE.before); index.set(times.at(-1), i); }
  const outcome = (t, bet) => {
    const i = index.get(t), a = week(panel, i, bet.now.book, bet.before?.book, bet.now.dollars), b = week(panel, i, bet.now.all, bet.before?.all, bet.now.dollars);
    return { ret: a.gain, cost: a.cost, base: b.gain - b.cost + a.cost, start: days[i].close, end: days[i + W].close };  // skill = ret − base = net less net
  };
  return { world: panel, times, datesKnown: 'ten minutes before the close of every fifth session of the exchange calendar, which is published in advance', make, outcome };
}
