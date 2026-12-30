// Checks of T32, written on 2026-12-31 before its first period was opened. Run only periods the lab has already opened:
//   node docs/research/2026-12-31-lab/t32-checks.mjs find | confirm
import fs from 'node:fs';
import { theories, signals, position, RULE } from '../../../lab/stocks/rebalance.js';
import { betsIn } from '../../../lab/core/run.js';

const T = theories[0], [from, to] = T.periods[process.argv[2]], L = T.load(), bets = betsIn(L, L.make(L.world), [from, to]);
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map(x => (x - m) ** 2))); };
const show = (name, v) => console.log(name.padEnd(52), `${(1e4 * mean(v)).toFixed(2).padStart(6)} bp a day, error ${(1e4 * sd(v) / Math.sqrt(v.length)).toFixed(2)}, t ${(mean(v) / sd(v) * Math.sqrt(v.length)).toFixed(1).padStart(4)}, a year ${(252e2 * mean(v)).toFixed(1).padStart(5)}%, Sharpe ${(mean(v) / sd(v) * Math.sqrt(252)).toFixed(2)}`);
const net = bets.map(b => b.ret - b.cost), date = (b) => new Date(b.t).toISOString().slice(0, 10);
show('as locked, before costs', bets.map(b => b.ret)); show('as locked, after costs', net); show('double cost', bets.map(b => b.ret - 2 * b.cost)); show('four times the cost', bets.map(b => b.ret - 4 * b.cost));

const months = {}; bets.forEach((b, i) => { (months[date(b).slice(0, 7)] ??= []).push(net[i]); });
const best = Object.entries(months).sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0));
console.log('best months', best.slice(0, 6).map(([m, v]) => `${m} ${(100 * v.reduce((x, y) => x + y, 0)).toFixed(1)}%`).join(', '), '| months up', best.filter(([, v]) => v.reduce((x, y) => x + y, 0) > 0).length, 'of', best.length);
for (const n of [1, 3, 5, 10]) { const out = new Set(best.slice(0, n).map(x => x[0])); show(`without the ${n} best months`, bets.flatMap((b, i) => (out.has(date(b).slice(0, 7)) ? [] : [net[i]]))); }
const crisis = (d) => (d >= '2008-09' && d < '2009-04') || (d >= '2020-03' && d < '2020-04'); show('without September 2008 to March 2009 and March 2020', bets.flatMap((b, i) => (crisis(date(b)) ? [] : [net[i]])));

// The same days taken apart. Rows from the lab's own world, read back through its view.
const all = L.world.at(L.times.at(-1)).tail('day', 1e6), at = new Map(all.map((r, i) => [r.known, i])), parts = { limit: [], month: [], first: [], late: [], stocks: [], bonds: [], yesterday: [], week: [] };
for (const b of bets) {
  const i = at.get(b.t), n = all[i + 1], d = all.slice(0, i + 1), sig = signals(d), w = position(d, sig), x = n.s - n.b, part = -sig.at(-1).limit / RULE.scale / 2, new1 = all[i - 1].date.slice(0, 7) !== all[i].date.slice(0, 7);
  parts.limit.push(part * x); (new1 ? parts.first : parts.month).push((w - part) * x);
  if (all[i + 2] && all[i + 2].known <= to) parts.late.push(w * (all[i + 2].s - all[i + 2].b));
  parts.stocks.push(w * n.s); parts.bonds.push(-w * n.b);
  const y = all[i].s - all[i].b, five = d.slice(-5).reduce((s, r) => s + r.s - r.b, 0);
  parts.yesterday.push(-Math.sign(y) * x * 0.27); parts.week.push(-Math.sign(five) * x * 0.27);
}
show('limit part alone, before costs', parts.limit); show('last-week part alone, days outside it count as zero', parts.month); show('first day of the month, those days only', parts.first); show('one day late, before costs', parts.late);
show('stock side alone, before costs', parts.stocks); show('bond side alone, before costs', parts.bonds);
show('plain reversal of yesterday, average size 0.27', parts.yesterday); show('plain reversal of five days, average size 0.27', parts.week);
const y = {}; bets.forEach((b, i) => { (y[date(b).slice(0, 4)] ??= []).push(net[i]); }); console.log('by year after costs, %:', Object.entries(y).map(([k, v]) => `${k} ${(100 * v.reduce((a, c) => a + c, 0)).toFixed(1)}`).join(', '));

if (from >= Date.UTC(2010, 0, 1) && fs.existsSync('data/equity/daily/IEF.bin')) {          // real funds at their closing prices, 2016 to 2024
  const px = (s) => { const f = fs.readFileSync(`data/equity/daily/${s}.bin`), a = new Float64Array(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength)), m = new Map(); for (let r = 0; r < a.length; r += 6) m.set(new Date(a[r] + 432e5).toISOString().slice(0, 10), a[r + 4]); return m; }, S = px('SPY'), B = px('IEF');
  const fund = [], same = []; bets.forEach((b) => { const i = at.get(b.t), a = all[i].date, c = all[i + 1].date, w = position(all.slice(0, i + 1), signals(all.slice(0, i + 1))); if ([S, B].every(m => m.has(a) && m.has(c))) { fund.push(w * (S.get(c) / S.get(a) - B.get(c) / B.get(a)) - b.cost); same.push(b.ret - b.cost); } });
  show(`with SPY and IEF (${fund.length} days)`, fund); show('  the same days as locked', same);
}
