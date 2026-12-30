// Do the gains of T27, T29 and T32 move together? Months of 2020 to 2024, all opened before by the lab; nothing from 2025 on is read into a result.
//   node --max-old-space-size=9000 docs/research/2026-12-31-lab/forward-together.mjs
import { betsIn } from '../../../lab/core/run.js';
import { byDate } from '../../../lab/core/judge.js';
import { theories as bonds } from '../../../lab/stocks/bonds.js';
import { theories as dips } from '../../../lab/crypto/dips.js';
import { theories as rebalance } from '../../../lab/stocks/rebalance.js';

const FROM = Date.UTC(2020, 0, 1), TO = Date.UTC(2025, 0, 1), months = {}, names = ['T27', 'T29', 'T32'];
for (const t of [...bonds, ...dips, ...rebalance].filter(x => names.includes(x.id))) {
  const L = t.load(), d = byDate(betsIn(L, L.make(L.world), [FROM, TO]));
  // a trade belongs to the month in which it was decided
  for (const x of d) { const k = new Date(x.t).toISOString().slice(0, 7); (months[k] ??= { T27: 0, T29: 0, T32: 0 })[t.id] += 100 * x.net; }
}
const keys = Object.keys(months).sort(), col = (n) => keys.map(k => months[k][n]), mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map(x => (x - m) ** 2))); };
const cor = (a, b) => { const p = mean(a), q = mean(b); return mean(a.map((x, i) => (x - p) * (b[i] - q))) / sd(a) / sd(b); };
for (const n of names) console.log(n, 'a month', mean(col(n)).toFixed(2) + '%', 'scatter', sd(col(n)).toFixed(2) + '%', 'worst', Math.min(...col(n)).toFixed(1) + '%', 'in', keys[col(n).indexOf(Math.min(...col(n)))]);
for (const [a, b] of [['T27', 'T29'], ['T27', 'T32'], ['T29', 'T32']]) { const out = keys.map((k, i) => i).filter(i => keys[i] !== '2020-03'); console.log(a, 'with', b, cor(col(a), col(b)).toFixed(2), '| without March 2020', cor(out.map(i => col(a)[i]), out.map(i => col(b)[i])).toFixed(2), '| months', keys.length, ', an error of about', (1 / Math.sqrt(keys.length)).toFixed(2)); }
const s = Object.fromEntries(names.map(n => [n, sd(col(n))])), all = keys.map(k => mean(names.map(n => months[k][n] / s[n]))), three = [...keys.keys()].sort((i, j) => all[i] - all[j]).slice(0, 5);
console.log('same risk in each: scatter of the three together', sd(all).toFixed(2), 'of one alone (0.58 if independent)');
console.log('worst months together, in scatters of each rule:', three.map(i => `${keys[i]} ${names.map(n => (months[keys[i]][n] / s[n]).toFixed(1)).join('/')}`).join(', '));
console.log('March 2020:', names.map(n => `${n} ${months['2020-03'][n].toFixed(1)}%`).join(', '));
