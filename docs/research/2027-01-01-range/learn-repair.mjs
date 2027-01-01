// Learns the two ranges of PLAN-CALM-COINS.md once on 2020 to August 2026 and prints their numbers only. No share that held is worked out.
//   node docs/research/2027-01-01-range/learn-repair.mjs     from the repository's folder; writes repair.json, and refuses to do it twice
import { writeFileSync } from 'node:fs';
import { load, prepareAll, momentRows, score, hourOf } from './range.mjs';

const ready = prepareAll(load()), rows = [];
for (let H = Math.ceil(hourOf(Date.UTC(2020, 0, 1)) / 24) * 24; H + 24 <= hourOf(Date.UTC(2026, 8, 1)); H += 24) {
  const at = momentRows(ready, H, 24).filter(r => r.later.path >= 0);
  for (const r of at) { r.H = H; r.w = 1 / at.length; rows.push(r); }
}
// score() learns for a year on everything that ended before it; asked for 2027 it learns on all rows and has none to score.
const { rows: none, learned: [l] } = score(rows, 24, [2027]);
if (none.length) throw new Error('nothing may be scored here');
const out = { learnedOn: '2020-01-01 to 2026-08-31, midnight UTC', rows: l.rows, weights: { constant: l.beta[0], day: l.beta[1], week: l.beta[2], month: l.beta[3] }, factorFitted: l.k.path.fitted, factorPlain: l.k.path.plain };
writeFileSync(new URL('repair.json', import.meta.url), JSON.stringify(out, null, 1) + '\n', { flag: 'wx' });
console.log(JSON.stringify(out, null, 1));
