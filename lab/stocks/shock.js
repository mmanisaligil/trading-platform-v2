// ══════════════════════════════════════════════════════════════════
// STOCKS 1 · A STOCK'S OWN SHOCK, THE NEXT DAY
//
// Reason: hurried buyers and sellers push one name too far, or news spreads
// slowly. Either way the stock's own move (after the index and the 2-year yield
// are taken out) should say something about the next day.
//
// Three locked tests:
//   T1a  fixed rule: own move of 2 or more standard deviations, the 500 stocks with
//        the most dollar volume; the first period chooses reversal or continuation
//   T1b  logistic regression on four inputs, 200 stocks, ten strongest forecasts a day
//   T1c  boosted trees on the same inputs and stocks; must also beat T1b on the same days
//
// Decide 09:20 New York time from yesterday's close. Hold from the opening to the
// closing price of the same day. Cost 16 bp. Stocks are chosen by the dollar volume
// of the 60 sessions before, from every listed stock of that day, dead ones included.
// ══════════════════════════════════════════════════════════════════

import { fitLogistic, fitTrees } from '../core/learn.js';
import { macroRows } from '../macro/data.js';
import { sessions } from '../macro/sessions.js';
import { rulesOf } from '../core/run.js';
import { StockPanel } from './panel.js';

const COST = 0.0016, HISTORY = 121, PICKS = 10, BEFORE_OPEN = 600_000;

let shared = null;
function base() {
  if (shared) return shared;
  const panel = StockPanel.load({ top: 500 }), index = new Map(sessions('SPY').map(s => [s.date, s.c]));
  // The market's own moves by session. Session i is read only by views that know session i.
  const spy = panel.days.map(d => index.get(d.date)), y = new Map(macroRows('DGS2').map(r => [r.date, r.v]));
  let last = NaN;
  const rate = panel.days.map(d => (last = y.get(d.date) ?? last));
  const at = new Map(panel.days.map((d, i) => [d.open - BEFORE_OPEN, i]));
  const outcome = (t, { key }) => {
    const i = at.get(t), n = panel.byName.get(key);
    return n.o[i] > 0 && n.c[i] > 0 ? { ret: n.c[i] / n.o[i] - 1, cost: COST, end: panel.days[i].close } : null;   // no bar: it never opened that day
  };
  return (shared = { world: panel, times: [...at.keys()], outcome, spy, rate });
}

/** Yesterday's own move and its setting for the `top` stocks. */
function describeAll(view, top) {
  const { spy, rate } = shared, end = view.known, from = end - HISTORY;
  if (from < 0) return [];
  const n = HISTORY - 1, a = new Float64Array(n), b = new Float64Array(n);
  for (let i = 0; i < n; i++) { a[i] = spy[from + i + 1] / spy[from + i] - 1; b[i] = rate[from + i + 1] - rate[from + i]; }
  const m = n - 1, avg = (z) => { let s = 0; for (let i = 0; i < m; i++) s += z[i]; return s / m; };       // yesterday is kept out of the fit
  const ma = avg(a), mb = avg(b);
  let aa = 0, bb = 0, ab = 0;
  for (let i = 0; i < m; i++) { aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; ab += (a[i] - ma) * (b[i] - mb); }
  const det = aa * bb - ab * ab, out = [];
  if (!(aa > 0)) return [];
  for (const name of view.liquid(top)) {
    const c = view.tail(name, 'c', HISTORY), v = view.tail(name, 'v', 21);
    if (!c || !v) continue;
    const r = new Float64Array(n);
    for (let i = 0; i < n; i++) r[i] = c[i + 1] / c[i] - 1;
    const mr = avg(r);
    let ra = 0, rb = 0;
    for (let i = 0; i < m; i++) { ra += (r[i] - mr) * (a[i] - ma); rb += (r[i] - mr) * (b[i] - mb); }
    const ka = det > 0 ? (ra * bb - rb * ab) / det : ra / aa, kb = det > 0 ? (rb * aa - ra * ab) / det : 0;
    const own = (i) => r[i] - mr - ka * (a[i] - ma) - kb * (b[i] - mb);
    let s2 = 0, v20 = 0, vol = 0;
    for (let i = 0; i < m; i++) s2 += own(i) ** 2;
    for (let i = n - 20; i < n; i++) v20 += r[i] ** 2;
    for (let i = 0; i < 20; i++) vol += v[i];
    const z = own(n - 1) / Math.sqrt(s2 / m), x = [z, Math.abs(z), Math.sqrt(v20 / 20), Math.log(v[20] / (vol / 20))];
    if (x.every(Number.isFinite)) out.push({ key: name.sym, name, z, x });
  }
  return out;
}

const fixedRule = () => (view) => describeAll(view, 500).filter(d => Math.abs(d.z) >= 2).map(d => ({ key: d.key, side: -Math.sign(d.z) }));

/** Refit each January on every earlier day; needs 250 days of examples. Bets on the forecasts furthest from the usual rate. */
const modelRule = (fit) => (panel) => {
  const seen = new Map(), models = new Map(), open = panel.days.map(d => d.open - BEFORE_OPEN);
  const at = (t) => { if (!seen.has(t)) seen.set(t, describeAll(panel.at(t), 200)); return seen.get(t); };
  const modelFor = (year) => {
    if (models.has(year)) return models.get(year);
    const X = [], y = [];
    let days = 0;
    for (let i = 0; i < open.length && panel.days[i].close < Date.UTC(year, 0, 1); i++) {
      const rows = at(open[i]).filter(e => e.name.o[i] > 0 && e.name.c[i] > 0);
      if (rows.length) days++;
      for (const e of rows) { X.push(e.x); y.push(e.name.c[i] > e.name.o[i] ? 1 : 0); }
    }
    const m = days >= 250 ? { predict: fit(X, y), usual: y.reduce((p, q) => p + q, 0) / y.length } : null;
    models.set(year, m);
    return m;
  };
  return (view) => {
    const m = modelFor(new Date(view.now).getUTCFullYear());
    if (!m) return [];
    return at(view.now).map(e => ({ key: e.key, edge: m.predict(e.x) - m.usual })).sort((p, q) => Math.abs(q.edge) - Math.abs(p.edge))
      .slice(0, PICKS).map(({ key, edge }) => ({ key, side: Math.sign(edge) }));
  };
};

const line = modelRule((X, y) => fitLogistic(X, y)), trees = modelRule((X, y) => fitTrees(X, y));
const common = { round: 1, market: 'stocks', block: 20, files: rulesOf(['lab/stocks/shock.js', 'lab/stocks/panel.js']) };
export const theories = [
  { ...common, id: 'T1a', title: 'Own shock of 2 deviations, same-day return after it, fixed rule', sided: 2, load: () => ({ ...base(), make: fixedRule }) },
  { ...common, id: 'T1b', title: 'Own shock, logistic regression, ten strongest forecasts', load: () => ({ ...base(), make: line }) },
  { ...common, id: 'T1c', title: 'Own shock, boosted trees, must beat the regression', load: () => ({ ...base(), make: trees, rival: line }) },
];
