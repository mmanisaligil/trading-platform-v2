// ══════════════════════════════════════════════════════════════════
// LAB · COMPANIES AND THEIR PRICE SERIES      (node-only)
//
// A filing names a company by its number (CIK), a price file by its ticker. Tickers change and are
// used again by others, so the two are tied together day by day, from what the companies wrote on
// their insider forms up to that day (data/sec/names.json, made by build-sec.js):
//   - a company's ticker is the one it used most often on its last five forms; in 2016, where the
//     records begin, its first form counts from the start of the year
//   - a ticker belongs to the company that wrote it most often in the last 400 days, so a slip of
//     the pen on someone else's form changes nothing
//   - with several share classes, the one with the most dollar volume over 60 sessions counts
//   - prices of a renamed company are sometimes kept only under its later ticker (Limelight as EGIO); that
//     series is taken when its own has no prices and nobody else used the ticker then
// Only stocks with such a company on that day are in the panel, which leaves out funds, most
// foreign companies and banks that report to a bank regulator (First Republic). A company is there
// once a day, also when a renamed one has two price files. The panel keeps the World's promise.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { usCalendar } from '../macro/sessions.js';
import { StockPanel } from './panel.js';

const DAILY = 'data/equity/daily', DOLLARS = 'data/equity/dollars', FIELDS = ['o', 'h', 'l', 'c', 'v'], LAST = 5, MEMORY = 400 * 864e5;
export const secFile = (name) => JSON.parse(fs.readFileSync(`data/sec/${name}.json`, 'utf8'));
const floats = (file) => { const b = fs.readFileSync(file); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const dayOf = (t) => Math.floor((t + 12 * 36e5) / 864e5);      // a bar's calendar day as a number

/**
 * usage(names, dates) → { ofCompany: Map(cik → [tickers] per date index), ownerOf(ticker, i) → cik | null }
 * names as in names.json; dates ascending 'YYYY-MM-DD'. Forms filed on date i count from date i + 1 on.
 */
export function usage(names, dates) {
  const ofCompany = new Map(), uses = new Map();
  for (const [cik, rows] of Object.entries(names)) {
    const list = Array(dates.length).fill(null);
    let k = 0, last = [];
    if (rows[0][0].startsWith(dates[0].slice(0, 4))) last = [rows[0]];                                // the first year only
    for (let i = 0; i < dates.length; i++) {
      let moved = i === 0;
      while (k < rows.length && rows[k][0] < dates[i]) { if (k === 0) last = []; last.push(rows[k++]); if (last.length > LAST) last.shift(); moved = true; }
      if (!moved) { list[i] = list[i - 1]; continue; }
      const n = new Map();
      for (const [, tickers] of last) for (const t of tickers) n.set(t, (n.get(t) ?? 0) + 1);
      const most = Math.max(0, ...n.values());
      list[i] = most ? [...n].filter(([, c]) => c === most).map(([t]) => t) : null;
    }
    ofCompany.set(cik, list);
    for (const [day, tickers, count] of rows) for (const t of tickers) { const u = uses.get(t) ?? []; u.push([Date.parse(day), cik, count]); uses.set(t, u); }
  }
  for (const u of uses.values()) u.sort((a, b) => a[0] - b[0]);
  const ownerOf = (ticker, i) => {
    const now = Date.parse(dates[i]), u = uses.get(ticker) ?? [], n = new Map();
    for (const [t, cik, c] of u) if (t < now && t >= now - MEMORY) n.set(cik, (n.get(cik) ?? 0) + c);
    if (!n.size) { const f = u[0]; return f && dates[i].startsWith(dates[0].slice(0, 4)) ? f[1] : null; }
    return [...n].sort((a, b) => b[1] - a[1])[0][0];
  };
  return { ofCompany, ownerOf };
}

/**
 * When a company changes its ticker, the old series stops. Its prices go on with those of the new one, brought to
 * the same level, so that a position held over the change keeps its true result. The two must have moved together
 * for the last five sessions. Dollar volume isn't carried over: the old name can't be bought any more. → done or not
 */
export function carryOn(n, m, close = m.c) {
  let e = n.c.length - 1;
  while (e >= 0 && !(n.c[e] > 0)) e--;
  if (e < 5 || e === n.c.length - 1 || !(m.c[e + 1] > 0)) return false;
  const k = n.c[e] / close[e];
  for (let i = e - 4; i <= e; i++) if (!(Math.abs(n.c[i] / close[i] / k - 1) < 0.003)) return false;
  for (let i = e + 1; i < n.c.length; i++) for (const f of ['o', 'h', 'l', 'c']) n[f][i] = m[f][i] * k;
  return true;
}

/** { panel, tickerOf(cik, i) → name | null, others(name) → the company's other price series } for session i. */
export function loadCompanies() {
  const days = usCalendar(), D = days.length, at = new Map(days.map((d, i) => [Date.parse(d.date) / 864e5, i])), names = secFile('names'), { ofCompany, ownerOf } = usage(names, days.map(d => d.date));
  const have = new Set(fs.readdirSync(DOLLARS).map(f => f.slice(0, -4))), wanted = new Set(Object.values(names).flatMap(r => r.flatMap(x => x[1])).filter(t => have.has(t)));
  const series = new Map();
  for (const sym of wanted) {
    if (!fs.existsSync(`${DAILY}/${sym}.bin`)) continue;
    const raw = floats(`${DAILY}/${sym}.bin`), money = floats(`${DOLLARS}/${sym}.bin`);
    if (raw.length < 6 * 61) continue;
    const n = { sym, title: '' }, day = new Float64Array(D).fill(NaN);
    for (const k of FIELDS) n[k] = new Float64Array(D).fill(NaN);
    for (let r = 0; r < raw.length; r += 6) { const i = at.get(dayOf(raw[r])); if (i !== undefined) FIELDS.forEach((k, j) => { n[k][i] = raw[r + 1 + j]; }); }
    for (let r = 0; r < money.length; r += 2) { const i = at.get(dayOf(money[r])); if (i !== undefined) day[i] = money[r + 1]; }
    n.dv = new Float64Array(D).fill(NaN);
    let sum = 0, got = 0;
    for (let i = 0; i < D; i++) {                          // average dollar volume of the last 60 sessions, all of them present
      const x = day[i], y = i >= 60 ? day[i - 60] : NaN;
      if (x > 0) { sum += x; got++; }
      if (y > 0) { sum -= y; got--; }
      if (got === 60) n.dv[i] = sum / 60;
    }
    series.set(sym, n);
  }
  const chosen = new Map(), used = new Map([...series].map(([s]) => [s, new Uint8Array(D)])), family = new Map();
  for (const [cik, list] of ofCompany) {
    const row = Array(D).fill(null), all = new Set(names[cik].flatMap(x => x[1]).filter(t => series.has(t)));
    if (!all.size) continue;
    let before = null, mine = [], later = [];
    for (let i = 0; i < D; i++) {
      if (list[i] !== before || i % 20 === 0) {
        mine = (list[i] ?? []).filter(t => series.has(t) && ownerOf(t, i) === cik);
        later = list[i] ? [...all].filter(t => !list[i].includes(t) && ownerOf(t, i) === null) : [];
      }
      before = list[i];
      let best = null;
      for (const pick of [mine, later]) if (!best) for (const t of pick) { const n = series.get(t); if (n.dv[i] > 0 && !(best?.dv[i] >= n.dv[i])) best = n; }
      if (best) { row[i] = best; used.get(best.sym)[i] = 1; }
    }
    chosen.set(cik, row);
    for (const t of all) { const f = family.get(t) ?? new Set(); for (const o of all) if (o !== t) f.add(series.get(o)); family.set(t, f); }
  }
  const raw = new Map([...series].map(([s, n]) => [s, { c: n.c.slice() }]));
  for (const [s, f] of family) for (const o of f) if (carryOn(series.get(s), series.get(o.sym), raw.get(o.sym).c)) break;
  const kept = [...series.values()].filter(n => used.get(n.sym).includes(1));
  for (const n of kept) for (let i = 0; i < D; i++) if (!used.get(n.sym)[i]) n.dv[i] = NaN;
  return { panel: new StockPanel(days, kept), tickerOf: (cik, i) => chosen.get(cik)?.[i] ?? null, others: (sym) => [...(family.get(sym) ?? [])], companies: chosen };
}
