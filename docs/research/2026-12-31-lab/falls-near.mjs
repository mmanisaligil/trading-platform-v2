// Round 24, direction 1, TRAINING YEARS 2016 TO 2018 ONLY: a resting order that is sent only when the price is already near. The level is 7% under the price at the last mark (minute 5, 30, 60 … 330).
// When a minute closes at most NEAR above the level, a buy order goes in at the level; it can be filled from the next minute on, and only when the price trades below it. Without that warning there is no order.
// Sold at the real bid (falls-quotes.mjs), about 11 minutes after the fill. NEAR was tried at 1, 2, 3 and 4%; stocks that opened within 5% of the last close; price $3 or more.
import fs from 'node:fs';
import { StockPanel } from '../../../lab/stocks/panel.js';
const DIR = 'data/equity/falls', W = 7, MARKS = [5, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, Q = JSON.parse(fs.readFileSync(`${DIR}/training-quotes.json`, 'utf8'));
const panel = StockPanel.load({ top: 1500 }), idx = new Map(panel.days.map((d, i) => [d.date, i])), fills = []; let jumped = 0;
for (const f of fs.readdirSync(DIR).filter(x => /^201[678]-\d\d-\d\d\.json$/.test(x)).sort()) {
  const b = fs.readFileSync(`${DIR}/${f.replace('.json', '.bin')}`), all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), day = f.slice(0, 10), i = idx.get(day);
  for (const s of JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'))) {
    const a = all.subarray(s.from * W, s.to * W), n = a.length / W, c = panel.byName.get(s.sym); if (n < 30 || !c || !(Math.abs(c.o[i] / c.c[i - 1] - 1) < 0.05)) continue;
    let free = 0, r = 0, price = 0;
    for (let k = 0; k < MARKS.length; k++) {
      const t = MARKS[k], until = MARKS[k + 1] ?? 360; if (t < free) continue;
      while (r < n && a[r * W] + 1 <= t) { price = a[r * W + 4]; r++; }
      if (!(price >= 3)) continue;
      const limit = price * 0.93; let q = r, closest = Infinity; while (q < n && a[q * W] < until && !(a[q * W + 3] < limit)) { closest = Math.min(closest, a[q * W + 4] / limit - 1); q++; }
      if (q >= n || a[q * W] >= until) continue;
      if (q + 1 >= n) break;
      const m = a[q * W], bm = a[(q + 1) * W], x = Q[`${day} ${s.sym} ${bm}`]; free = m + 30;
      const pause = q > 0 && m - a[(q - 1) * W] >= 5;                                    // five minutes without a trade before the fill: probably a trading pause
      if (!x?.[1]) { jumped++; continue; }
      const buy = Math.min(limit, a[q * W + 1]);
      fills.push({ day, sym: s.sym, place: s.place, closest, pause, wait: bm - m, sellAt: 11, ret: x[1][0] / buy - 1, mid: (x[1][0] + x[1][1]) / 2 / buy - 1, low: a[q * W + 3] / limit - 1, spread: x[1][1] / x[1][0] - 1 });
    }
  }
}
function line(name, v) {
  const d = new Map(); for (const x of v) d.set(x.day, [...(d.get(x.day) ?? []), x]);
  const g = [...d].map(([k, y]) => [k, mean(y.map(x => x.ret)), mean(y.map(x => x.mid))]), y = g.map(x => x[1]), m = mean(y), e = Math.sqrt(mean(y.map(a => (a - m) ** 2)) / y.length), s = [...y].sort((a, b) => b - a);
  console.log(name.padEnd(40), String(v.length).padStart(4), 'fills', String(y.length).padStart(3), 'days | to the middle price', (1e4 * mean(g.map(x => x[2]))).toFixed(0).padStart(4), '| to the bid', (1e4 * m).toFixed(0).padStart(4), '±', (1e4 * e).toFixed(0), `t ${(m / e).toFixed(1)}`, '| a fill', (1e4 * mean(v.map(x => x.ret))).toFixed(0),
    '| years', ['2016', '2017', '2018'].map(k => { const z = g.filter(x => x[0].startsWith(k)); return z.length ? (1e4 * mean(z.map(x => x[1]))).toFixed(0) : '–'; }).join(' '), '| without ten best', (1e4 * mean(s.slice(10))).toFixed(0), '| scatter of a day', (1e4 * e * Math.sqrt(y.length)).toFixed(0));
}
console.log(fills.length, 'fills,', jumped, 'without a quote');
line('every fill, order always resting', fills);
for (const near of [0.01, 0.02, 0.03, 0.04]) line(`order sent within ${100 * near}% of the level`, fills.filter(x => x.closest <= near));
line('no warning within 3%', fills.filter(x => x.closest > 0.03));
const w = fills.filter(x => x.closest <= 0.03);
line('  within 3%, traded 0.1% through', w.filter(x => x.low < -0.001)); line('  within 3%, traded 0.5% through', w.filter(x => x.low < -0.005)); line('  within 3%, less than 0.1% through', w.filter(x => x.low >= -0.001));
line('  within 3%, after a pause', w.filter(x => x.pause)); line('  within 3%, no pause', w.filter(x => !x.pause)); line('  within 3%, busiest 500', w.filter(x => x.place <= 500));
