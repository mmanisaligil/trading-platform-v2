// Separate count for the sealed months, from the raw files: coins, groups, ranges and shares. Shares no code with range.mjs or sealed.mjs; uses only the numbers of repair.json.
import fs from 'node:fs';
const k = JSON.parse(fs.readFileSync(new URL('repair.json', import.meta.url))), h = 36e5, D = 24 * h, A = Date.UTC(2026, 8, 4), Z = Date.UTC(2027, 0, 1), START = Date.UTC(2026, 3, 1), N = (Z - START) / h, coins = [];
for (const f of fs.readdirSync('data/sealed-2026-09').filter(x => x.endsWith('.bin'))) {
  const c = { s: f.slice(0, -8), hi: new Float64Array(N), lo: new Float64Array(N), cl: new Float64Array(N), v: new Float64Array(N), born: Infinity };
  let jump = null;
  for (const dir of ['data/vision/1h/', 'data/sealed-2026-09/']) {
    const b = fs.readFileSync(dir + f);
    for (let p = 0; p < b.length; p += 64) {
      const t = b.readDoubleLE(p), cl = b.readDoubleLE(p + 32); if (!(b.readDoubleLE(p + 48) > 0)) continue;
      // A contract that came back after a halt at another scale counts as new from that hour.
      if (jump && t - jump[0] > 6 * h && Math.abs(Math.log(b.readDoubleLE(p + 8) / jump[1])) > 0.5) c.born = t;
      if (!jump || t > jump[0]) jump = [t, cl];
      c.born = Math.min(c.born, t); const i = (t - START) / h; if (i >= 0) { c.hi[i] = b.readDoubleLE(p + 16); c.lo[i] = b.readDoubleLE(p + 24); c.cl[i] = cl; c.v[i] = b.readDoubleLE(p + 40); }
    }
  }
  coins.push(c);
}
const got = {}, add = (g, m, x) => { const e = (got[`${g} ${m}`] ??= [0, 0]); e[0] += x; e[1]++; };
for (let t = A; t < Z; t += D) {
  const i = (t - START) / h, day = [];
  for (const c of coins) { if (t - c.born < 121 * D || !(c.cl[i - 1] > 0)) continue; let v = 0; for (let j = i - 720; j < i; j++) v += c.v[j]; day.push([v, c]); }
  day.sort((x, y) => y[0] - x[0]);
  const top = day.slice(0, 50).map(([, c]) => {
    const q = [24, 168, 720].map(n => { let s = 0, m = 0; for (let j = i - n; j < i; j++) if (c.cl[j] > 0 && c.cl[j - 1] > 0) { s += Math.log(c.cl[j] / c.cl[j - 1]) ** 2; m++; } return s / m; });
    const now = (q[0] + q[1] + q[2]) / 3, next = Math.exp(k.weights.constant + k.weights.day * Math.log(q[0]) + k.weights.week * Math.log(q[1]) + k.weights.month * Math.log(q[2])), p = c.cl[i - 1];
    let far = 0; for (let j = i; j < i + 24; j++) if (c.cl[j] > 0) far = Math.max(far, Math.log(c.hi[j] / p), Math.log(p / c.lo[j]));
    return { s: c.s, now, plain: far <= Math.sqrt(now * 24) * k.factorPlain, fitted: far <= Math.sqrt(next * 24) * k.factorFitted };
  }).sort((x, y) => x.now - y.now);
  top.forEach((r, n) => { for (const m of ['plain', 'fitted']) { add('all', m, r[m]); if (n < 10) add('calm', m, r[m]); if (n >= 40) add('wild', m, r[m]); if (r.s === 'BTC') add('btc', m, r[m]); if (r.s === 'ETH') add('eth', m, r[m]); } });
}
const { shares } = JSON.parse(fs.readFileSync(new URL('result-sealed.json', import.meta.url)));
for (const [g, [a, b]] of Object.entries(got)) { const [name, m] = g.split(' '); console.log(g.padEnd(12), `${a} of ${b}: ${(100 * a / b).toFixed(2)}, program ${(100 * shares[m][name]).toFixed(2)}`); }
