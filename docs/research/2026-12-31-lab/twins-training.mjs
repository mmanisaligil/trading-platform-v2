// Round 26, TRAINING YEARS 2021 AND 2022 ONLY: one coin, two perpetuals on Binance, one against USDT and a thin one against BUSD. They must be worth the same.
// Written down before any number: every minute a buy order rests D under, and a sell order D over, the price the USDT contract had when the last minute closed (times the usual ratio of the two, the middle
// of the last 60 minutes in which the thin one traded; at least 10 of them). It is filled only when the thin contract trades THROUGH the price. Orders the market already stood beyond at the start of the
// minute are counted apart: they would have been market orders into a book we can't see. Closed at market in the thin contract at the first trade of the minute H minutes after the fill.
// D = 0.3, 0.5, 0.8, 1.2%; H = 1, 2, 5, 15. One position per coin at a time. Cost 0.12%: 0.02% to rest, 0.05% to leave at market, 0.05% for half a spread in a thin book.
import fs from 'node:fs';
const DIR = 'data/vision/twins', W = 6, MONTHS = (process.argv[2] ?? '2021-01:2022-12').split(':'), COST = 0.0012, DS = [0.003, 0.005, 0.008, 0.012], HS = [1, 2, 5, 15], mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, bp = (x) => (1e4 * x).toFixed(1);
if (MONTHS[1] > '2022-12') throw new Error('training years only');
const load = (s, m) => { const f = `${DIR}/${s}/${m}.bin`; if (!fs.existsSync(f)) return null; const b = fs.readFileSync(f); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const fills = [], share = new Map();
for (const s of fs.readdirSync(DIR).filter(x => /(BUSD|USDC)$/.test(x))) for (const file of fs.readdirSync(`${DIR}/${s}`).filter(f => f.endsWith('.bin')).sort()) {
  const m = file.slice(0, 7); if (m < MONTHS[0] || m > MONTHS[1]) continue;
  const a = load(s, m), b = load(`${s.slice(0, -4)}USDT`, m), n = a.length / W, t0 = Date.parse(`${m}-01T00:00:00Z`); if (!b) continue;
  const free = DS.map(() => [0, 0]), ratios = []; let r = NaN, usd = 0, all = 0;
  for (let i = 0; i < n; i++) usd += a[i * W + 4], all += b[i * W + 4]; share.set(`${s} ${m}`, [usd / (n / 1440), all / (n / 1440)]);
  for (let i = 1; i < n; i++) {
    const p = i - 1; if (a[p * W + 5] > 0 && b[p * W + 5] > 0) { ratios.push([p, a[p * W + 3] / b[p * W + 3]]); }
    while (ratios.length && ratios[0][0] < i - 60) ratios.shift();
    if (!(b[p * W + 3] > 0) || !(a[i * W + 5] > 0) || ratios.length < 10) continue;
    const reach = b[p * W + 3], lo = a[i * W + 2] / reach, hi = a[i * W + 1] / reach; if (lo > 0.9985 && hi < 1.0015 && true) { /* nothing near an order unless the ratio itself is far off */ if (Math.abs(ratios.at(-1)[1] - 1) < 0.001) continue; }
    const v = ratios.map(x => x[1]).sort((x, y) => x - y); r = v[v.length >> 1]; const fair = reach * r;
    for (let d = 0; d < DS.length; d++) for (const side of [1, -1]) {
      const k = side === 1 ? 0 : 1; if (i < free[d][k]) continue;
      const L = fair * (1 - side * DS[d]), open = a[i * W], beyond = side === 1 ? open <= L : open >= L, hit = side === 1 ? a[i * W + 2] < L * 0.9999 : a[i * W + 1] > L * 1.0001; if (!hit) continue;
      const out = HS.map(h => { let x = i + h; while (x < n && !(a[x * W + 5] > 0)) x++; return x < n ? side * (a[x * W] / (beyond ? open : L) - 1) : NaN; });
      const twin = b[(i + 1) * W] > 0 ? side * (b[(i + 1) * W] / reach - 1) : NaN;                      // how far the big contract itself had moved by the end of the minute
      fills.push({ d, side, s, t: t0 + i * 6e4, day: new Date(t0 + i * 6e4).toISOString().slice(0, 10), beyond, out, twin, usd: a[i * W + 4], daily: usd / (n / 1440) }); free[d][k] = i + 16;
    }
  }
}
function line(name, v, J = [0, 1, 2, 3]) {
  if (v.length < 30) return console.log(name.padEnd(34), v.length, 'only');
  console.log(name.padEnd(34), String(v.length).padStart(5), 'fills |', J.map(j => {
    const d = new Map(); for (const x of v) if (Number.isFinite(x.out[j])) d.set(x.day, [...(d.get(x.day) ?? []), x.out[j] - COST]);
    const g = [...d].map(([k, y]) => [k, mean(y)]), y = g.map(x => x[1]), m = mean(y), e = Math.sqrt(mean(y.map(q => (q - m) ** 2)) / y.length), s = [...y].sort((p, q) => q - p), yr = (k) => { const z = g.filter(x => x[0].startsWith(k)); return z.length ? bp(mean(z.map(x => x[1]))) : '–'; };
    return `${HS[j]}m ${y.length}d net ${bp(m)} ± ${bp(e)} (${yr('2021')} ${yr('2022')}; a fill ${bp(mean([...d.values()].flat()))}; –10: ${bp(mean(s.slice(10)))})`;
  }).join(' | '));
}
for (let d = 0; d < DS.length; d++) {
  const v = fills.filter(x => x.d === d); console.log(`\nD = ${100 * DS[d]}%`);
  line('resting orders', v.filter(x => !x.beyond)); line('  buys', v.filter(x => !x.beyond && x.side === 1)); line('  sells', v.filter(x => !x.beyond && x.side === -1)); line('already beyond at the start', v.filter(x => x.beyond));
  const q = v.filter(x => !x.beyond && Number.isFinite(x.twin)); if (q.length > 30) { line('  big contract moved less than D/2', q.filter(x => x.twin > -DS[d] / 2)); line('  big contract moved with it', q.filter(x => x.twin <= -DS[d] / 2)); }
  line('  thin one above $20m a day', v.filter(x => !x.beyond && x.daily > 2e7)); line('  thin one below $20m a day', v.filter(x => !x.beyond && x.daily <= 2e7));
}
const u = [...share.values()]; console.log('\ncontract months', u.length, '| thin contract, dollars a day: middle', Math.round(u.map(x => x[0]).sort((a, b) => a - b)[u.length >> 1] / 1e6), 'm; its share of the pair: middle', (100 * u.map(x => x[0] / x[1]).sort((a, b) => a - b)[u.length >> 1]).toFixed(1), '%');
