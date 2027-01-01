// Is the range too narrow for Bitcoin and Ether, or for every coin that is calm compared with the others? On 2021 to 2023 only; opens nothing newer.
//   node docs/research/2027-01-01-range/design-calm-coins.mjs     from the repository's folder
import { load, prepareAll, table, score, byDay, average, interval, SHUT } from './range.mjs';

const HEADS = ['BTCUSDT', 'ETHUSDT'], YEARS = [2021, 2022, 2023], pc = (x) => (100 * x).toFixed(1);
const { rows } = score(table(prepareAll(load()), 24, Date.UTC(2020, 0, 1), SHUT), 24, YEARS);
for (const a of Map.groupBy(rows, r => r.H).values()) { a.sort((x, y) => x.sigma - y.sigma); a.forEach((r, i) => { r.place = i / a.length; }); }
const hit = (m) => (r) => (r.later.path <= r.range.path[m] ? 1 : 0), show = (name, a, m = 'plain') => {
  if (a.length < 100) { console.log(name.padEnd(34), `only ${a.length} forecasts`); return; }
  const d = byDay(a, hit(m)), e = interval(d);
  console.log(name.padEnd(34), `${pc(average(d))} ${e ? `[${pc(e.low)}, ${pc(e.high)}]` : ''}  years ${YEARS.map(y => { const s = a.filter(r => r.year === y); return s.length ? pc(average(byDay(s, hit(m)))) : '-'; }).join('/')}  (${a.length})`);
};
const others = rows.filter(r => !HEADS.includes(r.sym)), tenth = (a, i) => a.filter(r => Math.floor(r.place * 10) === i), fifth = (a, i) => a.filter(r => Math.floor(r.place * 5) === i);
console.log('shared factor; the other 48 coins by how calm they are among the 50 that day');
for (let i = 0; i < 5; i++) show(`  fifth ${i + 1}${i ? '' : ' (calmest)'}`, fifth(others, i));
show('  calmest tenth', tenth(others, 0));
for (const s of HEADS) { const a = rows.filter(r => r.sym === s); console.log(`${s}: in the calmest tenth ${pc(tenth(a, 0).length / a.length)}% of days, in the calmest fifth ${pc(fifth(a, 0).length / a.length)}%`); show('  all days', a); }
// The same days: the shortfall of Bitcoin and Ether against the other coins of the calmest tenth and fifth.
for (const s of HEADS) for (const [name, pick] of [['tenth', tenth(others, 0)], ['fifth', fifth(others, 0)]]) {
  const near = byDay(pick, hit('plain')), own = byDay(rows.filter(r => r.sym === s), hit('plain')), gap = new Map([...own].filter(([d]) => near.has(d)).map(([d, x]) => [d, x - near.get(d)])), e = interval(gap);
  console.log(`${s} minus the calmest ${name} on the same days: ${pc(average(gap))} points [${pc(e.low)}, ${pc(e.high)}]`);
}
console.log('fitted forecast, same groups'); for (let i = 0; i < 5; i++) show(`  fifth ${i + 1}`, fifth(others, i), 'fitted');
for (const s of HEADS) show(`  ${s}`, rows.filter(r => r.sym === s), 'fitted');
