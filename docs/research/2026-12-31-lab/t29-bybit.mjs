// The T29 rule on Bybit's own prices, volumes and funding (the coins that both exchanges list). After the result, for information.
//   node docs/research/2026-12-31-lab/t29-bybit.mjs
import fs from 'node:fs';
const R = 'file:///C:/MM/trading-platform/strategy-selector/', { meanTest } = await import(R + 'lab/core/judge.js'), NOT = (await import(R + 'lab/crypto/not-coins.js')).NOT_COINS;
const H = 36e5, T0 = Date.UTC(2020, 0, 1), END = Date.UTC(2026, 8, 1), N = (END - T0) / H, read = (f) => { const b = fs.readFileSync(f); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const coins = [];
for (const f of fs.readdirSync('data/bybit/1h')) {
  const sym = f.replace('.bin', ''); if (NOT.has(sym) || !fs.existsSync(`data/bybit/funding/${f}`)) continue;
  const a = read(`data/bybit/1h/${f}`), g = read(`data/bybit/funding/${f}`), c = { sym, o: new Float32Array(N).fill(NaN), l: new Float32Array(N), c: new Float32Array(N), q: new Float64Array(N), fund: new Map(), first: -1, last: -1 };
  for (let r = 0; r < a.length; r += 6) { const i = (a[r] - T0) / H; if (i < 0 || i >= N) continue; if (c.first < 0) c.first = i; c.o[i] = a[r + 1]; c.l[i] = a[r + 3]; c.c[i] = a[r + 4]; c.q[i] = a[r + 5]; if (a[r + 5] > 0) c.last = i; }
  for (let r = 0; r < g.length; r += 2) c.fund.set(Math.round((g[r] - T0) / H), g[r + 1]);
  if (c.last > 0) coins.push(c);
}
const at = (t) => (t - T0) / H, parts = [['2020–23', 0, at(Date.UTC(2024, 0, 1))], ['2024', at(Date.UTC(2024, 0, 1)), at(Date.UTC(2025, 0, 1))], ['2025–Aug 26', at(Date.UTC(2025, 0, 1)), N], ['2024–Aug 26', at(Date.UTC(2024, 0, 1)), N]];
export function run({ below = 0.1, through = 0.001, hold = 5, slip = 0 } = {}) {
  const fills = [], held = new Map(), days = []; let list = [];
  for (let h = 720; h < N; h++) {
    if (h % 24 === 0) {
      const able = []; for (const c of coins) { if (h - 1 > c.last || h - c.first < 720) continue; let q = 0; for (let j = h - 720; j < h; j++) q += c.q[j]; if (q / 30 >= 2e7) able.push([c, q / 30]); }
      able.sort((x, y) => y[1] - x[1]); const today = able.slice(0, 50), stay = [...held].filter(([s, u]) => u > h && !today.some(x => x[0].sym === s)).length; list = today.length >= 10 ? today.slice(0, 50 - stay) : []; if (list.length) days.push(h);
    }
    for (const [c, adv] of list) {
      if ((held.get(c.sym) ?? 0) > h || h > c.last || !(c.q[h - 1] > 0) || !(c.q[h] > 0)) continue;
      const order = c.c[h - 1] * (1 - below); if (!(c.l[h] < order * (1 - through))) continue;
      let b = h + hold; while (b <= c.last && b < h + hold + 24 && !(c.q[b] > 0)) b++;
      let j = Math.min(b, c.last); while (!(c.q[j] > 0)) j--; const p = b <= c.last && c.q[b] > 0 ? c.o[b] : c.c[j];
      let paid = 0; for (let k = h + 1; k <= Math.min(b, c.last); k++) if (c.fund.has(k)) paid += c.fund.get(k) * c.o[k];
      held.set(c.sym, b); fills.push({ sym: c.sym, h, x: (p - paid) / order - 1 - 0.0002 - (adv >= 1e8 ? 0.0010 : 0.0015) - slip });
    }
  }
  return { fills, days };
}
const show = (name, r) => console.log(name.padEnd(28), parts.map(([n, a, b]) => { const by = new Map(r.days.filter(d => d >= a && d < b).map(d => [d, 0])), v = r.fills.filter(f => f.h >= a && f.h < b); for (const f of v) { const d = Math.floor(f.h / 24) * 24; if (by.has(d)) by.set(d, by.get(d) + f.x / 50); } const t = meanTest([...by.values()], { block: 14, iters: 20000 }); return `${n}: ${(1e4 * t.mean).toFixed(1)} ± ${(1e4 * t.se).toFixed(1)} bp a day, ${v.length} fills ${(1e4 * v.reduce((s, f) => s + f.x, 0) / v.length).toFixed(0)}`; }).join(' · '));
console.log(coins.length, 'contracts'); const base = run(); show('as locked', base); show('double cost', run({ slip: 0.0014 })); show('0.5% beyond', run({ through: 0.005 })); show('1% beyond', run({ through: 0.01 })); show('12 hours', run({ hold: 12 }));
