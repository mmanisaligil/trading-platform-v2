// How many newer days does the test of PLAN-CALM-COINS.md need? Worked out on 2021 to 2023 only; opens nothing newer.
//   node docs/research/2027-01-01-range/design-months.mjs     from the repository's folder
// Draws stretches of N days from the old years (blocks of 30 days, all coins together) and looks at how often each possible rule says yes,
// for the fitted forecast (repaired) and for the plain one (not repaired).
import { load, prepareAll, table, score, LEVEL, SHUT } from './range.mjs';

const HEADS = ['BTCUSDT', 'ETHUSDT'], DRAWS = 20000, pc = (x) => (100 * x).toFixed(1), mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const { rows } = score(table(prepareAll(load()), 24, Date.UTC(2020, 0, 1), SHUT), 24, [2021, 2022, 2023]), pinball = (y, q) => (y > q ? LEVEL * (y - q) : (1 - LEVEL) * (q - y));
const days = [...Map.groupBy(rows, r => r.H)].sort((a, b) => a[0] - b[0]).map(([, a]) => {
  a.sort((x, y) => x.sigma - y.sigma);
  const n = a.length, calm = a.slice(0, Math.round(n / 5)), wild = a.slice(-Math.round(n / 5)), heads = a.filter(r => HEADS.includes(r.sym)), d = {};
  for (const m of ['plain', 'fitted']) {
    const hit = (r) => (r.later.path <= r.range.path[m] ? 1 : 0);
    d[m] = { all: mean(a.map(hit)), calm: mean(calm.map(hit)), wild: mean(wild.map(hit)), heads: mean(heads.map(hit)) };
    d[m].gap = d[m].wild - d[m].calm; d[m].loss = mean(a.map(r => pinball(r.later.path, r.range.path[m]) / r.month));
  }
  return d;
});
console.log(`${days.length} days`); for (const m of ['plain', 'fitted']) console.log(m.padEnd(7), ['all', 'calm', 'wild', 'gap', 'heads'].map(k => `${k} ${pc(mean(days.map(d => d[m][k])))}`).join('  '), `loss ${mean(days.map(d => d[m].loss)).toFixed(5)}`);

let seed = 20270101;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sums = {}; for (const m of ['plain', 'fitted']) for (const k of ['all', 'calm', 'wild', 'gap', 'heads', 'loss']) { const s = [0]; for (const d of days) s.push(s.at(-1) + d[m][k]); sums[`${m} ${k}`] = s; }
const rules = {
  'all coins 78 to 82%': (v, m) => v(m, 'all') >= 0.78 && v(m, 'all') <= 0.82,
  'calmest fifth 77 to 83%': (v, m) => v(m, 'calm') >= 0.77 && v(m, 'calm') <= 0.83,
  'Bitcoin and Ether 77 to 83%': (v, m) => v(m, 'heads') >= 0.77 && v(m, 'heads') <= 0.83,
  'calm and wild within 4 points': (v, m) => Math.abs(v(m, 'gap')) <= 0.04,
  'calm and wild within 3.5 points': (v, m) => Math.abs(v(m, 'gap')) <= 0.035,
  'THE PLAN: 3.5, calm and all 75-85': (v, m) => Math.abs(v(m, 'gap')) <= 0.035 && ['calm', 'all'].every(k => v(m, k) >= 0.75 && v(m, k) <= 0.85),
};
for (const n of [119, 243, 365, 545]) {
  const ok = {}, sq = {}; let closer = 0, cheaper = 0;
  for (let i = 0; i < DRAWS; i++) {
    const at = []; for (let left = n; left > 0; left -= 30) { const len = Math.min(30, left); at.push([Math.floor(rnd() * (days.length - len + 1)), len]); }
    const v = (m, k) => { const s = sums[`${m} ${k}`]; let t = 0; for (const [a, len] of at) t += s[a + len] - s[a]; return t / n; };
    for (const [name, rule] of Object.entries(rules)) for (const m of ['fitted', 'plain']) if (rule(v, m)) ok[`${name} ${m}`] = (ok[`${name} ${m}`] ?? 0) + 1;
    for (const k of ['calm', 'gap', 'heads']) sq[k] = (sq[k] ?? 0) + (v('fitted', k) - sums[`fitted ${k}`].at(-1) / days.length) ** 2;
    if (Math.abs(v('fitted', 'gap')) < Math.abs(v('plain', 'gap'))) closer++; if (v('fitted', 'loss') < v('plain', 'loss')) cheaper++;
  }
  console.log(`${n} days: error calm ${pc(Math.sqrt(sq.calm / DRAWS))}, gap ${pc(Math.sqrt(sq.gap / DRAWS))}, Bitcoin and Ether ${pc(Math.sqrt(sq.heads / DRAWS))} points`);
  for (const name of Object.keys(rules)) console.log(`   ${name.padEnd(32)} yes if repaired ${pc((ok[`${name} fitted`] ?? 0) / DRAWS)}%, if not ${pc((ok[`${name} plain`] ?? 0) / DRAWS)}%`);
  console.log(`   fitted has the smaller gap ${pc(closer / DRAWS)}%, the lower loss ${pc(cheaper / DRAWS)}%`);
}
