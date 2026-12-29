// ══════════════════════════════════════════════════════════════════
// CRYPTO ROUND 4 · COLLECTING FUNDING WITHOUT THE PRICE RISK
//
// T15  Reason: buyers with borrowed money pay the other side of a perpetual contract to stay
//      in. That payment is written into the contract. Whoever holds the coin itself and is
//      short the same number of contracts collects it, and price moves cancel out. T7 showed
//      that the payment is large among all coins, and that the unhedged version dies of price
//      moves.
//
// Universe   coins with a contract and a Binance spot market: the contract as in the ranking
//            books (90 days old, $5 million a day), a complete funding record for seven days, the
//            spot market at least $1 million a day over 30 days and traded in the last 24 hours,
//            and the two prices within 10% of each other now.
// Timing     decide on Mondays 00:00 UTC, trade both legs at 01:00 UTC, hold a week.
// Rule       a coin comes in when the last seven days paid at least 0.21% (0.01% every eight
//            hours, the exchange's neutral rate) and stays until seven days pay less than 0.07%.
//            At most 20 coins; free places go to the best payers. Each place gets 1/20 of the
//            money, half for the coin and half as margin for the short, so there is no
//            borrowing. Empty places earn nothing.
// Cost       coin: 12 bp a side at $20 million a day or more, otherwise 15. Contract: 8 or 12
//            bp a side as in the ranking books. Charged on what is traded, including the weekly
//            reset to equal size. Real funding, real prices of both markets.
// Margin     when the contract closes an hour 40% above the last reset, coins are sold, contracts
//            bought back and the money moved to the margin, at 20 bp of the contract's size. When
//            its high reaches 80% before that could happen, the short is liquidated: the whole
//            margin is lost and the coin is sold at the end of that hour. The place stays empty
//            until the next Monday and must then qualify as new.
// Exits      both legs leave in the same hour. When one market has stopped, both are valued in the
//            last hour in which both traded, at 1% extra cost.
// Benchmark  three-month Treasury bills on the same money. The book must beat them after costs.
//
// The judge resamples half years (26 weeks), because funding comes in long waves.
//
// Not in the numbers: a failure of the exchange, halted withdrawals, and minimum order sizes. With
// 40 orders of at least $5 to $10 the book needs roughly $1,000.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { PERIODS, SEALED } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { macroRows } from '../macro/data.js';
import { Panel, HOUR } from './panel.js';
import { universe } from './cross.js';

const D = 24, W = 168, WEEK = W * HOUR, START = Date.UTC(2020, 0, 6), PLACES = 20, IN = 0.0021, OUT = 0.0007, TINY = 1e-9, RESET = 1.4, SQUEEZE = 1.8, APART = 0.1, HOUR0 = Date.UTC(2019, 8, 1) / HOUR;

/** Where a contract's coin may trade on the spot market, and how many coins one contract holds: [[name, units]]. */
export function spotNames(sym) {
  const s = sym.split('#')[0], other = { LUNA2USDT: 'LUNAUSDT', DODOXUSDT: 'DODOUSDT' }[s], many = /^(1000(?:000)?)([A-Z].*)$/.exec(s);
  return [[other ?? s, 1], ...(many ? [[many[2], +many[1]]] : [])];
}

/** Gives each contract its spot market in the contract's own hours and units: so, sc (prices) and sv (dollar volume). */
export function addSpot(coins, read) {
  for (const c of coins) {
    c.so = new Float32Array(c.n).fill(NaN); c.sc = new Float32Array(c.n).fill(NaN); c.sv = new Float32Array(c.n);
    const [name, units, raw] = spotNames(c.sym).map(([s, u]) => [s, u, read(s)]).find(x => x[2]) ?? [];
    for (let r = 0; name && r < raw.length; r += 8) {
      const i = raw[r] / HOUR - HOUR0 - c.first;
      if (!(i >= 0 && i < c.n) || raw[r] + HOUR > SEALED.crypto || !(raw[r + 6] > 0)) continue;
      c.so[i] = raw[r + 1] * units; c.sc[i] = raw[r + 4] * units; c.sv[i] = raw[r + 5];
    }
    c.spotTotal = new Float64Array(c.n + 1);
    for (let i = 0; i < c.n; i++) c.spotTotal[i + 1] = c.spotTotal[i] + c.sv[i];
    c.bills = new Int32Array(c.n + 1);                     // how many settlements there were up to and including hour i
    for (let i = 0; i <= c.n; i++) c.bills[i] = (i ? c.bills[i - 1] : 0) + (c.funded[i] >= 0 ? 1 : 0);
  }
}

export class HedgedPanel extends Panel {
  static load() {
    const p = Panel.load(), read = (s) => { const f = `data/vision/spot-1h/${s}.bin`; if (!fs.existsSync(f)) return null; const b = fs.readFileSync(f); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
    addSpot(p.coins, read);
    return Object.setPrototypeOf(p, HedgedPanel.prototype);
  }

  withFutureChanged(cut, change) {
    const p = super.withFutureChanged(cut, change), H = Math.floor(cut / HOUR) - HOUR0;
    for (const c of p.coins) {
      const from = Math.max(0, H - c.first);
      for (const f of ['so', 'sc', 'sv']) { c[f] = c[f].slice(); for (let i = from; i < c.n; i++) c[f][i] *= change.factor(); }
      c.spotTotal = c.spotTotal.slice();
      for (let i = from; i < c.n; i++) c.spotTotal[i + 1] = c.spotTotal[i] + c.sv[i];
    }
    return Object.setPrototypeOf(p, HedgedPanel.prototype);
  }

  /**
   * One coin bought and one contract sold, from the open of hour `from` to the open of hour `to` (ms), per dollar of
   * contract at the start: { ret, spot, perp, lost }. spot and perp are what each leg's dollar became. null when it can't start.
   */
  hedged(sym, from, to) {
    const c = this.byName.get(sym), a = from / HOUR - HOUR0 - c.first, b = to / HOUR - HOUR0 - c.first;
    if (a < 0 || a >= c.n || !(c.o[a] > 0) || !(c.so[a] > 0)) return null;
    let p0 = c.o[a], s0 = c.so[a], start = a, ret = 0, both = -1;
    const last = Math.min(b, c.n), paid = (i, j) => (c.bill[j] - c.bill[i]) / p0;
    for (let i = a; i < last; i++) {
      if (c.h[i] >= SQUEEZE * p0) return { ret: ret + (c.sc[i] > 0 ? c.sc[i] : s0) / p0 - s0 / p0 - 1 + Math.min(0, paid(start, i)), spot: 0, perp: 0, lost: true };
      if (!(c.c[i] > 0 && c.sc[i] > 0)) continue;
      both = i;
      if (c.c[i] >= RESET * p0 && i + 1 < last) { ret += (c.sc[i] - s0 - (c.c[i] - p0)) / p0 + paid(start, i) - 0.002; p0 = c.c[i]; s0 = c.sc[i]; start = i; }
    }
    if (b < c.n && c.o[b] > 0 && c.so[b] > 0) return { ret: ret + (c.so[b] - s0 - (c.o[b] - p0)) / p0 + paid(start, b), spot: c.so[b] / p0, perp: c.o[b] / p0, lost: false };
    if (both < 0) return { ret: -0.01, spot: 1, perp: 1, lost: true };
    return { ret: ret + (c.sc[both] - s0 - (c.c[both] - p0)) / p0 + Math.min(paid(start, both), paid(start, last)) - 0.01, spot: 0, perp: 0, lost: true };
  }
}

/** Daily dollar volume of the spot market over 30 days; 0 when it did not trade in the last 24 hours. */
export function spotVolume(view, c) {
  const e = Math.min(view.H - c.first, c.n), a = e - 30 * D;
  return a >= 0 && c.spotTotal[e] - c.spotTotal[e - D] > 0 ? (c.spotTotal[e] - c.spotTotal[a]) / 30 : 0;
}

/** Settlements of the last seven days that a view knows; the settlement of this very hour isn't known yet. */
function settled(view, c) { const e = Math.min(view.H - c.first - 1, c.n); return e >= W ? c.bills[e] - c.bills[e - W] : 0; }

/** The coins held in the week from t, given those still held from last week: { sym: { fee, spotFee } }. */
export function choose(view, before) {
  const able = [];
  for (const { c, adv } of universe(view)) {
    const spot = spotVolume(view, c), paid = view.funding(c, W), i = view.H - 1 - c.first, gap = Math.abs(Math.log(c.c[i] / c.sc[i]));
    if (spot >= 1e6 && settled(view, c) >= 21 && gap < APART) able.push({ sym: c.sym, paid, fee: adv >= 1e8 ? 0.0008 : 0.0012, spotFee: spot >= 2e7 ? 0.0012 : 0.0015 });
  }
  const keep = able.filter(x => before[x.sym] && x.paid >= OUT - TINY);
  const fresh = able.filter(x => !before[x.sym] && x.paid >= IN - TINY).sort((a, b) => b.paid - a.paid || (a.sym < b.sym ? -1 : 1)).slice(0, PLACES - keep.length);
  return Object.fromEntries([...keep, ...fresh].map(({ sym, fee, spotFee }) => [sym, { fee, spotFee }]));
}

const make = (world) => {
  const books = new Map();
  const at = (t) => {                                      // week by week from the start, because staying depends on having been in
    if (t < START) return {};
    if (!books.has(t)) {
      const still = Object.entries(at(t - WEEK)).filter(([sym]) => { const r = world.hedged(sym, t - WEEK + HOUR, t); return r && !r.lost; });
      books.set(t, choose(world.at(t), Object.fromEntries(still)));
    }
    return books.get(t);
  };
  return (view) => { for (let t = START; t < view.now; t += WEEK) at(t); return [{ key: 'BOOK', side: 1, now: at(view.now), before: at(view.now - WEEK) }]; };
};

let panel = null;
export function load() {
  const world = (panel ??= HedgedPanel.load()), bills = macroRows('DTB3').sort((a, b) => a.known - b.known), times = [], size = 0.5 / PLACES;
  for (let t = START; t + WEEK + HOUR < world.until; t += WEEK) times.push(t);
  const outcome = (t, { now, before }) => {
    let ret = 0, cost = 0;
    const next = new Map(), old = new Map();
    for (const [sym, x] of Object.entries(now)) { const r = world.hedged(sym, t + HOUR, t + HOUR + WEEK); if (r) { next.set(sym, x); ret += size * r.ret; } }
    for (const [sym, x] of Object.entries(before)) { const r = world.hedged(sym, t + HOUR - WEEK, t + HOUR); if (r) old.set(sym, { ...x, spot: size * r.spot, perp: size * r.perp }); }
    for (const sym of new Set([...next.keys(), ...old.keys()])) {
      const a = next.get(sym), b = old.get(sym), target = a ? size : 0;
      cost += Math.abs(target - (b?.spot ?? 0)) * (a ?? b).spotFee + Math.abs(target - (b?.perp ?? 0)) * (a ?? b).fee;
    }
    let bill = 0;
    for (const r of bills) { if (r.known > t) break; bill = r.v; }
    return { ret, cost, start: t + HOUR, end: t + HOUR + WEEK, base: (3.65 * bill / (360 - 0.91 * bill)) * 7 / 365 + cost };      // skill is then: after costs, beyond Treasury bills
  };
  return { world, times, make, outcome };
}

export const theories = [
  { id: 'T15', round: 4, title: 'Coin bought and its contract sold wherever funding pays, weekly, must beat Treasury bills', market: 'crypto', periods: PERIODS.crypto, block: 26,
    files: rulesOf(['lab/crypto/carry.js', 'lab/crypto/cross.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js', 'lab/core/learn.js']), load },
];
