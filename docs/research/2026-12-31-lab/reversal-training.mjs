// TRAINING 2016 to 2018, UPPER BOUND: the signal uses the closing auction price at which it would also trade. Reversal of 1, 3, 5 days of moves against the market, from auction to auction.
const { Auctions, places } = await import('file:///C:/MM/trading-platform/strategy-selector/lab/stocks/tug.js');
const w = Auctions.load(), D = w.days, mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map(x => (x - m) ** 2))); };
const st = (v) => `${(1e4 * mean(v)).toFixed(1).padStart(5)} t ${(mean(v) / sd(v) * Math.sqrt(v.length)).toFixed(1).padStart(4)} sd ${(1e4 * sd(v)).toFixed(0).padStart(3)}`;
const out = {}, yr = {}; const add = (k, y, x) => { (out[k] ??= []).push(x); ((yr[k] ??= {})[y] ??= []).push(x); };
for (let i = 80; i + 5 < D.length && D[i + 5].date < '2019'; i++) {
  const v = w.panel.at(D[i].open - 1), list = v.liquid(2000).filter(n => n.ac[i] > 5 && Number.isFinite(n.night[i + 1]) && Number.isFinite(n.day[i + 1])), y = D[i].date.slice(0, 4);
  const ret = (n, a, b) => Math.log(n.c[b] / n.c[a]), risk = (n) => { let s = 0, k = 0; for (let j = i - 62; j < i; j++) { const r = ret(n, j - 1, j); if (Number.isFinite(r)) { s += r * r; k++; } } return Math.sqrt(s / k); };
  const vol = mean(list.map(n => n.v[i] / (mean(Array.from(n.v.slice(i - 20, i))) || 1)));
  for (const [nm, a, b] of [['all 2000', 0, 2000], ['busiest 500', 0, 500], ['1001 to 2000', 1000, 2000]]) for (const h of [1, 3, 5]) {
    const L = list.slice(a, b).map(n => ({ n, r: ret(n, i - h, i), s: risk(n) })).filter(o => Number.isFinite(o.r) && o.s > 0.003), m = mean(L.map(o => o.r)); for (const o of L) o.z = (o.r - m) / o.s / Math.sqrt(h);
    const o = L.sort((p, q) => p.z - q.z), gain = (l, f) => mean(l.map(x => f(x.n))), night = (n) => n.night[i + 1], next = (n) => n.night[i + 1] + n.day[i + 1], five = (n) => ret(n, i, i + 5);
    for (const [en, e] of [['50', 50], ['2%', Math.round(L.length * 0.02)]]) { const lo = o.slice(0, e), hi = o.slice(-e); for (const [fn, f] of [['night', night], ['one day', next], ['five days', five]]) { const g = (gain(lo, f) - gain(hi, f)) / 2; if (Number.isFinite(g)) add(`${nm}, ${h}-day move, ${en} a side, held ${fn}`, y, g); } }
  }
}
for (const [k, v] of Object.entries(out)) console.log(k.padEnd(56), st(v), '| years', Object.values(yr[k]).map(q => (1e4 * mean(q)).toFixed(1)).join(' '));
