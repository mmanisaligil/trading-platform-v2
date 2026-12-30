// Checks of T33, written on 2026-12-31 before its first period was opened. Run only periods the lab has already opened (training is always open):
//   node --max-old-space-size=9000 docs/research/2026-12-31-lab/t33-checks.mjs training | find | confirm
import fs from 'node:fs';
import { theories, load, choose, trip, RULE } from '../../../lab/crypto/payday.js';

const which = process.argv[2], T = theories[0], opened = fs.readFileSync('lab/tests.jsonl', 'utf8').includes(`"id":"T33"`) && fs.readFileSync('lab/tests.jsonl', 'utf8').split('\n').some(l => l.includes('"T33"') && l.includes(`"event":"${which}"`));
if (which !== 'training' && !opened) throw new Error('this period has not been opened by the lab');
const [from, to] = which === 'training' ? [Date.UTC(2020, 0, 1), Date.UTC(2023, 0, 1)] : T.periods[which], MIN = 6e4, HOUR = 36e5, H0 = Date.UTC(2019, 8, 1) / HOUR, L = load(), P = L.world;
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, mid = (v) => [...v].sort((a, b) => a - b)[v.length >> 1], bp = (x) => (1e4 * x).toFixed(1).padStart(7);

const days = new Map();
function day(sym, t) {
  const k = `${sym.split('#')[0]}/${new Date(t).toISOString().slice(0, 10)}`;
  if (!days.has(k)) { const b = fs.readFileSync(`data/vision/1m/${k}.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m = new Map(); for (let i = 0; i < a.length; i += 8) if (a[i + 6] > 0) m.set(a[i], [a[i + 1], a[i + 4], a[i + 2], a[i + 3], a[i + 5]]); if (days.size > 400) days.clear(); days.set(k, m); }
  return days.get(k);
}
const spots = new Map();
function spot(sym, t) {
  const s = sym.split('#')[0]; if (!spots.has(s)) { const f = `data/vision/spot-1h/${s}.bin`, m = new Map(); if (fs.existsSync(f)) { const b = fs.readFileSync(f), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); for (let i = 0; i < a.length; i += 8) m.set(a[i], a[i + 1]); } spots.set(s, m); }
  return spots.get(s).get(t + HOUR) / spots.get(s).get(t) - 1;
}
const btc = P.byName.get('BTCUSDT'), rows = [];
for (const t of L.times) if (t >= from && t + 59 * MIN <= to) for (const x of choose(P.at(t))) {
  const at = (m) => day(x.sym, m).get(m), base = trip(at, t); if (!base) continue;
  const c = P.byName.get(x.sym), i = t / HOUR - H0 - c.first, h = t / HOUR - H0 - btc.first, alt = {};
  for (const [k, r] of Object.entries({ 'in at minute 5': { ...RULE, in: 5 }, 'in at minute 15': { ...RULE, in: 15 }, 'in at minute 30': { ...RULE, in: 30 }, 'out at minute 55': { ...RULE, out: 55 }, 'out at minute 45': { ...RULE, out: 45 } })) alt[k] = trip(at, t, r)?.ret;
  // the worst price of the way in and out: the high of minute 2, the low of minute 58
  const hi = at(t + RULE.in * MIN)?.[2], lo = at(t + (RULE.out - 1) * MIN)?.[3];
  alt['bought at the high of minute 2, sold at the low of minute 58'] = hi && lo ? lo / hi - 1 : base.ret;
  rows.push({ t, ...x, ret: base.ret, cost: x.dollars >= RULE.busy ? RULE.cost[0] : RULE.cost[1], alt, spot: spot(x.sym, t), btc: btc.o[h + 1] / btc.o[h] - 1, hour: c.o[i + 1] / c.o[i] - 1, before: c.o[i] / c.o[i - 1] - 1, day: c.o[i] / c.o[i - 24] - 1 });
}
const moments = (rs, f) => { const m = new Map(); for (const r of rs) { const y = f(r); if (Number.isFinite(y)) m.set(r.t, [...(m.get(r.t) ?? []), y]); } return [...m].map(([t, v]) => ({ t, y: mean(v), v })); };
function show(name, rs, f = (r) => r.ret - r.cost) {
  const d = moments(rs, f).sort((a, b) => a.t - b.t); if (d.length < 5) return console.log(name.padEnd(62), d.length, 'moments, too few');
  const v = d.map(x => x.y), m = mean(v), days = new Map(); for (const x of d) { const k = Math.floor(x.t / 864e5); days.set(k, (days.get(k) ?? 0) + x.y - m); }
  const se = Math.sqrt([...days.values()].reduce((a, x) => a + x * x, 0)) / v.length;                                  // one day is one observation
  console.log(name.padEnd(62), `${bp(m)} ± ${(1e4 * se).toFixed(1).padStart(5)}  t ${(m / se).toFixed(1).padStart(5)}  middle ${bp(mid(v))}  up ${(100 * v.filter(x => x > 0).length / v.length).toFixed(0)}%  ${v.length} moments`);
}
show('before costs', rows, r => r.ret); show('after costs, as locked', rows); show('double cost', rows, r => r.ret - 2 * r.cost); show('0.1% more', rows, r => r.ret - r.cost - 0.001);
for (const k of Object.keys(rows[0].alt)) show(k, rows, r => r.alt[k] - (k.startsWith('bought') ? 0.001 : r.cost));
const net = moments(rows, r => r.ret - r.cost).sort((a, b) => b.y - a.y), total = net.reduce((s, x) => s + x.y, 0);
for (const n of [1, 5, 10, 20, 50]) { const out = new Set(net.slice(0, n).map(x => x.t)); show(`without the best ${n} moments`, rows.filter(r => !out.has(r.t))); }
const ends = new Set([...net.slice(0, 10), ...net.slice(-10)].map(x => x.t)); show('without the ten best and the ten worst', rows.filter(r => !ends.has(r.t)));
const months = {}; for (const x of net) { const k = new Date(x.t).toISOString().slice(0, 7); months[k] = (months[k] ?? 0) + x.y; } const bm = Object.entries(months).sort((a, b) => b[1] - a[1]);
console.log('sum', (100 * total).toFixed(0) + '%', '| best months', bm.slice(0, 5).map(([k, v]) => `${k} ${(100 * v).toFixed(0)}%`).join(', '), '| worst', bm.slice(-3).map(([k, v]) => `${k} ${(100 * v).toFixed(0)}%`).join(', '), '| months up', bm.filter(x => x[1] > 0).length, 'of', bm.length);
for (const n of [1, 3]) { const out = new Set(bm.slice(0, n).map(x => x[0])); show(`without the best ${n} month(s)`, rows.filter(r => !out.has(new Date(r.t).toISOString().slice(0, 7)))); }
const coins = {}; for (const r of rows) coins[r.sym] = (coins[r.sym] ?? 0) + r.ret - r.cost; const bc = Object.entries(coins).sort((a, b) => b[1] - a[1]); show('without the five best coins', rows.filter(r => !bc.slice(0, 5).some(x => x[0] === r.sym))); console.log('best coins', bc.slice(0, 5).map(([k, v]) => `${k} ${(100 * v).toFixed(0)}%`).join(', '), 'of', bc.length);
for (const y of [...new Set(rows.map(r => new Date(r.t).toISOString().slice(0, 4)))]) show(`year ${y}`, rows.filter(r => new Date(r.t).toISOString().startsWith(y)));
if (which === 'confirm') { show('before 18 September 2025', rows.filter(r => r.t < RULE.scaled)); show('from 18 September 2025', rows.filter(r => r.t >= RULE.scaled)); }
for (const c of RULE.cycles) show(`payments every ${c} h`, rows.filter(r => r.cycle === c));
for (const [a, b] of [[0.005, 0.0075], [0.0075, 0.01], [0.01, 0.02], [0.02, 9]]) show(`estimate ${100 * a} to ${b < 9 ? 100 * b : ''}%, before costs`, rows.filter(r => -r.est >= a && -r.est < b), r => r.ret);
for (const [a, b] of [[1e7, 3e7], [3e7, 1e8], [1e8, 5e8], [5e8, 1e15]]) show(`$${a / 1e6} to ${b < 1e15 ? b / 1e6 : ''} million a day`, rows.filter(r => r.dollars >= a && r.dollars < b));
show('coin fell 10% or more in the day before', rows.filter(r => r.day <= -0.1)); show('coin rose 10% or more in the day before', rows.filter(r => r.day >= 0.1)); show('in between', rows.filter(r => Math.abs(r.day) < 0.1));
show('coin itself (spot), whole hour, where it trades', rows, r => r.spot); show('contract minus the coin itself, whole hour', rows, r => r.hour - r.spot); show('contract minus Bitcoin', rows, r => r.ret - r.btc); show('the hour before, whole hour', rows, r => r.before);
const acct = moments(rows, r => r.ret - r.cost).map(x => x.v.reduce((a, y) => a + y * Math.min(0.2, 1 / x.v.length), 0)); console.log('at most a fifth of the money in one coin:', bp(mean(acct)), 'bp of the account a moment, sum', (100 * acct.reduce((a, x) => a + x, 0)).toFixed(0) + '%', '| worst moment', bp(Math.min(...acct)));
console.log('largest moves:', [...rows].sort((a, b) => Math.abs(b.ret) - Math.abs(a.ret)).slice(0, 8).map(r => `${r.sym} ${new Date(r.t).toISOString().slice(0, 13)} ${(100 * r.ret).toFixed(1)}%`).join(', '));
