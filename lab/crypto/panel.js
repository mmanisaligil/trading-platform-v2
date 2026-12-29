// ══════════════════════════════════════════════════════════════════
// LAB · ALL COINS PANEL           (node-only)
//
// Hourly history of every USDT coin contract that ever traded on Binance,
// delisted ones included, from data/vision/ (fetch-archive.js). It keeps the
// World's promise with typed arrays: a view at a moment can only look back.
//
// Hours are counted from HOUR0. Bar h covers [h, h+1) and is known at h+1, so
// at moment `now` = hour H the newest known bar is H − 1.
// A coin that stops trading is closed at its last price.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';
import { NOT_COINS } from './not-coins.js';

export const HOUR = 36e5;
const HOUR0 = Date.UTC(2019, 8, 1) / HOUR;
const FIELDS = ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb'];

const bin = (p) => { const b = fs.readFileSync(p); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

function readCoin(sym) {
  const raw = bin(`data/vision/1h/${sym}.bin`), rows = raw.length / 8;
  if (!rows) return null;
  const first = raw[0] / HOUR - HOUR0, n = raw[(rows - 1) * 8] / HOUR - HOUR0 - first + 1;
  const coin = { sym, first, n, paid: new Float64Array(n + 1) };
  for (const f of FIELDS) coin[f] = new Float32Array(n).fill(NaN);
  for (let r = 0; r < rows; r++) {
    const t = raw[r * 8];
    if (t + HOUR > SEALED.crypto) break;
    FIELDS.forEach((f, j) => { coin[f][t / HOUR - HOUR0 - first] = raw[r * 8 + 1 + j]; });
  }
  const file = `data/vision/funding/${sym}.bin`;
  if (fs.existsSync(file)) {
    const f = bin(file);
    for (let r = 0; r < f.length / 3; r++) { const i = Math.round(f[r * 3] / HOUR) - HOUR0 - first; if (i >= 0 && i <= n && f[r * 3] < SEALED.crypto) coin.paid[i] += f[r * 3 + 1]; }
  }
  for (let i = 1; i <= n; i++) coin.paid[i] += coin.paid[i - 1];      // paid[i] = all funding up to and including hour i
  return coin;
}

export class Panel {
  constructor(coins) { this.sealedFrom = SEALED.crypto; this.coins = coins; this.byName = new Map(coins.map(c => [c.sym, c])); }

  static load() {
    const names = fs.readdirSync('data/vision/1h').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).filter(s => !NOT_COINS.has(s));
    return new Panel(names.map(readCoin).filter(Boolean));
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
      for (let i = from; i < c.n; i++) { const r = change(Object.fromEntries(FIELDS.map(f => [f, c[f][i]]))); for (const f of FIELDS) copy[f][i] = r[f]; }
      for (let i = from + 1; i <= c.n; i++) copy.paid[i] = copy.paid[i - 1] + 0.001;
      return copy;
    }));
  }

  /** What one unit long returned from the open of hour `from` to the open of hour `to` (ms), after funding. */
  held(sym, from, to) {
    const c = this.byName.get(sym), a = from / HOUR - HOUR0 - c.first, b = to / HOUR - HOUR0 - c.first;
    if (a < 0 || a >= c.n || !(c.o[a] > 0)) return null;
    const last = Math.min(b, c.n), exit = b < c.n && c.o[b] > 0 ? c.o[b] : lastClose(c, last - 1);
    return exit > 0 ? exit / c.o[a] - 1 - (c.paid[last] - c.paid[a]) : null;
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
  sum(c, field, hours, ago = 0) {
    const end = this.#i(c, ago);
    let s = 0;
    for (let i = Math.max(0, end - hours); i < Math.min(end, c.n); i++) s += c[field][i] || 0;
    return s;
  }
  /** Funding a long paid over the last `hours`, as a fraction. */
  funding(c, hours, ago = 0) { const e = Math.min(this.#i(c, ago), c.n); return c.paid[Math.max(0, e)] - c.paid[Math.max(0, e - hours)]; }
  /** Standard deviation of non-overlapping `step`-hour log returns over the last `hours`. */
  vol(c, hours, step = 24) {
    const r = [];
    for (let a = 0; a + step <= hours; a += step) { const x = Math.log(this.price(c, a) / this.price(c, a + step)); if (Number.isFinite(x)) r.push(x); }
    const m = r.reduce((s, x) => s + x, 0) / r.length;
    return r.length > 1 ? Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1)) : NaN;
  }
}
