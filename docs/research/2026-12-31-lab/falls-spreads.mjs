// Round 24, direction 1, TRAINING YEARS 2016 TO 2018 ONLY: what is left of the falls trade after the real spread, and does a narrow spread at the purchase, which a buyer sees, help?
// Reads what falls-quotes.mjs saved. The three groups of spreads were set before the numbers: up to 15 bp, up to 30 bp, up to 60 bp.
import fs from 'node:fs';
const Q = JSON.parse(fs.readFileSync('data/equity/falls/training-quotes.json', 'utf8')), mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const rows = Object.entries(Q).filter(([, q]) => q.every(Boolean)).map(([id, q]) => ({ day: id.slice(0, 10), sym: id.split(' ')[1], q, spread: (q[0][1] - q[0][0]) / ((q[0][1] + q[0][0]) / 2) }));
const mid = (x) => (x[0] + x[1]) / 2;
function line(name, v) {
  for (const [j, h] of [[1, 10], [2, 15]]) {
    const day = (f) => { const d = new Map(); for (const x of v) d.set(x.day, [...(d.get(x.day) ?? []), f(x)]); return [...d].map(([k, y]) => [k, mean(y)]); };
    const g = day(x => mid(x.q[j]) / mid(x.q[0]) - 1).map(x => x[1]), net = day(x => x.q[j][0] / x.q[0][1] - 1), y = net.map(x => x[1]), m = mean(y), e = Math.sqrt(mean(y.map(a => (a - m) ** 2)) / y.length), s = [...y].sort((a, b) => b - a);
    console.log(name.padEnd(28), `${h}m`, String(v.length).padStart(4), 'trades', String(y.length).padStart(3), 'days | middle price to middle price', (1e4 * mean(g)).toFixed(0).padStart(4), '| cost', (1e4 * (mean(g) - m)).toFixed(0).padStart(3), '| ask to bid', (1e4 * m).toFixed(0).padStart(4), '±', (1e4 * e).toFixed(0), `t ${(m / e).toFixed(1)}`,
      '| years', ['2016', '2017', '2018'].map(k => { const z = net.filter(x => x[0].startsWith(k)); return z.length ? (1e4 * mean(z.map(x => x[1]))).toFixed(0) : '–'; }).join(' '), '| without ten best', (1e4 * mean(s.slice(10))).toFixed(0));
  }
}
line('all', rows);
for (const k of [15, 30, 60]) line(`spread up to ${k} bp`, rows.filter(x => x.spread <= k / 1e4));
line('spread above 60 bp', rows.filter(x => x.spread > 0.006));
