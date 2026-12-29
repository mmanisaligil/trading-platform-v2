// ══════════════════════════════════════════════════════════════════
// LAB · DAILY HISTORY PLUS TODAY'S MORNING      (node-only)
//
// The stock panel with one addition: during session i the view also holds the
// five-minute bars of that morning (09:00 to 10:10 New York time, fetch-mornings.js),
// each from the moment it closes. A view at 10:00 therefore ends with the bar that
// closed at 10:00.
//
// Morning prices are adjusted for splits only and daily prices also for dividends,
// so the two are never mixed in one ratio, except through `close`, the split-only
// closing price.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { StockPanel } from './panel.js';

const DIR = 'data/equity/morning', MIN5 = 300_000, BEFORE = 6;
export const BARS = 14, OPEN = 0, CLOSE = 1, VOLUME = 2;
export const FIRST = BEFORE, LAST = FIRST + 5, ENTRY = FIRST + 7;           // bars that start at 09:30, close at 10:00 and start at 10:05

export class Mornings {
  constructor(panel, days) { this.panel = panel; this.days = days; this.sealedFrom = panel.sealedFrom; }

  /** days[i] = { row: Map(sym → k), b: Float32Array [k × BARS × 3] } or null for a session without a file. */
  static load({ top = 550 } = {}) {
    const panel = StockPanel.load({ top });
    for (const n of panel.names) n.close = splitOnlyClose(panel, n);
    const days = panel.days.map(d => {
      const file = `${DIR}/${d.date}.json`;
      if (!fs.existsSync(file)) return null;
      const { syms, bars } = JSON.parse(fs.readFileSync(file, 'utf8')), b = new Float32Array(syms.length * BARS * 3).fill(NaN), row = new Map();
      syms.forEach((s, k) => {
        if (panel.byName.has(s)) row.set(s, k);
        bars[k].forEach((x, j) => { if (x) b.set(x, (k * BARS + j) * 3); });
      });
      return { row, b };
    });
    return new Mornings(panel, days);
  }

  at(now) {
    const daily = this.panel.at(now), i = daily.known, day = this.panel.days[i], m = this.days[i];
    const closed = day ? Math.floor((now - (day.open - BEFORE * MIN5)) / MIN5) : 0;
    return new MorningView(daily, m, Math.max(0, Math.min(BARS, closed)), day);
  }

  withFutureChanged(cut, change) {
    const panel = this.panel.withFutureChanged(cut, change), changed = panel.days.findIndex(d => d.close > cut);
    for (const n of panel.names) { n.close = n.close.slice(); for (let i = changed; i >= 0 && i < n.close.length; i++) n.close[i] = change({ c: n.close[i] }).c; }
    const days = this.days.map((m, i) => {
      const from = panel.days[i].open - BEFORE * MIN5;
      if (!m || from + BARS * MIN5 <= cut) return m;
      const b = m.b.slice();
      for (let q = 0; q < b.length; q += 3) {
        if (from + (((q / 3) % BARS) + 1) * MIN5 <= cut) continue;           // this bar had closed
        const f = change({ o: b[q], c: b[q + 1], v: b[q + 2] });
        b[q] = f.o; b[q + 1] = f.c; b[q + 2] = f.v;
      }
      return { row: m.row, b };
    });
    return new Mornings(panel, days);
  }

  // The next three read whole sessions. A rule may use them only for sessions that have closed.
  #value(i, sym, j, field) { const m = this.days[i], k = m?.row.get(sym); return k === undefined ? NaN : m.b[(k * BARS + j) * 3 + field]; }
  /** First price after 10:05. */
  entry(i, sym) { return this.#value(i, sym, ENTRY, OPEN); }
  /** From the first price after 10:05 to the closing price. */
  dayReturn(i, sym) { const c = this.panel.byName.get(sym).close[i]; return (c > 0 ? c : this.#value(i, sym, ENTRY, CLOSE)) / this.entry(i, sym) - 1; }
  /** Shares traded from 09:30 to 10:00. */
  firstVolume(i, sym) { let s = 0; for (let j = FIRST; j <= LAST; j++) s += this.#value(i, sym, j, VOLUME) || 0; return s; }
}

class MorningView {
  constructor(daily, morning, closed, day) { this.daily = daily; this.now = daily.now; this.known = daily.known; this.morning = morning; this.closed = closed; this.day = day; }
  get names() { return this.morning ? [...this.morning.row.keys()].map(s => this.daily.panel.byName.get(s)) : []; }   // the list was fixed by the evening before
  /** Field of this morning's bar j; NaN when nothing traded or the bar has not closed yet. */
  bar(name, j, field) {
    if (j >= this.closed) return NaN;
    const k = this.morning?.row.get(name.sym);
    return k === undefined ? NaN : this.morning.b[(k * BARS + j) * 3 + field];
  }
  tail(name, field, n) { return this.daily.tail(name, field, n); }
}

/** The dollars file holds split-only close × volume; dividing by the volume gives the close back. */
function splitOnlyClose(panel, n) {
  const at = new Map(panel.days.map((d, i) => [d.date, i])), out = new Float64Array(panel.days.length).fill(NaN);
  const b = fs.readFileSync(`data/equity/dollars/${n.sym}.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  for (let r = 0; r < a.length; r += 2) { const i = at.get(new Date(a[r] + 12 * 36e5).toISOString().slice(0, 10)); if (i !== undefined && n.v[i] > 0) out[i] = a[r + 1] / n.v[i]; }
  return out;
}
