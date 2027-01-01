// node docs/research/2027-01-01-range/run.mjs 4|24   (from the repository's folder). Writes result-<span>h.json beside this file.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { HOUR } from '../../../lab/crypto/panel.js';
import { load, prepareAll, table, score, judge, byDay, quantile, KINDS, METHODS, SHUT } from './range.mjs';

const here = new URL('.', import.meta.url), span = Number(process.argv[2]);
if (![4, 24].includes(span)) throw new Error('span 4 or 24');
const method = createHash('sha256').update(readFileSync(new URL('METHOD.md', here))).digest('hex');
const rows = table(prepareAll(load()), span, Date.UTC(2020, 0, 1), SHUT), { rows: scored, learned } = score(rows, span, [2021, 2022, 2023]);
const pc = (x) => (100 * x).toFixed(1), med = (a) => quantile(a, 0.5), out = { method, span, learned, scored: scored.length, moments: new Set(scored.map(r => r.H)).size, coins: new Set(scored.map(r => r.sym)).size, stoppedInside: scored.filter(r => r.later.cut).length, judged: {}, shown: {} };

console.log(`METHOD.md ${method}\n${span} h: ${out.scored} forecasts, ${out.moments} moments, ${out.coins} coins, ${out.stoppedInside} stopped trading inside the span`);
for (const l of learned) console.log(`learned for ${l.year} from ${l.rows}: factors ${JSON.stringify(l.k)}, weights ${l.beta.map(b => b.toFixed(2))}`);
for (const kind of KINDS) for (const m of METHODS) {
  const v = out.judged[`${kind} ${m}`] = judge(scored, kind, m);
  console.log(`${kind} ${m}`.padEnd(15), v.pass ? 'PASS' : 'fail', v.rules.map(x => (x === null ? '-' : x ? 'y' : 'N')).join(''), `held ${pc(v.held)} [${pc(v.error.low)}, ${pc(v.error.high)}] years ${v.years.map(pc).join('/')} states ${v.states.map(pc).join('/')} above ${pc(v.above)} below ${pc(v.below)} BTC ${pc(v.btc)} ETH ${pc(v.eth)} gain ${pc(v.gain)} [${pc(v.gainError.low)}, ${pc(v.gainError.high)}]`);
}
for (const kind of KINDS) {
  const broken = scored.filter(r => r.later[kind] > r.range[kind].plain), over = broken.map(r => r.later[kind] / r.range[kind].plain);
  const days = [...byDay(scored, r => (r.later[kind] > r.range[kind].plain ? 1 : 0)).entries()].sort((a, b) => b[1] - a[1]);
  const coins = Map.groupBy(scored, r => r.sym), each = [...coins].filter(([, a]) => a.length * span >= 180 * 24).map(([s, a]) => [s, a.filter(r => r.later[kind] <= r.range[kind].plain).length / a.length]).sort((a, b) => a[1] - b[1]);
  const width = (sub) => [0.1, 0.5, 0.9].map(p => pc(quantile(sub.map(r => r.range[kind].plain), p)));
  const s = out.shown[kind] = {
    whenBroken: { median: med(over), worstTenth: quantile(over, 0.9) },
    daysMostBroke: days.filter(([, x]) => x > 0.5).length / days.length, daysThreeQuartersBroke: days.filter(([, x]) => x > 0.75).length / days.length,
    worstDays: days.slice(0, 6).map(([d, x]) => [new Date(Date.UTC(2019, 8, 1) + d * 24 * HOUR).toISOString().slice(0, 10), x]),
    coins: each.length, coinsWithin70to90: each.filter(([, x]) => x >= 0.7 && x <= 0.9).length, lowest: each.slice(0, 4), highest: each.slice(-3),
    widthPercent: { all: width(scored), BTC: width(coins.get('BTCUSDT')), ETH: width(coins.get('ETHUSDT')) },
    ratioWidthToConstant: med(scored.map(r => r.range[kind].plain / r.range[kind].constant)),
    under4xCost: { BTC: coins.get('BTCUSDT').filter(r => r.range[kind].plain < 0.0042).length / coins.get('BTCUSDT').length, allAt16bp: scored.filter(r => r.range[kind].plain < 0.0064).length / scored.length },
  };
  console.log(`${kind}, plain:`, JSON.stringify(s));
}
writeFileSync(new URL(`result-${span}h.json`, here), JSON.stringify(out, null, 1) + '\n');
