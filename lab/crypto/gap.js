// ══════════════════════════════════════════════════════════════════
// CRYPTO ROUND 14 · THE SAME COIN PAYS DIFFERENT FUNDING ON TWO EXCHANGES
//
// PREPARED, NEVER LOCKED, NO RESULT WAS LOOKED AT (2026-12-30). Outside records from 2023 to 2026 say the gap between these two exchanges is
// mostly smaller than four fills and that wide gaps last hours. It would have to beat Treasury bills by about 13 bp a week for one
// chance in three. The Bybit files cover about 200 of 860 coins, because the download was stopped then.
//
//      Reason: a perpetual contract pays funding from the crowded side to the other. Every exchange has its own crowd, so the same
//      coin can pay more on one than on the other for days. Short where longs pay more, long where they pay less: the price cancels
//      and the difference is collected. It stays because the money must sit on two exchanges at once, small coins take only small
//      sums, and every new coin has to be watched. T15 showed that funding on ONE exchange pays no more than Treasury bills since 2024.
//
// Universe   contracts on Binance and on Bybit with the same name; on Binance as in the ranking books (90 days old, $5 million a day),
//            on Bybit 30 days old and $2 million a day over 30 days; the two prices within 1% of each other now, which also
//            throws out names that mean two different coins
// Signal     funding settled over the last 72 hours on Binance less the same on Bybit. Only rates already paid, no forecast
// Rule       a coin comes in when the difference is at least 0.30% in 72 hours: at that pace it earns its own way in and out in
//            less than four days. It stays while the difference, on the same side, is at least 0.06%. At most 20 coins; free places
//            go to the largest differences
// Clock      decided every day at 00:00 UTC, both orders at 01:00 UTC
// Size       a twentieth of the money on each side of each place. Half of the money lies on each exchange, so the contracts there
//            are at most twice the margin. Empty places earn nothing. Gains are evened out between the exchanges every day
// Cost       fee and slipping, a side: Binance 8 bp from $100 million a day on, otherwise 12; Bybit 9 bp from $50 million on, otherwise
//            13. Charged on everything traded, also on the daily reset to equal size. Real funding, real prices of both
// Ends       when one of the two stops trading, both sides leave at the last hour in which both traded, at 1% extra cost
// Must beat  three-month Treasury bills on all the money
//
// The judge resamples 30 days at a time. NOT in the numbers: failure or freezing of an exchange, forced closing of winning positions
// in a crash, and the time a transfer takes.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';
import { macroRows } from '../macro/data.js';
import { Panel, HOUR } from './panel.js';
import { universe } from './cross.js';

const D = 24, DAY = D * HOUR, HOUR0 = Date.UTC(2019, 8, 1) / HOUR, TINY = 1e-9;
export const START = Date.UTC(2021, 0, 4);
export const RULE = Object.freeze({ window: 72, come: 0.003, stay: 0.0006, places: 20, apart: 0.01, dollars: 2e6, age: 30 * D });
export const FEES = Object.freeze({ binance: (adv) => (adv >= 1e8 ? 0.0008 : 0.0012), bybit: (adv) => (adv >= 5e7 ? 0.0009 : 0.0013) });
const OTHER = { '1000SHIBUSDT': 'SHIB1000USDT' }, FIELDS = ['xo', 'xc', 'xv', 'xp'];

/** Puts Bybit's prices (xo, xc), dollars (xv) and funding (xp, by the hour of its payment) next to each contract's own hours. */
export function addBybit(coins, read) {
  for (const c of coins) {
    for (const f of FIELDS) c[f] = f === 'xo' || f === 'xc' ? new Float64Array(c.n + 1).fill(NaN) : new Float64Array(c.n + 1);
    const name = c.sym.split('#')[0], k = read('1h', OTHER[name] ?? name), f = read('funding', OTHER[name] ?? name), at = (t) => Math.round(t / HOUR) - HOUR0 - c.first;
    for (let r = 0; k && r < k.length; r += 6) {
      const i = at(k[r]);
      if (i >= 0 && i < c.n && k[r] + HOUR <= SEALED.crypto && k[r + 5] > 0) { c.xo[i] = k[r + 1]; c.xc[i] = k[r + 4]; c.xv[i] = k[r + 5]; }
    }
    for (let r = 0; f && r < f.length; r += 2) { const i = at(f[r]); if (i >= 0 && i <= c.n && f[r] < SEALED.crypto) c.xp[i] += f[r + 1]; }
    totals(c);
  }
}
/** xv and xp as running sums: hours 0 … i − 1 for dollars, up to and including hour i for funding (rates, and rate × price). */
function totals(c) {
  c.sv = new Float64Array(c.n + 2); c.sr = new Float64Array(c.n + 1); c.sb = new Float64Array(c.n + 1); c.xfirst = c.xc.findIndex(x => x > 0);
  let price = 0;
  for (let i = 0; i <= c.n; i++) {
    if (c.xo[i] > 0) price = c.xo[i];
    c.sv[i + 1] = c.sv[i] + (c.xv[i] || 0);
    c.sr[i] = (c.sr[i - 1] || 0) + c.xp[i];
    c.sb[i] = (c.sb[i - 1] || 0) + c.xp[i] * price;
    if (c.xc[i] > 0) price = c.xc[i];
  }
}

export class GapPanel extends Panel {
  static load() {
    const p = Panel.load(), read = (kind, s) => { const f = `data/bybit/${kind}/${s}.bin`; if (!fs.existsSync(f)) return null; const b = fs.readFileSync(f); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
    addBybit(p.coins, read);
    return Object.setPrototypeOf(p, GapPanel.prototype);
  }

  withFutureChanged(cut, change) {
    const p = super.withFutureChanged(cut, change), H = Math.floor(cut / HOUR) - HOUR0;
    for (const c of p.coins) {
      const from = Math.max(0, H - c.first);
      for (const f of FIELDS) { c[f] = c[f].slice(); for (let i = from + (f === 'xp' ? 1 : 0); i <= c.n; i++) c[f][i] *= change.factor(); }
      totals(c);
    }
    return Object.setPrototypeOf(p, GapPanel.prototype);
  }

  /**
   * One dollar long on Binance and one dollar short on Bybit from the open of hour `from` to the open of hour `to` (ms):
   * { ret, ended }. Turn the sign for the other way round. null when it can't start.
   */
  pair(sym, from, to) {
    const c = this.byName.get(sym), a = from / HOUR - HOUR0 - c.first, b = to / HOUR - HOUR0 - c.first;
    if (a < 0 || a >= c.n || !(c.o[a] > 0) || !(c.xo[a] > 0)) return null;
    const until = (i, p, q) => p / c.o[a] - q / c.xo[a] - (c.bill[i] - c.bill[a]) / c.o[a] + (c.sb[i] - c.sb[a]) / c.xo[a];
    if (b < c.n && c.o[b] > 0 && c.xo[b] > 0) return { ret: until(b, c.o[b], c.xo[b]), ended: false };
    for (let i = Math.min(b, c.n) - 1; i >= a; i--) if (c.c[i] > 0 && c.xc[i] > 0) return { ret: until(i, c.c[i], c.xc[i]), ended: true };
    return { ret: 0, ended: true };
  }
}

/** Every coin that may be held now: { sym, gap, fee }. gap: what longs paid on Binance beyond Bybit over the window. */
export function able(view) {
  const out = [];
  for (const { c, adv } of universe(view)) {
    const i = view.H - c.first, e = i - 1;                 // hour i − 1 is the last closed one; a payment on this very hour isn't known yet
    if (!(c.xfirst >= 0) || e - c.xfirst < RULE.age || !(c.xc[e] > 0)) continue;
    const dollars = (c.sv[i] - c.sv[i - 30 * D]) / 30;
    if (dollars < RULE.dollars || Math.abs(Math.log(c.c[e] / c.xc[e])) > RULE.apart) continue;
    out.push({ sym: c.sym, gap: view.funding(c, RULE.window) - (c.sr[e] - c.sr[e - RULE.window]), fee: FEES.binance(adv) + FEES.bybit(dollars) });
  }
  return out;
}

/** The book of a day from yesterday's { sym: { side, fee } }. side 1 = long on Binance, short on Bybit. */
export function choose(rows, before) {
  const keep = rows.filter(x => before[x.sym] && -before[x.sym].side * x.gap >= RULE.stay - TINY).map(x => ({ ...x, side: before[x.sym].side }));
  const fresh = rows.filter(x => !keep.some(k => k.sym === x.sym) && Math.abs(x.gap) >= RULE.come - TINY).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap) || (a.sym < b.sym ? -1 : 1))
    .slice(0, Math.max(0, RULE.places - keep.length)).map(x => ({ ...x, side: x.gap > 0 ? -1 : 1 }));
  return Object.fromEntries([...keep, ...fresh].map(({ sym, side, fee }) => [sym, { side, fee }]));
}

const make = (world) => {
  const books = new Map();
  const at = (t) => {                                      // day by day from the start, because staying depends on having been in
    if (t < START) return {};
    if (!books.has(t)) {
      const still = Object.entries(at(t - DAY)).filter(([sym]) => { const c = world.byName.get(sym), i = t / HOUR - HOUR0 - c.first - 1; return i < c.n && c.c[i] > 0 && c.xc[i] > 0; });
      books.set(t, choose(able(world.at(t)), Object.fromEntries(still)));
    }
    return books.get(t);
  };
  return (view) => { for (let t = START; t < view.now; t += DAY) at(t); return [{ key: 'BOOK', side: 1, now: at(view.now), before: at(view.now - DAY) }]; };
};

let panel = null;
export function load() {
  const world = (panel ??= GapPanel.load()), bills = macroRows('DTB3').sort((a, b) => a.known - b.known), times = [], size = 1 / RULE.places;
  for (let t = START; t + DAY + HOUR < world.until; t += DAY) times.push(t);
  const outcome = (t, { now, before }) => {
    let ret = 0, cost = 0;
    const kept = {};                                       // what yesterday's places became: size after the price moved
    for (const [sym, x] of Object.entries(before)) {
      const r = world.pair(sym, t + HOUR - DAY, t + HOUR), c = world.byName.get(sym), a = (t + HOUR - DAY) / HOUR - HOUR0 - c.first;
      if (!r) continue;
      if (r.ended) cost += size * (x.fee + 0.01); else kept[sym] = { side: x.side, fee: x.fee, w: size * c.o[a + D] / c.o[a] };
    }
    for (const [sym, x] of Object.entries(now)) {
      const r = world.pair(sym, t + HOUR, t + HOUR + DAY), k = kept[sym];
      if (!r) continue;
      ret += size * x.side * r.ret;
      cost += (k && k.side === x.side ? Math.abs(size - k.w) : size + (k?.w ?? 0)) * x.fee;
      delete kept[sym];
    }
    for (const k of Object.values(kept)) cost += k.w * k.fee;
    let bill = 0;
    for (const r of bills) { if (r.known > t) break; bill = r.v; }
    return { ret, cost, start: t + HOUR, end: t + HOUR + DAY, base: (3.65 * bill / (360 - 0.91 * bill)) / 365 + cost };          // skill is then: after costs, beyond Treasury bills
  };
  return { world, times, datesKnown: 'every day at 00:00 UTC', make, outcome };
}
