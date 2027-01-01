// The 24-hour range on 2024 to August 2026. See METHOD-NEWER.md. From the repository's folder:
//   node docs/research/2027-01-01-range/newer.mjs old     proves the program on 2021 to 2023, opens nothing
//   node docs/research/2027-01-01-range/newer.mjs open    the one look; writes result-newer.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { HOUR } from '../../../lab/crypto/panel.js';
import { load, prepareAll, momentRows, score, judge, byDay, average, interval, quantile, hourOf } from './range.mjs';

const mode = process.argv[2], here = new URL('.', import.meta.url), SPAN = 24, file = new URL('result-newer.json', here);
if (!['old', 'open'].includes(mode)) throw new Error('old or open');
const years = mode === 'open' ? [2024, 2025, 2026] : [2021, 2022, 2023], END = mode === 'open' ? Date.UTC(2026, 8, 1) : Date.UTC(2024, 0, 1);
if (mode === 'open' && existsSync(file)) throw new Error('already opened once; the result is in result-newer.json');

const before = JSON.parse(readFileSync(new URL('result-24h.json', here))), method = createHash('sha256').update(readFileSync(new URL('METHOD-NEWER.md', here))).digest('hex');
const pc = (x) => (100 * x).toFixed(1), panel = load();

/** Rows whose span starts at `start` o'clock UTC: the coins' clock is moved back by that many hours, so range.mjs sees midnight. */
function rowsFrom(ready, from, to, start) {
  const out = [];
  for (let H = Math.ceil((hourOf(from) - start) / SPAN) * SPAN; H + start + SPAN <= hourOf(to); H += SPAN) {
    const rows = momentRows(ready, H, SPAN).filter(r => r.later.path >= 0);
    for (const r of rows) { r.H = H; r.w = 1 / rows.length; out.push(r); }
  }
  return out;
}
const shifted = (start) => prepareAll({ coins: panel.coins.map(c => ({ ...c, first: c.first - start })) });
const yearOf = (H) => new Date(Date.UTC(2019, 8, 1) + H * HOUR).getUTCFullYear();

const { rows, learned } = score(rowsFrom(prepareAll(panel), Date.UTC(2020, 0, 1), END, 0), SPAN, years), factor = Object.fromEntries(learned.map(l => [l.year, l.k.path.plain]));
const holds = (r) => (r.later.path <= r.range.path.plain ? 1 : 0), share = (a, f = holds) => average(byDay(a, f));
const out = { method, mode, from: years[0], until: new Date(END).toISOString().slice(0, 10), forecasts: rows.length, days: new Set(rows.map(r => r.H)).size, coins: new Set(rows.map(r => r.sym)).size, stoppedInside: rows.filter(r => r.later.cut).length, factor, judged: {} };
for (const [kind, m] of [['path', 'plain'], ['path', 'constant'], ['end', 'plain']]) out.judged[`${kind} ${m}`] = judge(rows, kind, m);

out.starts = {};
for (const start of [0, 4, 8, 12, 16, 20]) {
  const at = rowsFrom(shifted(start), Date.UTC(years[0], 0, 1), END, start), held = (r) => (r.later.path <= r.sigma * factor[yearOf(r.H + start)] ? 1 : 0);
  out.starts[start] = { held: share(at, held), BTC: share(at.filter(r => r.sym === 'BTCUSDT'), held), ETH: share(at.filter(r => r.sym === 'ETHUSDT'), held) };
}
assert.equal(out.starts[0].held.toFixed(9), out.judged['path plain'].held.toFixed(9), 'start 00 is the main run');
const main = out.judged['path plain'];
out.rules = [...main.rules, Object.values(out.starts).every(s => s.held >= 0.75 && s.held <= 0.85)];
out.pass = out.rules.every(Boolean);

const days = [...byDay(rows, r => 1 - holds(r)).entries()].sort((a, b) => b[1] - a[1]), coins = Map.groupBy(rows, r => r.sym);
const each = [...coins].filter(([, a]) => a.length >= 180).map(([s, a]) => [s, a.reduce((x, r) => x + holds(r), 0) / a.length]).sort((a, b) => a[1] - b[1]);
const over = rows.filter(r => !holds(r)).map(r => r.later.path / r.range.path.plain), width = (a) => [0.1, 0.5, 0.9].map(p => pc(quantile(a.map(r => r.range.path.plain), p)));
const quarter = (r) => { const d = new Date(Date.UTC(2019, 8, 1) + r.H * HOUR); return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`; }, old = before.learned.at(-1).k.path.plain;
const kept = (r) => (r.later.path <= r.sigma * old ? 1 : 0);
out.shown = {
  quarters: Object.fromEntries([...Map.groupBy(rows, quarter)].map(([q, a]) => [q, [share(a), share(a, r => (r.later.path <= r.range.path.constant ? 1 : 0))]])),
  keptFactor: { factor: old, held: share(rows, kept), error: interval(byDay(rows, kept)), years: years.map(y => share(rows.filter(r => r.year === y), kept)) },
  daysMostBroke: days.filter(([, x]) => x > 0.5).length / days.length, daysThreeQuartersBroke: days.filter(([, x]) => x > 0.75).length / days.length, worstDays: days.slice(0, 5).map(([d, x]) => [new Date(Date.UTC(2019, 8, 1) + d * 24 * HOUR).toISOString().slice(0, 10), x]),
  coins: each.length, within70to90: each.filter(([, x]) => x >= 0.7 && x <= 0.9).length, lowest: each.slice(0, 4), highest: each.slice(-3),
  whenBroken: { median: quantile(over, 0.5), worstTenth: quantile(over, 0.9) }, width: { all: width(rows), BTC: width(coins.get('BTCUSDT')), ETH: width(coins.get('ETHUSDT')) },
};
if (mode === 'open') {
  // New here = not among the coins that had a forecast by the end of 2023.
  const known = new Set(rowsFrom(prepareAll(panel), Date.UTC(2021, 0, 1), Date.UTC(2024, 0, 1), 0).map(r => r.sym)), young = rows.filter(r => !known.has(r.sym));
  out.shown.newCoins = { coins: new Set(young.map(r => r.sym)).size, held: share(young) };
}

console.log(`METHOD-NEWER.md ${method}\n${mode}: ${out.forecasts} forecasts, ${out.days} days, ${out.coins} coins, until ${out.until}, ${out.stoppedInside} stopped inside; factors ${JSON.stringify(factor)}`);
for (const [name, v] of Object.entries(out.judged)) console.log(name.padEnd(14), v.rules.map(x => (x === null ? '-' : x ? 'y' : 'N')).join(''), `held ${pc(v.held)} [${pc(v.error.low)}, ${pc(v.error.high)}] years ${v.years.map(pc).join('/')} states ${v.states.map(pc).join('/')} above ${pc(v.above)} below ${pc(v.below)} BTC ${pc(v.btc)} ETH ${pc(v.eth)} gain ${pc(v.gain)} [${pc(v.gainError.low)}, ${pc(v.gainError.high)}]`);
console.log('starts', Object.entries(out.starts).map(([s, v]) => `${s}h ${pc(v.held)} (BTC ${pc(v.BTC)}, ETH ${pc(v.ETH)})`).join('  '));
console.log(`RULES ${out.rules.map(x => (x ? 'y' : 'N')).join('')}  ${out.pass ? 'PASS' : 'FAIL'}\n`, JSON.stringify(out.shown));
if (mode === 'old') {
  const a = before.judged['path plain'];
  for (const k of ['held', 'above', 'below', 'btc', 'eth', 'gain']) assert.equal(main[k], a[k], k);
  assert.deepEqual([main.years, main.states, main.error], [a.years, a.states, a.error]);
  console.log('Exactly the old numbers. Nothing after 2023 was scored.');
} else writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
