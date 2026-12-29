// ══════════════════════════════════════════════════════════════════
// LAB · ALL COINS PANEL           (node-only)
//
// Hourly history of every USDT coin contract that ever traded on Binance,
// delisted ones included, from data/vision/ (fetch-archive.js). It keeps the
// World's promise with typed arrays: a view at a moment can only look back.
//
// Hours are counted from HOUR0. Bar h covers [h, h+1) and is known at h+1, so
// at moment `now` = hour H the newest known bar is H − 1.
// A coin lives from its first to its last hour with a trade; Binance keeps printing
// flat bars and funding after that, and they are cut off. A day without trades is a
// halt. A coin that stops trading is closed at its last price. A contract that comes back
// after a halt at less than 60% or more than 1.67 times the old price was relisted in
// new units: it becomes a new contract (BNXUSDT#2) with its own age.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';
import { NOT_COINS } from './not-coins.js';

export const HOUR = 36e5;
const HOUR0 = Date.UTC(2019, 8, 1) / HOUR;
const FIELDS = ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb', 'prem'], RAW = FIELDS.slice(0, 7);

const bin = (p) => { const b = fs.readFileSync(p); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

function readCoin(sym) {
  const raw = bin(`data/vision/1h/${sym}.bin`), rows = raw.length / 8;
  if (!rows) return null;
  const first = raw[0] / HOUR - HOUR0, n = raw[(rows - 1) * 8] / HOUR - HOUR0 - first + 1;
  const coin = { sym, first, n, paid: new Float64Array(n + 1), funded: new Int32Array(n + 1).fill(-1) };
  for (const f of FIELDS) coin[f] = new Float32Array(n).fill(NaN);
  for (let r = 0; r < rows; r++) {
    const t = raw[r * 8];
    if (t + HOUR > SEALED.crypto) break;
    RAW.forEach((f, j) => { coin[f][t / HOUR - HOUR0 - first] = raw[r * 8 + 1 + j]; });
  }
  if (fs.existsSync(`data/vision/premium-1h/${sym}.bin`)) {
    const p = bin(`data/vision/premium-1h/${sym}.bin`);
    for (let r = 0; r < p.length; r += 5) { const i = p[r] / HOUR - HOUR0 - first; if (i >= 0 && i < n && p[r] + HOUR <= SEALED.crypto) coin.prem[i] = p[r + 4]; }
  }
  const file = `data/vision/funding/${sym}.bin`;
  if (fs.existsSync(file)) {
    const f = bin(file);
    for (let r = 0; r < f.length / 3; r++) { const i = Math.round(f[r * 3] / HOUR) - HOUR0 - first; if (i >= 0 && i <= n && f[r * 3] < SEALED.crypto) { coin.paid[i] += f[r * 3 + 1]; coin.funded[i] = i; } }
  }
  return split(alive(coin));
}

/** Cuts the flat tail after the last trade and blanks halts of a day or more. */
function alive(coin) {
  let end = coin.n;
  while (end > 0 && !(coin.trades[end - 1] > 0)) end--;
  for (let i = 0; i < end;) {
    let j = i;
    while (j < end && !(coin.trades[j] > 0)) j++;
    if (j - i >= 24) for (const f of FIELDS) coin[f].fill(NaN, i, j);
    i = Math.max(j, i + 1);
  }
  return { ...coin, n: end };
}

function split(coin) {
  const cuts = [0];
  for (let i = 1, last = -1; i < coin.n; i++) {
    if (!(coin.c[i] > 0)) continue;
    if (last >= 0 && i - last > 6 && Math.abs(Math.log(coin.o[i] / coin.c[last])) > 0.5) cuts.push(i);
    last = i;
  }
  return cuts.map((from, k) => {
    const to = cuts[k + 1] ?? coin.n, part = { sym: k ? `${coin.sym}#${k + 1}` : coin.sym, first: coin.first + from, n: to - from, paid: coin.paid.slice(from, to + 1), funded: coin.funded.slice(from, to + 1).map(i => (i < 0 ? -1 : i - from)) };
    for (const f of FIELDS) part[f] = coin[f].slice(from, to);
    return part;
  });
}

/**
 * Running totals, so a sum over any stretch of hours is one subtraction. total[i] covers hours 0 … i − 1.
 * bill[i] is the funding paid by one coin (not one dollar) up to and including hour i: rate × price then.
 * seen counts the hours with a premium, last holds the latest funding hour.
 */
function addTotals(coin) {
  coin.total = {};
  for (const f of ['qv', 'tb', 'prem']) {
    const a = coin[f], s = new Float64Array(coin.n + 1);
    for (let i = 0; i < coin.n; i++) s[i + 1] = s[i] + (a[i] || 0);
    coin.total[f] = s;
  }
  const seen = new Float64Array(coin.n + 1), rate = new Float64Array(coin.n + 1), bill = new Float64Array(coin.n + 1), last = new Int32Array(coin.n + 1);
  for (let i = 0; i < coin.n; i++) seen[i + 1] = seen[i] + (Number.isNaN(coin.prem[i]) ? 0 : 1);
  for (let i = 0; i <= coin.n; i++) {
    const price = i < coin.n && coin.o[i] > 0 ? coin.o[i] : coin.paid[i] ? lastClose(coin, Math.min(i, coin.n) - 1) : 0, r = coin.paid[i];
    rate[i] = (rate[i - 1] || 0) + r;
    bill[i] = (bill[i - 1] || 0) + (r ? r * price : 0);
    last[i] = Math.max(i ? last[i - 1] : -1, coin.funded[i]);
  }
  return Object.assign(coin, { seen, rate, bill, last });
}

export class Panel {
  constructor(coins) {
    this.sealedFrom = SEALED.crypto;
    this.coins = coins.map(addTotals);
    this.byName = new Map(coins.map(c => [c.sym, c]));
    this.until = (HOUR0 + Math.max(...coins.map(c => c.first + c.n))) * HOUR;    // the last moment any price is known
  }

  static load() {
    const names = fs.readdirSync('data/vision/1h').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).filter(s => !NOT_COINS.has(s));
    return new Panel(names.flatMap(s => readCoin(s) ?? []));
  }

  at(now) {
    if (!(now < this.sealedFrom)) throw new Error('asked for a moment inside the sealed period');
    return new PanelView(this, now, Math.floor(now / HOUR) - HOUR0);
  }

  withFutureChanged(cut, change) {
    const H = Math.floor(cut / HOUR) - HOUR0;
    return new Panel(this.coins.map(c => {
      const from = Math.max(0, H - c.first), copy = { ...c, paid: c.paid.slice() };
      for (const f of FIELDS) copy[f] = c[f].slice();
      for (const f of FIELDS) for (let i = from; i < c.n; i++) copy[f][i] *= change.factor();
      for (let i = from + 1; i <= c.n; i++) copy.paid[i] = copy.paid[i] * change.factor() + 0.0001;
      return copy;
    }));
  }

  /** What one unit long returned from the open of hour `from` to the open of hour `to` (ms), after funding. */
  held(sym, from, to) {
    const c = this.byName.get(sym), a = from / HOUR - HOUR0 - c.first, b = to / HOUR - HOUR0 - c.first;
    if (a < 0 || a >= c.n || !(c.o[a] > 0)) return null;
    const last = Math.min(b, c.n), exit = b < c.n && c.o[b] > 0 ? c.o[b] : lastClose(c, last - 1);
    return exit > 0 ? exit / c.o[a] - 1 - (c.bill[last] - c.bill[a]) / c.o[a] : null;
  }
}

function lastClose(c, i) { while (i >= 0 && !(c.c[i] > 0)) i--; return i >= 0 ? c.c[i] : NaN; }

/** All `ago` arguments are hours back from now and may not be negative. */
class PanelView {
  constructor(panel, now, H) { this.panel = panel; this.now = now; this.H = H; }
  #i(c, ago) { if (!(ago >= 0)) throw new Error('a view only looks back'); return this.H - ago - c.first; }

  /** Coins trading in the last hour with at least `age` hours of history. */
  live(age = 0) { return this.panel.coins.filter(c => { const i = this.H - 1 - c.first; return i >= age && i < c.n && c.c[i] > 0; }); }
  /** The last price known `ago` hours before now. */
  price(c, ago = 0) { const i = this.#i(c, ago) - 1; return i >= 0 && i < c.n ? lastClose(c, i) : NaN; }
  move(c, hours, ago = 0) { return this.price(c, ago) / this.price(c, ago + hours) - 1; }
  age(c) { return this.H - c.first; }
  /** Total of 'qv' or 'tb' over `hours`, ending `ago` hours back. */
  sum(c, field, hours, ago = 0) {
    const end = this.#i(c, ago), s = c.total[field], clip = (i) => Math.max(0, Math.min(c.n, i));
    return s[clip(end)] - s[clip(end - hours)];
  }
  /** Average of the hourly premium; NaN when more than a tenth of the hours are missing. */
  premium(c, hours) {
    const end = Math.max(0, Math.min(c.n, this.#i(c, 0))), from = Math.max(0, end - hours), n = c.seen[end] - c.seen[from];
    return n >= 0.9 * hours ? (c.total.prem[end] - c.total.prem[from]) / n : NaN;
  }
  /** Funding a long paid over the last `hours`. A settlement on this very hour isn't known yet: it is stamped a few milliseconds later. */
  funding(c, hours) { const e = Math.max(0, Math.min(this.#i(c, 0) - 1, c.n)); return c.rate[e] - c.rate[Math.max(0, e - hours)]; }
  /** Hours since the last known funding record; Infinity when there was none. */
  fundingAge(c) { const e = Math.min(this.#i(c, 0) - 1, c.n), l = e >= 0 ? c.last[e] : -1; return l < 0 ? Infinity : e - l; }
  /** Standard deviation of non-overlapping `step`-hour log returns over the last `hours`. */
  vol(c, hours, step = 24) {
    const r = [];
    for (let a = 0; a + step <= hours; a += step) { const x = Math.log(this.price(c, a) / this.price(c, a + step)); if (Number.isFinite(x)) r.push(x); }
    const m = r.reduce((s, x) => s + x, 0) / r.length;
    return r.length > 1 ? Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1)) : NaN;
  }
}
