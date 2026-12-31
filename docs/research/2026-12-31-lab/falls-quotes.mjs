// Round 24, direction 1, TRAINING YEARS 2016 TO 2018 ONLY: the version a person could trade. When a stock has traded 7% under its price of the last half hour, it is bought at market in the next minute
// and sold at market 10, 15 or 30 minutes later. First with traded prices, then with real quotes: bought at the ask, sold at the bid (Alpaca, all exchanges).
import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../../tools/lib/alpaca.js';
import { StockPanel } from '../../../lab/stocks/panel.js';
const DIR = 'data/equity/falls', OUT = `${DIR}/training-quotes.json`, W = 7, MIN = 6e4, mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, MARKS = [5, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], HOLD = [10, 15, 30];
const panel = StockPanel.load({ top: 1500 }), idx = new Map(panel.days.map((d, i) => [d.date, i])), fills = [];
for (const f of fs.readdirSync(DIR).filter(x => /^201[678]-\d\d-\d\d\.json$/.test(x)).sort()) {
  const b = fs.readFileSync(`${DIR}/${f.replace('.json', '.bin')}`), all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), i = idx.get(f.slice(0, 10));
  for (const s of JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'))) {
    const a = all.subarray(s.from * W, s.to * W), n = a.length / W, c = panel.byName.get(s.sym); if (n < 30 || !c || !(Math.abs(c.o[i] / c.c[i - 1] - 1) < 0.05)) continue;
    let free = 0, r = 0, price = 0;
    for (let k = 0; k < MARKS.length; k++) {
      const t = MARKS[k], until = MARKS[k + 1] ?? 360; if (t < free) continue;
      while (r < n && a[r * W] + 1 <= t) { price = a[r * W + 4]; r++; }
      if (!(price >= 3)) continue;
      const limit = price * 0.93; let q = r; while (q < n && a[q * W] < until && !(a[q * W + 3] < limit)) q++;
      if (q >= n || a[q * W] >= until) continue;
      const m = a[q * W]; if (q + 1 >= n) break;
      const buy = a[(q + 1) * W + 1], bm = a[(q + 1) * W], out = HOLD.map(h => { let x = q + 2; while (x < n && a[x * W] < bm + h) x++; return x < n ? [a[x * W], a[x * W + 1]] : [a[(n - 1) * W], a[(n - 1) * W + 4]]; });
      fills.push({ id: `${f.slice(0, 10)} ${s.sym} ${bm}`, day: f.slice(0, 10), sym: s.sym, place: s.place, t0: panel.days[i].open, bm, buy, out, wait: bm - m }); free = m + 30;
    }
  }
}
function show(name, get, v = fills) {
  const d = new Map(); for (const x of v) { const y = get(x); if (Number.isFinite(y)) d.set(x.day, [...(d.get(x.day) ?? []), y]); }
  const g = [...d].map(([k, q]) => [k, mean(q)]), y = g.map(x => x[1]), m = mean(y), e = Math.sqrt(mean(y.map(x => (x - m) ** 2)) / y.length), s = [...y].sort((a, b) => b - a), n = [...d.values()].flat();
  console.log(name.padEnd(56), `${n.length} fills ${y.length} days | a day ${(1e4 * m).toFixed(0).padStart(4)} ± ${(1e4 * e).toFixed(0)} t ${(m / e).toFixed(1)} | a fill ${(1e4 * mean(n)).toFixed(0)} | middle ${(1e4 * s[s.length >> 1]).toFixed(0)} | years ${['2016', '2017', '2018'].map(k => { const q = g.filter(x => x[0].startsWith(k)); return q.length ? (1e4 * mean(q.map(x => x[1]))).toFixed(0) : '–'; }).join(' ')} | without ten best ${(1e4 * mean(s.slice(10))).toFixed(0)}`);
}
HOLD.forEach((h, j) => show(`traded prices, next minute, ${h} minutes`, x => x.out[j][1] / x.buy - 1));
if (process.argv[2] === 'quotes') {
  const done = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}; let n = 0;
  async function quote(sym, t) {          // the first complete quote at or after t, within a minute
    const j = await getJSON(`${DATA_HOST}/v2/stocks/${encodeURIComponent(sym)}/quotes?${new URLSearchParams({ start: new Date(t).toISOString(), end: new Date(t + MIN).toISOString(), limit: '50', feed: 'sip', sort: 'asc' })}`);
    const x = (j.quotes ?? []).find(q => q.bp > 0 && q.ap > q.bp); return x ? [x.bp, x.ap, x.bs, x.as] : null;
  }
  for (const x of fills) { if (done[x.id]) continue; done[x.id] = [await quote(x.sym, x.t0 + x.bm * MIN), await quote(x.sym, x.t0 + x.out[0][0] * MIN), await quote(x.sym, x.t0 + x.out[1][0] * MIN)]; if (++n % 100 === 0) { fs.writeFileSync(OUT, JSON.stringify(done)); console.log(n, 'of', fills.length); } }
  fs.writeFileSync(OUT, JSON.stringify(done));
}
if (fs.existsSync(OUT)) {
  const q = JSON.parse(fs.readFileSync(OUT, 'utf8')), have = fills.filter(x => q[x.id]?.every(Boolean)); console.log(have.length, 'of', fills.length, 'with all three quotes');
  const sp = (k) => { const v = have.map(x => { const [b, a] = q[x.id][k]; return 2 * (a - b) / (a + b); }).sort((a, b) => a - b); return `middle ${(1e4 * v[v.length >> 1]).toFixed(0)}, average ${(1e4 * mean(v)).toFixed(0)}, 90% below ${(1e4 * v[Math.floor(0.9 * v.length)]).toFixed(0)}`; };
  console.log('spread at the purchase, bp:', sp(0), '| ten minutes later:', sp(1), '| fifteen:', sp(2));
  [0, 1].forEach(j => { show(`same fills, traded prices, ${HOLD[j]} minutes`, x => x.out[j][1] / x.buy - 1, have); show(`BOUGHT AT THE ASK, SOLD AT THE BID, ${HOLD[j]} minutes`, x => q[x.id][j + 1][0] / q[x.id][0][1] - 1, have); show('  busiest 500 only', x => q[x.id][j + 1][0] / q[x.id][0][1] - 1, have.filter(x => x.place <= 500)); });
}
