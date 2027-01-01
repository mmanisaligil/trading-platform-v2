// Range forecast: how far will a coin move, and does "80% of the time" hold? See METHOD.md. Sizes only, no direction.
import { Panel, HOUR } from '../../../lab/crypto/panel.js';

const HOUR0 = Date.UTC(2019, 8, 1) / HOUR, DAY = 24;
export const LEVEL = 0.8, SHUT = Date.UTC(2024, 0, 1), TOP = 50, AGE = 121 * DAY, BACK = 90;
export const hourOf = (ms) => ms / HOUR - HOUR0;
export const SPANS = [4, 24], KINDS = ['path', 'end'], METHODS = ['constant', 'plain', 'fitted'];

/** Value below which a share `p` of the weight lies. */
export function quantile(values, p, weights = null) {
  if (!weights) { const s = Float64Array.from(values).sort(); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; }
  const order = Array.from(values.keys()).sort((a, b) => values[a] - values[b]);
  let total = 0, sum = 0;
  for (const w of weights) total += w;
  for (const i of order) { sum += weights[i]; if (sum >= p * total) return values[i]; }
  return values[order.at(-1)];
}

/** Running totals of squared hourly moves and the moves of every span that starts on the grid. `i` counts the coin's own hours. */
function prepare(c) {
  const sq = new Float64Array(c.n + 1), ok = new Float64Array(c.n + 1);
  for (let i = 0; i < c.n; i++) {
    const r = i && c.c[i] > 0 && c.c[i - 1] > 0 ? Math.log(c.c[i] / c.c[i - 1]) : NaN;
    sq[i + 1] = sq[i] + (Number.isNaN(r) ? 0 : r * r);
    ok[i + 1] = ok[i] + (Number.isNaN(r) ? 0 : 1);
  }
  const moves = {};
  for (const span of SPANS) {
    const m = moves[span] = { path: new Float64Array(c.n).fill(NaN), end: new Float64Array(c.n).fill(NaN), up: new Float64Array(c.n), down: new Float64Array(c.n), last: new Float64Array(c.n) };
    for (let i = 1; i < c.n; i++) {
      if ((c.first + i) % span || !(c.c[i - 1] > 0)) continue;
      const p = c.c[i - 1]; let hi = p, lo = p, close = p, seen = 0;
      for (let k = i; k < Math.min(c.n, i + span); k++) if (c.c[k] > 0) { hi = Math.max(hi, c.h[k]); lo = Math.min(lo, c.l[k]); close = c.c[k]; seen++; }
      if (!seen) continue;
      m.up[i] = Math.log(hi / p); m.down[i] = -Math.log(lo / p); m.last[i] = Math.log(close / p);
      m.path[i] = Math.max(m.up[i], m.down[i]); m.end[i] = Math.abs(m.last[i]);
    }
  }
  return { c, sq, ok, moves };
}

/** Mean squared hourly move over the `hours` known at hour i; NaN when more than a tenth is missing. `peek` is the planted fault. */
function variance(p, i, hours, peek = 0) {
  const e = Math.min(p.c.n, i + peek), n = e - hours >= 0 ? p.ok[e] - p.ok[e - hours] : 0;
  return n >= 0.9 * hours ? (p.sq[e] - p.sq[e - hours]) / n : NaN;
}
const parts = (p, i, peek) => [24, 168, 720].map(h => variance(p, i, h, peek));
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

/** Everything known at hour H about the busiest coins, and, kept apart in `later`, what came. */
export function momentRows(ready, H, span, { peek = 0, top = TOP } = {}) {
  const live = [];
  for (const p of ready) {
    const i = H - p.c.first;
    if (i >= AGE && i < p.c.n && p.c.c[i - 1] > 0) live.push([p, i, p.c.total.qv[i] - p.c.total.qv[i - 720]]);
  }
  live.sort((a, b) => b[2] - a[2] || (a[0].c.sym < b[0].c.sym ? -1 : 1));
  const rows = [];
  for (const [p, i] of live.slice(0, top)) {
    const v = parts(p, i, peek), plain = mean(v), m = p.moves[span];
    if (!(Math.min(...v) > 0)) continue;
    let below = 0, seen = 0;
    for (let d = 1; d <= BACK; d++) { const x = mean(parts(p, i - d * DAY, 0)); if (x > 0) { seen++; if (x < plain) below++; } }
    const past = { path: [], end: [] };
    for (let k = i - span; k >= i - BACK * DAY; k -= span) for (const kind of KINDS) if (m[kind][k] >= 0) past[kind].push(m[kind][k]);
    if (seen < 0.9 * BACK || past.path.length < 0.9 * BACK * DAY / span) continue;
    rows.push({
      sym: p.c.sym, logs: v.map(Math.log), sigma: Math.sqrt(plain * span), month: Math.sqrt(v[2] * span),
      state: below / seen < 1 / 3 ? 0 : below / seen < 2 / 3 ? 1 : 2,
      constant: { path: quantile(past.path, LEVEL), end: quantile(past.end, LEVEL) },
      later: { path: m.path[i], end: m.end[i], up: m.up[i], down: m.down[i], last: m.last[i], variance: variance(p, i + span, span), cut: i + span > p.c.n },
    });
  }
  return rows;
}

export const prepareAll = (panel) => panel.coins.map(prepare);

/** All rows from `from` to `to` (ms). Refuses the shut years. */
export function table(ready, span, from, to, options) {
  if (to > SHUT) throw new Error('2024 and later stay shut');
  const out = [];
  for (let H = Math.ceil(hourOf(from) / span) * span; H + span <= hourOf(to); H += span) {
    const rows = momentRows(ready, H, span, options).filter(r => r.later.path >= 0);
    for (const r of rows) { r.H = H; r.w = 1 / rows.length; out.push(r); }
  }
  return out;
}

/** Least squares with weights: ln of the next span's variance on ln of day, week and month. */
function fit(rows) {
  const A = Array.from({ length: 4 }, () => new Float64Array(5));
  for (const r of rows) {
    if (!(r.later.variance > 0)) continue;
    const x = [1, ...r.logs], y = Math.log(r.later.variance);
    for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) A[a][b] += r.w * x[a] * x[b]; A[a][4] += r.w * x[a] * y; }
  }
  for (let a = 0; a < 4; a++) {
    let p = a; for (let b = a + 1; b < 4; b++) if (Math.abs(A[b][a]) > Math.abs(A[p][a])) p = b;
    [A[a], A[p]] = [A[p], A[a]];
    for (let b = 0; b < 4; b++) if (b !== a) { const f = A[b][a] / A[a][a]; for (let k = a; k < 5; k++) A[b][k] -= f * A[a][k]; }
  }
  return A.map((r, a) => r[4] / r[a]);
}

/** Learns on rows that end before a year, scores that year. Returns rows with their three ranges. */
export function score(rows, span, years, { shrink = 1 } = {}) {
  const out = [], learned = [];
  for (const y of years) {
    const a = hourOf(Date.UTC(y, 0, 1)), z = hourOf(Date.UTC(y + 1, 0, 1)), old = rows.filter(r => r.H + span <= a), w = old.map(r => r.w);
    const beta = fit(old), fitted = (r) => Math.sqrt(Math.exp(beta[0] + beta[1] * r.logs[0] + beta[2] * r.logs[1] + beta[3] * r.logs[2]) * span), k = {};
    for (const kind of KINDS) k[kind] = { plain: quantile(old.map(r => r.later[kind] / r.sigma), LEVEL, w), fitted: quantile(old.map(r => r.later[kind] / fitted(r)), LEVEL, w) };
    learned.push({ year: y, rows: old.length, beta, k });
    for (const r of rows) if (r.H >= a && r.H < z) {
      const f = fitted(r), range = {};
      for (const kind of KINDS) range[kind] = { constant: r.constant[kind], plain: r.sigma * k[kind].plain * shrink, fitted: f * k[kind].fitted * shrink };
      out.push({ ...r, year: y, range });
    }
  }
  return { rows: out, learned };
}

const pinball = (y, q) => (y > q ? LEVEL * (y - q) : (1 - LEVEL) * (q - y));

/** Average of f over coins at each moment, then over moments of each day. Map day → value. */
export function byDay(rows, f) {
  const at = new Map();
  for (const r of rows) { const e = at.get(r.H) ?? [0, 0]; e[0] += f(r); e[1]++; at.set(r.H, e); }
  const days = new Map();
  for (const [H, [s, n]] of at) { const d = Math.floor(H / DAY), e = days.get(d) ?? [0, 0]; e[0] += s / n; e[1]++; days.set(d, e); }
  return new Map([...days].map(([d, [s, n]]) => [d, s / n]));
}
export const average = (days) => mean([...days.values()]);

/** 95% interval from drawing blocks of days; the widest of 14, 30 and 90 days. */
export function interval(days, draws = 4000) {
  let seed = 20270101;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let worst = null;
  for (const length of [14, 30, 90]) {
    const blocks = new Map();
    for (const [d, x] of days) { const k = Math.floor(d / length), e = blocks.get(k) ?? [0, 0]; e[0] += x; e[1]++; blocks.set(k, e); }
    const b = [...blocks.values()];
    if (b.length < 8) continue;
    const m = new Float64Array(draws);
    for (let i = 0; i < draws; i++) { let s = 0, n = 0; for (let j = 0; j < b.length; j++) { const e = b[Math.floor(rnd() * b.length)]; s += e[0]; n += e[1]; } m[i] = s / n; }
    m.sort();
    const r = { low: m[Math.floor(0.025 * draws)], high: m[Math.ceil(0.975 * draws) - 1], length };
    if (!worst || r.high - r.low > worst.high - worst.low) worst = r;
  }
  return worst;
}

/** The six rules of METHOD.md for one outcome and one method. */
export function judge(rows, kind, method) {
  const holds = (r) => (r.later[kind] <= r.range[kind][method] ? 1 : 0), share = (sub) => (sub.length ? average(byDay(sub, holds)) : NaN);
  const above = (r) => ((kind === 'path' ? r.later.up : r.later.last) > r.range[kind][method] ? 1 : 0);
  const below = (r) => ((kind === 'path' ? r.later.down : -r.later.last) > r.range[kind][method] ? 1 : 0);
  const loss = (m) => (r) => pinball(r.later[kind], r.range[kind][m]) / r.month;
  const years = [...new Set(rows.map(r => r.year))], all = byDay(rows, holds), base = average(byDay(rows, loss('constant')));
  const gain = byDay(rows, r => (loss('constant')(r) - loss(method)(r)) / base);
  const v = {
    held: average(all), error: interval(all), years: years.map(y => share(rows.filter(r => r.year === y))), states: [0, 1, 2].map(s => share(rows.filter(r => r.state === s))),
    above: average(byDay(rows, above)), below: average(byDay(rows, below)),
    btc: share(rows.filter(r => r.sym === 'BTCUSDT')), eth: share(rows.filter(r => r.sym === 'ETHUSDT')), gain: average(gain), gainError: interval(gain),
  };
  const within = (x, a, b) => x >= a && x <= b;
  v.rules = [within(v.held, 0.78, 0.82), v.years.every(x => within(x, 0.75, 0.85)), v.states.every(x => within(x, 0.75, 0.85)), within(v.above, 0.05, 0.15) && within(v.below, 0.05, 0.15),
    within(v.btc, 0.75, 0.85) && within(v.eth, 0.75, 0.85), method === 'constant' ? null : v.gainError.low > 0];
  v.pass = v.rules.every(x => x !== false);
  return v;
}

export const load = () => Panel.load();
