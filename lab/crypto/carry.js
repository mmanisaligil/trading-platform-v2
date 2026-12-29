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
//            books (90 days old, $5 million a day, funding on record), the spot market at least
//            $1 million a day over 30 days and traded in the last 24 hours.
// Timing     decide on Mondays 00:00 UTC, trade both legs at 01:00 UTC, hold a week.
// Rule       a coin comes in when the last seven days paid at least 0.21% (0.01% every eight
//            hours, the exchange's neutral rate) and stays until seven days pay less than 0.07%.
//            At most 20 coins; free places go to the best payers. Each place gets 1/20 of the
//            money, half for the coin and half as margin for the short, so there is no
//            borrowing. Empty places earn nothing.
// Cost       coin: 12 bp a side at $20 million a day or more, otherwise 15. Contract: 8 or 12
//            bp a side as in the ranking books. Charged on what is traded, including the weekly
//            reset to equal size. Real funding, real prices of both markets.
// Squeeze    when the contract has risen 80% since Monday at the end of any hour, its margin is
//            nearly gone: both legs are closed at that hour's prices, at 1% extra cost.
// Benchmark  three-month Treasury bills on the same money. The book must beat them after costs.
//
// Not in the numbers: a failure of the exchange, and halted withdrawals.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { PERIODS, SEALED } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { macroRows } from '../macro/data.js';
import { Panel, HOUR } from './panel.js';
import { universe } from './cross.js';

const D = 24, W = 168, WEEK = W * HOUR, START = Date.UTC(2020, 0, 6), PLACES = 20, IN = 0.0021, OUT = 0.0007, SQUEEZE = 1.8, HOUR0 = Date.UTC(2019, 8, 1) / HOUR;

/** The spot market of a contract: contracts named 1000X hold a thousand coins, and two coins changed their name. */
export function spotName(sym) {
  const s = sym.split('#')[0], other = { LUNA2USDT: 'LUNAUSDT', DODOXUSDT: 'DODOUSDT' }[s];
  return [other ?? s, s.replace(/^1000(000)?(?=[A-Z])/, '')];
}

/** Gives each contract its spot market in the contract's own hours and units: so, sc (prices) and sv (dollar volume). */
export function addSpot(coins, read) {
  for (const c of coins) {
    c.so = new Float32Array(c.n).fill(NaN); c.sc = new Float32Array(c.n).fill(NaN); c.sv = new Float32Array(c.n);
    for (const name of new Set(spotName(c.sym))) {
      const raw = read(name);
      if (!raw) continue;
      const o = new Float32Array(c.n).fill(NaN), cl = new Float32Array(c.n).fill(NaN), v = new Float32Array(c.n), ratio = [];
      for (let r = 0; r < raw.length; r += 8) {
        const i = raw[r] / HOUR - HOUR0 - c.first;
        if (!(i >= 0 && i < c.n) || raw[r] + HOUR > SEALED.crypto || !(raw[r + 6] > 0)) continue;
        o[i] = raw[r + 1]; cl[i] = raw[r + 4]; v[i] = raw[r + 5];
        if (c.c[i] > 0) ratio.push(c.c[i] / cl[i]);
      }
      if (!ratio.length) continue;
      const mid = ratio.sort((a, b) => a - b)[ratio.length >> 1], units = [1, 1000, 1e6].find(u => Math.abs(Math.log(mid / u)) < 0.05);
      if (!units) continue;                                // same name, another coin
      for (let i = 0; i < c.n; i++) { c.so[i] = o[i] * units; c.sc[i] = cl[i] * units; }
      c.sv = v;
      break;
    }
    c.spotTotal = new Float64Array(c.n + 1);
    for (let i = 0; i < c.n; i++) c.spotTotal[i + 1] = c.spotTotal[i] + c.sv[i];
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
   * contract at the start: { ret, spot, perp, squeezed }. spot and perp are what each leg's dollar became. null when it can't start.
   */
  hedged(sym, from, to) {
    const c = this.byName.get(sym), a = from / HOUR - HOUR0 - c.first, b = to / HOUR - HOUR0 - c.first;
    if (a < 0 || a >= c.n || !(c.o[a] > 0) || !(c.so[a] > 0)) return null;
    const p0 = c.o[a], s0 = c.so[a], last = Math.min(b, c.n);
    let end = last, squeezed = false;
    for (let i = a; i < last; i++) if (c.c[i] >= SQUEEZE * p0) { end = i + 1; squeezed = true; break; }
    const price = (open, close) => { if (!squeezed && end < c.n && open[end] > 0) return open[end]; let i = end - 1; while (i > a && !(close[i] > 0)) i--; return close[i] > 0 ? close[i] : open[a]; };
    const p1 = price(c.o, c.c), s1 = price(c.so, c.sc), paid = c.bill[squeezed ? end - 1 : last] - c.bill[a];
    return { ret: (s1 - s0 - (p1 - p0) + paid) / p0 - (squeezed ? 0.01 : 0), spot: s1 / p0, perp: p1 / p0, squeezed };
  }
}

/** Daily dollar volume of the spot market over 30 days; 0 when it did not trade in the last 24 hours. */
export function spotVolume(view, c) {
  const e = Math.min(view.H - c.first, c.n), a = e - 30 * D;
  return a >= 0 && c.spotTotal[e] - c.spotTotal[e - D] > 0 ? (c.spotTotal[e] - c.spotTotal[a]) / 30 : 0;
}

/** The coins held in the week from t, given last week's: { sym: { fee, spotFee } }. */
export function choose(view, before) {
  const able = [];
  for (const { c, adv } of universe(view)) {
    const spot = spotVolume(view, c), paid = view.funding(c, W);
    if (spot >= 1e6 && Number.isFinite(paid)) able.push({ sym: c.sym, paid, fee: adv >= 1e8 ? 0.0008 : 0.0012, spotFee: spot >= 2e7 ? 0.0012 : 0.0015 });
  }
  const keep = able.filter(x => before[x.sym] && x.paid >= OUT);
  const fresh = able.filter(x => !before[x.sym] && x.paid >= IN).sort((a, b) => b.paid - a.paid || (a.sym < b.sym ? -1 : 1)).slice(0, PLACES - keep.length);
  return Object.fromEntries([...keep, ...fresh].map(({ sym, fee, spotFee }) => [sym, { fee, spotFee }]));
}

const make = (world) => {
  const books = new Map();
  const at = (t) => {                                      // week by week from the start, because staying depends on having been in
    if (t < START) return {};
    if (!books.has(t)) books.set(t, choose(world.at(t), at(t - WEEK)));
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
    for (const [sym, x] of Object.entries(before)) { const r = world.hedged(sym, t + HOUR - WEEK, t + HOUR); if (r) old.set(sym, { ...x, spot: r.squeezed ? 0 : size * r.spot, perp: r.squeezed ? 0 : size * r.perp }); }
    for (const sym of new Set([...next.keys(), ...old.keys()])) {
      const a = next.get(sym), b = old.get(sym), target = a ? size : 0;
      cost += Math.abs(target - (b?.spot ?? 0)) * (a ?? b).spotFee + Math.abs(target - (b?.perp ?? 0)) * (a ?? b).fee;
    }
    let bill = 0;
    for (const r of bills) { if (r.known > t) break; bill = r.v; }
    return { ret, cost, start: t + HOUR, end: t + HOUR + WEEK, base: bill / 100 / 52 + cost };      // skill is then: after costs, beyond Treasury bills
  };
  return { world, times, make, outcome };
}

export const theories = [
  { id: 'T15', round: 4, title: 'Coin bought and its contract sold wherever funding pays, weekly, must beat Treasury bills', market: 'crypto', periods: PERIODS.crypto, block: 8,
    files: rulesOf(['lab/crypto/carry.js', 'lab/crypto/cross.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js', 'lab/core/learn.js']), load },
];
