// T29 on one-minute prices: fetches the days of every fill (public Binance archive), then replays each fill minute by minute.
//   node docs/research/2026-12-31-lab/t29-minutes.mjs
import fs from 'node:fs';
const R = 'file:///C:/MM/trading-platform/strategy-selector/', { load, day, RULE } = await import(R + 'lab/crypto/dips.js'), { FILES, get, pool, unzip } = await import(R + 'lab/crypto/archive.js'), { meanTest } = await import(R + 'lab/core/judge.js');
const H = 36e5, D = 24 * H, DIR = 'data/vision/1m', COLS = [0, 1, 2, 3, 4, 7, 8, 10], iso = (t) => new Date(t).toISOString().slice(0, 10), L = load(), decide = L.make(L.world), zero = L.world.until - Math.max(...L.world.coins.map(x => x.first + x.n)) * H;
const fills = [], days = [];
for (const t of L.times) { const [b] = decide(L.world.at(t)); if (!b) continue; days.push(t); for (const x of day(L.world, t, b).fills) { const c = L.world.byName.get(x.sym); fills.push({ t, sym: x.sym.split('#')[0], at: zero + (c.first + x.i) * H, out: zero + (c.first + x.b) * H, order: c.c[x.i - 1] * 0.9, fee: x.fee, lab: x.ret, paid: (c.bill[x.b] - c.bill[x.i]) / (c.c[x.i - 1] * 0.9) }); } }
const want = [...new Set(fills.flatMap(f => [f.at, Math.min(f.out, L.world.until - 1)].map(t => `${f.sym}/${iso(t)}`)))], todo = want.filter(k => !fs.existsSync(`${DIR}/${k}.bin`));
console.log(fills.length, 'fills,', want.length, 'coin days,', todo.length, 'to fetch');
let done = 0, none = 0;
await pool(todo, 8, async (k) => {
  const [sym, d] = k.split('/'), buf = await get(`${FILES}data/futures/um/daily/klines/${sym}/1m/${sym}-1m-${d}.zip`), rows = [];
  if (!buf) none++; else for (const line of unzip(buf).split('\n')) if (/^\d/.test(line)) { const f = line.split(','); rows.push(...COLS.map(c => Number(f[c]))); }
  fs.mkdirSync(`${DIR}/${sym}`, { recursive: true }); fs.writeFileSync(`${DIR}/${k}.bin`, Buffer.from(Float64Array.from(rows).buffer));
  if (++done % 500 === 0) console.log(done, 'of', todo.length);
});
if (todo.length) console.log('fetched,', none, 'without a file');
const cache = new Map(), bars = (k) => { if (!cache.has(k)) { const p = `${DIR}/${k}.bin`, b = fs.existsSync(p) ? fs.readFileSync(p) : Buffer.alloc(0), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m = new Map(); for (let r = 0; r < a.length; r += 8) m.set(a[r], r); cache.set(k, { a, m }); if (cache.size > 400) cache.delete(cache.keys().next().value); } return cache.get(k); };
const bar = (sym, t) => { const { a, m } = bars(`${sym}/${iso(t)}`), r = m.get(t); return r === undefined ? null : { o: a[r + 1], h: a[r + 2], l: a[r + 3], c: a[r + 4], q: a[r + 5] }; };
// Variants: the order is live from minute `from` of the hour; the price has to go `thru` beyond it; sold `late` minutes after the hour, at that minute's low when `worst`.
const variants = { 'as locked': {}, 'order live from minute 1 on': { from: 1 }, 'order live from minute 5 on': { from: 5 }, 'live from minute 1, sold 10 min late': { from: 1, late: 10 }, 'live from minute 1, sold at the low of the minute': { from: 1, worst: true }, 'live from minute 1, $1,000 must trade below the order': { from: 1, money: 1000 }, 'live from minute 1, half the minute below the order': { from: 1, stay: true } };
const rows = {}; let missing = 0, off = 0; const mark = new Map();
fills.sort((x, y) => x.at - y.at);
for (const f of fills) {
  const m = []; for (let t = f.at; t < f.at + H; t += 6e4) m.push(bar(f.sym, t));
  if (m.every(x => !x)) { missing++; continue; }
  if (!m.some(x => x && x.l < f.order * (1 - RULE.through) * 1.00001)) off++;
  for (const [n, v] of Object.entries(variants)) {
    const k = m.findIndex((x, i) => x && i >= (v.from ?? 0) && x.o > 0 && (v.from && i === v.from ? x.o > f.order : true) && x.l < f.order * (1 - RULE.through) * 1.00001 && (!v.stay || x.c < f.order || m[i + 1]?.o < f.order));
    if (k < 0) continue;
    if (v.money && !(m.slice(k).reduce((s, x) => s + (x && x.l < f.order ? x.q * Math.min(1, (f.order - x.l) / Math.max(x.h - x.l, 1e-12)) : 0), 0) >= v.money * 20)) continue;
    const e = bar(f.sym, f.out + (v.late ?? 0) * 6e4), p = e ? (v.worst ? e.l : e.o) : f.order * (1 + f.lab + f.paid);
    (rows[n] ??= []).push({ t: f.t, x: p / f.order - 1 - f.paid - f.fee });
    if (n === 'as locked') for (let t = f.at + k * 6e4; t < f.out; t += 6e4) { const y = bar(f.sym, t); if (y) mark.set(t, (mark.get(t) ?? 0) + (y.c / f.order - 1) / 50); }
  }
}
console.log('fills without minute prices', missing, '· minute prices never reach the order', off);
const S = Date.UTC(2024, 0, 1), S25 = Date.UTC(2025, 0, 1);
for (const [n, v] of Object.entries(rows)) { const by = new Map(days.map(t => [t, 0])); for (const x of v) by.set(x.t, by.get(x.t) + x.x / 50); const f = (a, b) => { const d = days.filter(t => t >= a && t < b).map(t => by.get(t)), k = v.filter(x => x.t >= a && x.t < b), r = meanTest(d, { block: 14, iters: 20000 }); return `${(1e4 * r.mean).toFixed(1).padStart(6)} ± ${(1e4 * r.se).toFixed(1)} (${k.length} fills, ${(1e4 * k.reduce((s, x) => s + x.x, 0) / k.length).toFixed(0)} each)`; }; console.log(n.padEnd(54), '|', f(0, S), '|', f(S, Infinity), '|', f(S25, Infinity)); }
// The account minute by minute: closed results so far plus open positions at the minute's close. One year's profit is not added to the size.
const closed = [...rows['as locked']], low = [...mark].sort((a, b) => a[1] - b[1]); let shown = 0; const seen = new Set(); console.log('deepest open losses, % of the account:', low.filter(([t]) => { const k = iso(t); if (seen.has(k) || shown > 9) return false; seen.add(k); shown++; return true; }).map(([t, v]) => `${new Date(t).toISOString().slice(0, 16)} ${(100 * v).toFixed(1)}`).join(', '), '·', closed.length, 'fills');
