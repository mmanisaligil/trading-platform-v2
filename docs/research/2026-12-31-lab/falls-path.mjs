// Round 24, direction 1, TRAINING YEARS 2016 TO 2018 ONLY: how fast does the price come back after a resting order 7% under it is filled, and in which cases not?
// Same orders as falls-training.mjs. Second look at the training years: the reasons to split were written before the numbers: news that was already out (a gap at the open of 5% or more), and the
// share of the whole market in the fall. Before costs.
import fs from 'node:fs';
import { StockPanel } from '../../../lab/stocks/panel.js';
const DIR = 'data/equity/falls', W = 7, mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, bp = (x) => (1e4 * x).toFixed(0).padStart(5), MARKS = [5, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], AT = [1, 3, 5, 10, 15, 30, 60, 90, 120];
const panel = StockPanel.load({ top: 1500 }), idx = new Map(panel.days.map((d, i) => [d.date, i])), fills = [];
for (const f of fs.readdirSync(DIR).filter(x => /^201[678]-\d\d-\d\d\.json$/.test(x)).sort()) {
  const b = fs.readFileSync(`${DIR}/${f.replace('.json', '.bin')}`), all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), i = idx.get(f.slice(0, 10));
  for (const s of JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'))) {
    const a = all.subarray(s.from * W, s.to * W), n = a.length / W; if (n < 30) continue;
    const c = panel.byName.get(s.sym), gap = c ? c.o[i] / c.c[i - 1] - 1 : NaN, open = a[1]; let free = 0, r = 0, price = 0;
    for (let k = 0; k < MARKS.length; k++) {
      const t = MARKS[k], until = MARKS[k + 1] ?? 360; if (t < free) continue;
      while (r < n && a[r * W] + 1 <= t) { price = a[r * W + 4]; r++; }
      if (!(price >= 3)) continue;
      const limit = price * 0.93; let q = r; while (q < n && a[q * W] < until && !(a[q * W + 3] < limit)) q++;
      if (q >= n || a[q * W] >= until) continue;
      const m = a[q * W], buy = Math.min(limit, a[q * W + 1]), path = AT.map(h => { let x = q + 1; while (x < n && a[x * W] < m + h) x++; return (x < n ? a[x * W + 1] : a[(n - 1) * W + 4]) / buy - 1; });
      const back = Math.max(0, q - 5); fills.push({ day: f.slice(0, 10), place: s.place, m, gap, path, five: a[q * W + 3] / a[back * W + 1] - 1, sofar: price / open - 1, usd: a[q * W + 4] * a[q * W + 5], minute: a[q * W + 3] / a[q * W + 1] - 1 }); free = m + 60;
    }
  }
}
function line(name, v) {
  const d = new Map(); for (const x of v) d.set(x.day, [...(d.get(x.day) ?? []), x]); const g = [...d.values()];
  console.log(name.padEnd(44), String(v.length).padStart(5), 'fills', String(g.length).padStart(4), 'days |', AT.map((h, j) => { const y = g.map(q => mean(q.map(x => x.path[j]))), m = mean(y); return `${h}m ${bp(m)} (${(m / Math.sqrt(mean(y.map(x => (x - m) ** 2)) / y.length)).toFixed(1)})`; }).join(' '));
}
line('all', fills); line('busiest 500', fills.filter(x => x.place <= 500)); line('501 to 1500', fills.filter(x => x.place > 500));
line('opened within 5% of the last close', fills.filter(x => Math.abs(x.gap) < 0.05)); line('gap of 5% or more at the open', fills.filter(x => Math.abs(x.gap) >= 0.05)); line('gap down 5% or more', fills.filter(x => x.gap <= -0.05)); line('gap up 5% or more', fills.filter(x => x.gap >= 0.05));
line('fell 5% or more within five minutes', fills.filter(x => x.five <= -0.05)); line('fell more slowly', fills.filter(x => x.five > -0.05));
line('in the first 25 minutes', fills.filter(x => x.m < 30)); line('10:00 to 12:00', fills.filter(x => x.m >= 30 && x.m < 150)); line('after 12:00', fills.filter(x => x.m >= 150));
for (const y of ['2016', '2017', '2018']) line(`${y}, no gap`, fills.filter(x => x.day.startsWith(y) && Math.abs(x.gap) < 0.05));
const v = fills.map(x => x.usd).sort((a, b) => a - b); console.log('dollars traded in the minute of the fill: tenth', Math.round(v[v.length / 10 | 0]), 'middle', Math.round(v[v.length >> 1]));
