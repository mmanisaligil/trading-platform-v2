// T29 recomputed from the raw hourly files, without any code from lab/crypto: one continuous pass over all hours, coin by coin state kept throughout.
//   node docs/research/2026-12-31-lab/t29-replay.mjs [--result]     without --result only the list of fills is compared with the lab's
import fs from 'node:fs';
const H = 36e5, T0 = Date.UTC(2019, 8, 1), END = Date.UTC(2026, 8, 1), N = (END - T0) / H, NOT = (await import('file:///C:/MM/trading-platform/strategy-selector/lab/crypto/not-coins.js')).NOT_COINS;
const read = (f) => { const b = fs.readFileSync(f); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const coins = [];
for (const f of fs.readdirSync('data/vision/1h')) {
  const sym = f.replace('.bin', ''); if (NOT.has(sym)) continue;
  const a = read(`data/vision/1h/${f}`), c = { sym, o: new Float32Array(N).fill(NaN), l: new Float32Array(N).fill(NaN), c: new Float32Array(N).fill(NaN), q: new Float64Array(N), n: new Float64Array(N), fund: new Float64Array(N + 1), had: new Uint8Array(N + 1) };
  let first = -1, last = -1;
  for (let r = 0; r < a.length; r += 8) { const i = (a[r] - T0) / H; if (i < 0 || i >= N) continue; if (first < 0) first = i; c.o[i] = a[r + 1]; c.l[i] = a[r + 3]; c.c[i] = a[r + 4]; c.q[i] = a[r + 5]; c.n[i] = a[r + 6]; if (a[r + 6] > 0) last = i; }
  if (last < 0) continue;
  Object.assign(c, { first, last });
  if (fs.existsSync(`data/vision/funding/${f}`)) { const g = read(`data/vision/funding/${f}`); for (let r = 0; r < g.length; r += 3) { const i = Math.round((g[r] - T0) / H); if (i >= 0 && i <= N) { c.fund[i] += g[r + 1]; c.had[i] = 1; } } }
  coins.push(c);
}
const fills = [], held = new Map();                        // sym → { until, coin }
let list = [];
for (let h = 720; h < N; h++) {
  if (h % 24 === 0) {
    const able = [];
    for (const c of coins) {
      if (h - 1 > c.last || h - c.first < 721 || !(c.c[h - 1] > 0)) continue;
      let q = 0; for (let j = h - 720; j < h; j++) q += c.q[j];
      let g = false; for (let j = h - 1; j >= Math.max(0, h - 25) && !g; j--) g = !!c.had[j];
      if (q / 30 >= 2e7 && g) able.push([c, q / 30]);
    }
    able.sort((x, y) => y[1] - x[1] || (x[0].sym < y[0].sym ? -1 : 1));
    const today = able.slice(0, 50), stay = [...held].filter(([s, u]) => u > h && !today.some(x => x[0].sym === s)).length;
    list = today.length >= 10 ? today.slice(0, 50 - stay) : [];
  }
  for (const [c, adv] of list) {
    if ((held.get(c.sym) ?? 0) > h || h > c.last || !(c.n[h - 1] > 0)) continue;
    const order = c.c[h - 1] * 0.9;
    if (!(c.l[h] < order * 0.999)) continue;
    let b = h + 5; while (b <= c.last && b < h + 29 && !(c.n[b] > 0)) b++;
    let p = b <= c.last && c.n[b] > 0 ? c.o[b] : NaN, how = 'traded';
    if (!(p > 0)) { let j = Math.min(b, c.last); while (!(c.n[j] > 0)) j--; p = c.c[j]; how = 'last price'; }
    let paid = 0; for (let j = h + 1; j <= Math.min(b, c.last + 1); j++) if (c.fund[j]) paid += c.fund[j] * (c.o[j] > 0 ? c.o[j] : p);
    held.set(c.sym, Math.min(b, c.last + 1));
    fills.push({ sym: c.sym, h, b, how, net: (p - paid) / order - 1 - 0.0002 - (adv >= 1e8 ? 0.0010 : 0.0015) });
  }
}
const { load, day } = await import('file:///C:/MM/trading-platform/strategy-selector/lab/crypto/dips.js'), L = load(), decide = L.make(L.world), zero = L.world.until / H - Math.max(...L.world.coins.map(x => x.first + x.n)), theirs = new Map(), days = new Set();
for (const t of L.times) { const [bet] = decide(L.world.at(t)); if (!bet) continue; days.add(t); for (const x of day(L.world, t, bet).fills) theirs.set(`${x.sym.split('#')[0]} ${zero + L.world.byName.get(x.sym).first + x.i - T0 / H}`, x.ret - x.fee); }
const mine = new Map(fills.filter(x => days.has(T0 + Math.floor(x.h / 24) * 864e5)).map(x => [`${x.sym} ${x.h}`, x.net])), name = (k) => { const [s, h] = k.split(' '); return s + ' ' + new Date(T0 + h * H).toISOString().slice(0, 13); };
console.log('fills here', mine.size, 'in the lab', theirs.size, '· only here:', [...mine.keys()].filter(k => !theirs.has(k)).map(name).join(', ') || 'none', '· only in the lab:', [...theirs.keys()].filter(k => !mine.has(k)).map(name).join(', ') || 'none');
console.log('same fill, result differs by more than 1 bp:', [...mine].filter(([k, v]) => theirs.has(k) && Math.abs(v - theirs.get(k)) > 1e-4).map(([k, v]) => `${name(k)} by ${(1e4 * (v - theirs.get(k))).toFixed(0)}`).join(', ') || 'none');
console.log('sold at the last price:', fills.filter(x => x.how !== 'traded').map(x => name(`${x.sym} ${x.h}`)).join(', '));
if (process.argv.includes('--result')) for (const [n, a, b] of [['2020 to 2023', 0, Date.UTC(2024, 0, 1)], ['2024 to August 2026', Date.UTC(2024, 0, 1), END]]) { const v = [...mine].filter(([k]) => { const t = T0 + k.split(' ')[1] * H; return t >= a && t < b; }).map(x => x[1]); console.log(n, v.length, 'fills, net', (1e4 * v.reduce((x, y) => x + y, 0) / v.length).toFixed(1), 'bp each'); }
