// ══════════════════════════════════════════════════════════════════
// LAB · ALL US STOCKS, DAILY      (node-only)
//
// Daily bars of every listed US stock from data/equity/daily (find-tickers.js, fetch-daily.js),
// also those that were bought or went bankrupt, so a rule meets the stocks of its own day. A company that
// changed its ticker is listed under both, sometimes with different split and dividend
// adjustments. Two tickers with the same dollar volume and the same shape of the last five
// bars are one company, and only the first counts. The view
// keeps the World's promise: session i is known at its close, and a view can only
// read sessions that have closed.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';
import { usCalendar } from '../macro/sessions.js';
import { NOT_STOCKS } from './not-stocks.js';

const DIR = 'data/equity/daily', FIELDS = ['o', 'h', 'l', 'c', 'v'];
// Funds are recognised by name. A few will slip through; they carry little own movement.
const FUND = /\bETF\b|\bETN\b|\bFund\b|iShares|SPDR|ProShares|Direxion|Vanguard|VanEck|WisdomTree|Invesco (QQQ|DB|S&P)|First Trust|Global X|Grayscale|ProFunds|GraniteShares|T-Rex|Bitcoin Trust|Ether(eum)? Trust|Index|2X |3X |Ultra(Pro|Short)|VIX|MicroSectors|iPath|Select Sector/i;

/** The last five bars have the same shape, whatever the adjustment. */
function sameBars(a, b, i) {
  for (let k = i - 4; k <= i; k++) if (!(Math.abs(Math.log((a.c[k] / a.o[k]) / (b.c[k] / b.o[k]))) < 0.003 && Math.abs(Math.log((a.h[k] / a.l[k]) / (b.h[k] / b.l[k]))) < 0.003)) return false;
  return true;
}

export class StockPanel {
  constructor(days, names) { this.sealedFrom = SEALED.stocks; this.days = days; this.names = names; this.byName = new Map(names.map(n => [n.sym, n])); }

  /** Keeps the names that were among the `top` by 60-session dollar volume on at least one day. */
  static load({ top = 500, funds = false } = {}) {
    const days = usCalendar(), at = new Map(days.map((d, i) => [Date.parse(d.date) / 864e5, i])), D = days.length;   // by day number: a date text per row took most of the loading time
    const names = new Map(JSON.parse(fs.readFileSync('data/equity/all-assets.json', 'utf8')).map(a => [a.symbol, a.name ?? '']));
    const all = [];
    for (const f of fs.readdirSync(DIR)) {
      const sym = f.slice(0, -4), b = fs.readFileSync(`${DIR}/${f}`);
      if (b.byteLength < 48 * 61 || (!funds && (NOT_STOCKS.has(sym) || FUND.test(names.get(sym) ?? '')))) continue;
      const raw = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), n = { sym, title: names.get(sym) ?? '' };
      for (const k of FIELDS) n[k] = new Float64Array(D).fill(NaN);
      for (let r = 0; r < raw.length; r += 6) {
        const i = at.get(Math.floor((raw[r] + 12 * 36e5) / 864e5));
        if (i !== undefined) FIELDS.forEach((k, j) => { n[k][i] = raw[r + 1 + j]; });
      }
      if (!fs.existsSync(`data/equity/dollars/${f}`)) continue;             // never averaged $5 million a day
      const db = fs.readFileSync(`data/equity/dollars/${f}`), dollars = new Float64Array(db.buffer.slice(db.byteOffset, db.byteOffset + db.byteLength)), day = new Float64Array(D).fill(NaN);
      for (let r = 0; r < dollars.length; r += 2) { const i = at.get(Math.floor((dollars[r] + 12 * 36e5) / 864e5)); if (i !== undefined) day[i] = dollars[r + 1]; }
      n.dv = new Float64Array(D).fill(NaN);                // average dollar volume of the last 60 sessions, all of them present
      let sum = 0, have = 0;
      for (let i = 0; i < D; i++) {
        const x = day[i], y = i >= 60 ? day[i - 60] : NaN;
        if (x > 0) { sum += x; have++; }
        if (y > 0) { sum -= y; have--; }
        if (have === 60) n.dv[i] = sum / 60;
      }
      all.push(n);
    }
    const keep = new Set();
    for (let i = 60; i < D; i++) {
      const busy = all.filter(n => n.dv[i] > 0).sort((a, b) => b.dv[i] - a.dv[i] || (a.sym < b.sym ? -1 : 1));
      let kept = 0;
      for (let k = 0; k < busy.length && kept < top; k++) {
        const n = busy[k];
        let twin = false;
        for (let j = k - 1; j >= 0 && busy[j].dv[i] < 1.003 * n.dv[i] && !twin; j--) twin = busy[j].dv[i] > 0 && sameBars(busy[j], n, i);
        if (twin) n.dv[i] = NaN; else { keep.add(n); kept++; }
      }
    }
    return new StockPanel(days, [...keep]);
  }

  at(now) {
    if (!(now < this.sealedFrom)) throw new Error('asked for a moment inside the sealed period');
    let lo = 0, hi = this.days.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.days[mid].close <= now) lo = mid + 1; else hi = mid; }
    return new StockView(this, now, lo);
  }

  withFutureChanged(cut, change) {
    const from = this.days.findIndex(d => d.close > cut);
    return new StockPanel(this.days, this.names.map(n => {
      const copy = { ...n, dv: n.dv.slice() };
      for (const k of FIELDS) copy[k] = n[k].slice();
      for (let i = from; i >= 0 && i < this.days.length; i++) {
        const r = change({ o: n.o[i], h: n.h[i], l: n.l[i], c: n.c[i], v: n.v[i], dv: n.dv[i] });
        for (const k of FIELDS) copy[k][i] = r[k];
        copy.dv[i] = r.dv;
      }
      return copy;
    }));
  }
}

class StockView {
  constructor(panel, now, known) { this.panel = panel; this.now = now; this.known = known; }     // sessions 0 … known − 1 have closed
  /** The last n values of a field, oldest first; null when the stock has a gap in them. */
  tail(name, field, n) {
    if (this.known < n) return null;
    const a = name[field].subarray(this.known - n, this.known);
    for (const x of a) if (!(x > 0)) return null;
    return a;
  }
  dates(n) { return this.panel.days.slice(Math.max(0, this.known - n), this.known).map(d => d.date); }
  /** The `top` names by average dollar volume of the last 60 sessions. */
  liquid(top) {
    const i = this.known - 1;
    return i < 0 ? [] : this.panel.names.filter(n => n.dv[i] > 0).sort((a, b) => b.dv[i] - a.dv[i]).slice(0, top);
  }
}
