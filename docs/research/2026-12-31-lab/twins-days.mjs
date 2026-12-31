// Round 26: on which contract-days could an order that follows the big contract within seconds have been filled at all? Counts only, no return. From minute bars: the thin contract's low lies D under
// the highest price of the big one in this minute or the last (times the usual ratio), or its high D over the lowest. Writes the list for the tick test.
//   node twins-days.mjs <first month> <last month> <D, for the list> <out.json>
import fs from 'node:fs';
const DIR = 'data/vision/twins', W = 6, [from, to, listD, out] = process.argv.slice(2), DS = [0.005, 0.008, 0.012, 0.02], count = {}, list = [];
const load = (s, m) => { const f = `${DIR}/${s}/${m}.bin`; if (!fs.existsSync(f)) return null; const b = fs.readFileSync(f); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
for (const s of fs.readdirSync(DIR).filter(x => /(BUSD|USDC)$/.test(x))) for (const file of fs.readdirSync(`${DIR}/${s}`).filter(f => f.endsWith('.bin')).sort()) {
  const m = file.slice(0, 7); if (m < from || m > to) continue;
  const a = load(s, m), b = load(`${s.slice(0, -4)}USDT`, m); if (!b) continue;
  const n = a.length / W, t0 = Date.parse(`${m}-01T00:00:00Z`), ratios = [], hits = new Map();
  for (let i = 2; i < n; i++) {
    const p = i - 1; if (a[p * W + 5] > 0 && b[p * W + 5] > 0) ratios.push([p, a[p * W + 3] / b[p * W + 3]]);
    while (ratios.length && ratios[0][0] < i - 60) ratios.shift();
    if (!(b[i * W + 5] > 0) || !(b[p * W + 5] > 0) || !(a[i * W + 5] > 0) || ratios.length < 10) continue;
    const top = Math.max(b[i * W + 1], b[p * W + 1]), low = Math.min(b[i * W + 2], b[p * W + 2]), far = Math.max(1 - a[i * W + 2] / top, a[i * W + 1] / low - 1); if (far < 0.003) continue;
    const v = ratios.map(x => x[1]).sort((x, y) => x - y), r = v[v.length >> 1], x = Math.max(1 - a[i * W + 2] / (top * r), a[i * W + 1] / (low * r) - 1), d = Math.floor(i / 1440);
    if (x >= DS[0]) hits.set(d, Math.max(hits.get(d) ?? 0, x));
  }
  for (const [d, x] of hits) { const y = (count[m.slice(0, 4)] ??= {}); for (const D of DS) if (x >= D) y[D] = (y[D] ?? 0) + 1; if (x >= Number(listD)) list.push([s, new Date(t0 + d * 864e5).toISOString().slice(0, 10)]); }
}
console.log('contract-days on which a fill was possible, by distance', JSON.stringify(count));
if (out) fs.writeFileSync(out, JSON.stringify(list));
