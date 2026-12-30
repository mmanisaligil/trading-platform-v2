// TRAINING 2020 to 2022, chosen on what was known at H = one hour before the payment. Minute prices. Positive = up.
import fs from 'node:fs';
const MIN = 6e4, ev = JSON.parse(fs.readFileSync(process.argv[2])), cache = new Map();
function day(s, t) {
  const k = `data/vision/1m/${s}/${new Date(t).toISOString().slice(0, 10)}.bin`;
  if (!cache.has(k)) {
    const m = new Map();
    if (fs.existsSync(k)) {
      const b = fs.readFileSync(k), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      for (let i = 0; i < a.length; i += 8) m.set(a[i], a.subarray(i + 1, i + 8));
    }
    cache.set(k, m);
  }
  return cache.get(k);
}
const px = (s, t) => { const m = day(s, t).get(t); return m && m[5] > 0 ? m[0] : NaN; };
const go = (e, a, b) => Math.log(px(e.s, e.H + b * MIN) / px(e.s, e.H + a * MIN));
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map(x => (x - m) ** 2))); };
const med = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
function line(name, E, f) {
  const by = new Map(), all = [];
  for (const e of E) {
    const x = f(e);
    if (!Number.isFinite(x)) continue;
    all.push(x);
    if (!by.has(e.H)) by.set(e.H, []);
    by.get(e.H).push(x);
  }
  if (all.length < 25) { console.log(name.padEnd(44), all.length); return; }
  const d = [...by.values()].map(mean), bp = (x, n) => (1e4 * x).toFixed(0).padStart(n);
  console.log(name.padEnd(44), String(all.length).padStart(5), 'at', String(d.length).padStart(4), '| mean', bp(mean(all), 5), 'mid', bp(med(all), 4), 'sd', bp(sd(all), 4), 'up', `${(100 * all.filter(x => x > 0).length / all.length).toFixed(0)}%`, '| by moment', bp(mean(d), 5), 't', (mean(d) / sd(d) * Math.sqrt(d.length)).toFixed(1).padStart(5));
}
const L = ev.filter(e => e.est < 0), B = L.filter(e => e.est <= -0.005), U = ev.filter(e => e.est >= 0.003);
for (const [a, b] of [[-0.003, -0.002], [-0.005, -0.003], [-0.01, -0.005], [-0.02, -0.01], [-1, -0.02]]) line(`estimate ${100 * a}..${100 * b}%, minute 2 to 59`, L.filter(e => e.est > a && e.est <= b), e => go(e, 2, 59));
console.log('\nestimate -0.5% or less, piece by piece');
for (const [a, b] of [[-55, -30], [-30, 0], [0, 2], [2, 10], [10, 20], [20, 30], [30, 40], [40, 50], [50, 55], [55, 58], [58, 59], [59, 60], [60, 61], [61, 75], [75, 118]]) line(`minute ${a} to ${b}`, B, e => go(e, a, b));
console.log('\nby year');
for (const y of [2020, 2021, 2022]) line(`${y}`, B.filter(e => new Date(e.H).getUTCFullYear() === y), e => go(e, 2, 59));
console.log('\nby the latest premium');
line('latest deeper than average', B.filter(e => e.last < e.est), e => go(e, 2, 59));
line('latest shallower', B.filter(e => e.last >= e.est), e => go(e, 2, 59));
line('latest already above -0.2%', B.filter(e => e.last > -0.002), e => go(e, 2, 59));
line('latest -0.5% or less', B.filter(e => e.last <= -0.005), e => go(e, 2, 59));
line('any average, latest -0.5% or less', L.filter(e => e.last <= -0.005), e => go(e, 2, 59));
console.log('\nby volume');
for (const [a, b] of [[2e6, 1e7], [1e7, 5e7], [5e7, 2e8], [2e8, 1e12]]) line(`$${a / 1e6}m to ${b / 1e6}m`, B.filter(e => e.v >= a && e.v < b), e => go(e, 2, 59));
console.log('\nthrough the payment, payment included');
const paid = B.filter(e => e.r !== null);
line('minute 2 to 61 plus payment', paid, e => go(e, 2, 61) - e.r);
line('minute 2 to 75 plus payment', paid, e => go(e, 2, 75) - e.r);
line('minute 50 to 75 plus payment', paid, e => go(e, 50, 75) - e.r);
console.log('\npayments to shorts, estimate +0.3% and more');
for (const [a, b] of [[2, 30], [30, 59], [2, 59], [60, 61], [61, 118]]) line(`minute ${a} to ${b}`, U, e => go(e, a, b));
