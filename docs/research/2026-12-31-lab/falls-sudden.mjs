// Round 24, direction 1, TRAINING YEARS 2016 TO 2018 ONLY (falls-near.mjs showed that the rebound sits in falls without warning): a sudden fall within one minute, bought at market in the next minute.
// Trigger, all known at the end of minute m: its closing price lies D under the close of the minute with a trade before it, and at least 7% under the higher of the day's high so far and the last close
// (that second condition is what the files on disk cover). Price $3 or more, minute 5 to 360, one trade per stock and half hour. D = 3, 4, 5%. Sold 5, 10, 15, 30 minutes later. Traded prices first.
//   node falls-sudden.mjs           traded prices
//   node falls-sudden.mjs quotes    also fetches real quotes for D = 3%: bought at the ask, sold at the bid
import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../../tools/lib/alpaca.js';
import { StockPanel } from '../../../lab/stocks/panel.js';
const DIR = 'data/equity/falls', OUT = `${DIR}/training-sudden-quotes.json`, W = 7, MIN = 6e4, HOLD = [5, 10, 15, 30], mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const panel = StockPanel.load({ top: 1500 }), idx = new Map(panel.days.map((d, i) => [d.date, i])), hits = [];
for (const f of fs.readdirSync(DIR).filter(x => /^201[678]-\d\d-\d\d\.json$/.test(x)).sort()) {
  const b = fs.readFileSync(`${DIR}/${f.replace('.json', '.bin')}`), all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), day = f.slice(0, 10), i = idx.get(day);
  for (const s of JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'))) {
    const a = all.subarray(s.from * W, s.to * W), n = a.length / W, c = panel.byName.get(s.sym); if (n < 30 || !c) continue;
    const gap = c.o[i] / c.c[i - 1] - 1, last = a[1] / (1 + gap); let high = Math.max(a[2], last), free = 0;           // last close in the prices of the day, whatever splits came later
    for (let q = 1; q < n - 1; q++) {
      const m = a[q * W], drop = a[q * W + 4] / a[(q - 1) * W + 4] - 1, since = m - a[(q - 1) * W]; high = Math.max(high, a[q * W + 2]);
      if (m < 5 || m >= 360 || m < free || a[q * W + 4] < 3 || !(drop <= -0.03) || !(a[q * W + 4] <= 0.93 * high)) continue;
      const bm = a[(q + 1) * W], buy = a[(q + 1) * W + 1]; free = m + 30;
      const out = HOLD.map(h => { let x = q + 2; while (x < n && a[x * W] < bm + h) x++; return x < n ? [a[x * W], a[x * W + 1]] : [a[(n - 1) * W], a[(n - 1) * W + 4]]; });
      hits.push({ id: `${day} ${s.sym} ${bm}`, day, sym: s.sym, place: s.place, t0: panel.days[i].open, gap, drop, since, bm, wait: bm - m, buy, out, usd: a[q * W + 4] * a[q * W + 5] });
    }
  }
}
function line(name, v, get = (x, j) => x.out[j][1] / x.buy - 1, J = [0, 1, 2, 3]) {
  if (v.length < 10) return console.log(name, v.length, 'only');
  console.log(name.padEnd(44), String(v.length).padStart(4), 'trades |', J.map(j => {
    const d = new Map(); for (const x of v) d.set(x.day, [...(d.get(x.day) ?? []), get(x, j)]); const g = [...d].map(([k, y]) => [k, mean(y)]), y = g.map(x => x[1]), m = mean(y), e = Math.sqrt(mean(y.map(a => (a - m) ** 2)) / y.length), s = [...y].sort((a, b) => b - a);
    return `${HOLD[j]}m ${y.length}d ${(1e4 * m).toFixed(0)} ± ${(1e4 * e).toFixed(0)} (${['2016', '2017', '2018'].map(k => { const z = g.filter(x => x[0].startsWith(k)); return z.length ? (1e4 * mean(z.map(x => x[1]))).toFixed(0) : '–'; }).join(' ')}; –10: ${(1e4 * mean(s.slice(10))).toFixed(0)})`;
  }).join(' | '));
}
const quiet = (x) => Math.abs(x.gap) < 0.05;
for (const D of [0.03, 0.04, 0.05]) { const v = hits.filter(x => x.drop <= -D); line(`fall of ${100 * D}% in a minute, all`, v); line('  opened within 5% of the last close', v.filter(quiet)); line('  gap of 5% or more', v.filter(x => !quiet(x))); }
const v3 = hits.filter(quiet);
line('3%, no gap, trade in the minute before', v3.filter(x => x.since === 1)); line('3%, no gap, five minutes silent before', v3.filter(x => x.since >= 5)); line('3%, no gap, five minutes silent after', v3.filter(x => x.wait >= 5));
line('3%, no gap, before 10:00', v3.filter(x => x.bm < 30)); line('3%, no gap, after 10:00', v3.filter(x => x.bm >= 30)); line('3%, no gap, busiest 500', v3.filter(x => x.place <= 500));
const u = v3.map(x => x.usd).sort((a, b) => a - b); console.log('dollars traded in the minute of the fall: tenth', Math.round(u[u.length / 10 | 0]), 'middle', Math.round(u[u.length >> 1]));
if (process.argv[2] === 'quotes') {
  const done = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}; let n = 0;
  async function quote(sym, t) {
    const j = await getJSON(`${DATA_HOST}/v2/stocks/${encodeURIComponent(sym)}/quotes?${new URLSearchParams({ start: new Date(t).toISOString(), end: new Date(t + MIN).toISOString(), limit: '50', feed: 'sip', sort: 'asc' })}`);
    const x = (j.quotes ?? []).find(q => q.bp > 0 && q.ap > q.bp); return x ? [x.bp, x.ap, x.bs, x.as] : null;
  }
  const save = () => fs.writeFileSync(OUT, JSON.stringify(done));
  for (const x of v3) { if (done[x.id]) continue; done[x.id] = [await quote(x.sym, x.t0 + x.bm * MIN), await quote(x.sym, x.t0 + x.out[1][0] * MIN), await quote(x.sym, x.t0 + x.out[2][0] * MIN)]; if (++n % 100 === 0) { save(); console.log(n, 'of', v3.length); } }
  save();
  const have = v3.filter(x => done[x.id]?.every(Boolean)), sp = have.map(x => 2e4 * (done[x.id][0][1] - done[x.id][0][0]) / (done[x.id][0][1] + done[x.id][0][0])).sort((a, b) => a - b);
  console.log(have.length, 'of', v3.length, 'with quotes; spread at the purchase: middle', sp[sp.length >> 1].toFixed(0), 'average', mean(sp).toFixed(0));
  line('same trades, traded prices', have, undefined, [1, 2]);
  for (const D of [0.03, 0.04, 0.05]) line(`ASK TO BID, fall of ${100 * D}%`, have.filter(x => x.drop <= -D), (x, j) => done[x.id][j][0] / done[x.id][0][1] - 1, [1, 2]);
}
