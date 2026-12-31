// Round 24, direction 1, TRAINING YEARS 2016 TO 2018 ONLY: resting buy orders far below the price of US stocks, bought and sold the same day.
// Versions fixed before any result was seen: depth 7% or 10% under the last price at every half hour; sold after 60 minutes or at the last price of the day; the 500 or the 1,500 busiest stocks.
// Order: placed at 09:35, 10:00, 10:30 … 15:00 at (1 − depth) × the last price before, good until the next half hour, one fill a stock and half hour, no new order while the stock is held.
// Filled when a later minute trades below the order (not merely at it). If that minute opens below the order, as after a trading pause, the fill is at that opening price: a resting order takes part in the reopening.
// Sold at the first price at or after the time. No trade after that: the last price of the day, and a stock that never trades again that day is counted at half its price.
// Costs: the way in none, the way out half a spread: 0.10% for places 1 to 500, 0.25% below. Fractions of a cent and fees are far smaller.
import fs from 'node:fs';
const DIR = 'data/equity/falls', W = 7, mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, bp = (x) => (1e4 * x).toFixed(0).padStart(5), MARKS = [5, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
const fills = [];
for (const f of fs.readdirSync(DIR).filter(x => /^201[678]-\d\d-\d\d\.json$/.test(x)).sort()) {
  const b = fs.readFileSync(`${DIR}/${f.replace('.json', '.bin')}`), all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  for (const s of JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'))) {
    const a = all.subarray(s.from * W, s.to * W), n = a.length / W; if (n < 30) continue;
    const end = Math.max(a[(n - 1) * W] + 1, 200), last = a[(n - 1) * W + 4];
    for (const depth of [0.07, 0.10]) for (const hold of [60, 999]) {
      let free = 0, r = 0, price = 0;
      for (let k = 0; k < MARKS.length; k++) {
        const t = MARKS[k], until = MARKS[k + 1] ?? 360; if (t < free) continue;
        while (r < n && a[r * W] + 1 <= t) { price = a[r * W + 4]; r++; }                              // a minute is known when it is over
        if (!(price >= 3)) continue;
        const limit = price * (1 - depth); let q = r;
        while (q < n && a[q * W] < until && !(a[q * W + 3] < limit)) q++;
        if (q >= n || a[q * W] >= until) continue;
        const m = a[q * W], buy = Math.min(limit, a[q * W + 1]), pause = q > 0 && m - a[(q - 1) * W] >= 5, out = hold === 999 ? Infinity : m + hold;
        let x = q + 1; while (x < n && a[x * W] < out) x++;
        const sell = hold === 999 || x >= n ? (n - 1 > q ? last : last * 0.5) : a[x * W + 1];
        let low = Infinity; for (let y = q + 1; y < Math.min(x, n); y++) low = Math.min(low, a[y * W + 3]);
        fills.push({ day: f.slice(0, 10), sym: s.sym, place: s.place, depth, hold, m, ret: sell / buy - 1, cost: s.place <= 500 ? 0.001 : 0.0025, pause, worst: low / buy - 1, dollars: a[q * W + 4] * a[q * W + 5], open: m < 30 });
        free = hold === 999 ? 1e9 : m + hold; void end;
      }
    }
  }
}
function show(name, v) {
  if (v.length < 20) return console.log(name.padEnd(46), v.length, 'fills, too few');
  const d = new Map(); for (const x of v) d.set(x.day, [...(d.get(x.day) ?? []), x.ret - x.cost]);
  const y = [...d.values()].map(mean), m = mean(y), e = Math.sqrt(mean(y.map(x => (x - m) ** 2)) / y.length), s = [...y].sort((a, b) => b - a), by = ['2016', '2017', '2018'].map(k => { const q = [...d].filter(([t]) => t.startsWith(k)).map(x => mean(x[1])); return q.length ? bp(mean(q)) : '  –'; });
  console.log(name.padEnd(46), `${String(v.length).padStart(5)} fills ${String(y.length).padStart(4)} days | net a day ${bp(m)} ± ${bp(e)} t ${(m / e).toFixed(1).padStart(4)} | middle ${bp(s[s.length >> 1])} | a fill ${bp(mean(v.map(x => x.ret - x.cost)))} | ${by.join(' ')} | without best ten days ${bp(mean(s.slice(10)))} | 1% worst fills below ${bp([...v].sort((a, b) => a.ret - b.ret)[Math.floor(v.length / 100)].ret)}`);
}
for (const depth of [0.07, 0.10]) for (const hold of [60, 999]) for (const top of [500, 1500]) show(`${100 * depth}% under, ${hold === 999 ? 'to the close' : 'one hour'}, busiest ${top}`, fills.filter(x => x.depth === depth && x.hold === hold && x.place <= top));
console.log('\nparts of 7%, one hour, 1,500 stocks');
const p = fills.filter(x => x.depth === 0.07 && x.hold === 60);
for (const [n, g] of [['filled before 10:00', x => x.open], ['filled later', x => !x.open], ['at a reopening or after 5 silent minutes', x => x.pause], ['no pause', x => !x.pause], ['alone that day (up to 3 fills)', null], ['days with more than 10 fills', null]]) { if (g) show(n, p.filter(g)); else { const c = {}; p.forEach(x => { c[x.day] = (c[x.day] ?? 0) + 1; }); show(n, p.filter(x => (n.startsWith('alone') ? c[x.day] <= 3 : c[x.day] > 10))); } }
fs.writeFileSync('data/equity/falls/training-fills.txt', fills.map(x => JSON.stringify(x)).join('\n'));
