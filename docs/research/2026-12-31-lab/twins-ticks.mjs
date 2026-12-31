// Round 26, TRAINING YEARS 2021 AND 2022 ONLY, single trades of a random 600 contract-days (seed 1): a resting order in the thin contract that follows the big one within seconds.
// Written down before any number. The order lies D under (over) the last price of the USDT contract as it was LAG ms ago, times the usual ratio of the two. It is moved only when it is off by more than 0.1%.
// Filled when a seller trades the thin contract THROUGH our price (0.01% beyond it), after it traded on the other side of our price. Out at market: the price of the first trade after X seconds that hits the
// bid (or lifts the offer, for a sale), so the real spread is paid. One position per coin; the next order goes in when it is closed. Fees 0.07%: 0.02% to rest, 0.05% to leave.
// D = 0.5, 0.8, 1.2%; LAG = 1, 3, 10 s; X = 10, 60, 300 s. Only minutes in which a fill was possible are on disk, which changes nothing: in the others there is none.
import fs from 'node:fs';
const DIR = 'data/vision/twin-ticks', FEE = 0.0007, DS = [0.005, 0.008, 0.012], LAGS = [1000, 3000, 10000], XS = [10, 60, 300], LAST = process.argv[2] ?? '2022-12-31', mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, bp = (x) => (1e4 * x).toFixed(1);
if (LAST > '2022-12-31') throw new Error('training years only');
export function run(day, D, LAG, tick = 0.0001) {
  const fills = []; let free = 0;
  for (const w of day.windows) for (const side of w.side === 0 ? [1, -1] : [w.side]) {
    let j = -1, at = NaN, last = NaN;
    for (let k = 0; k < w.thin.length && w.thin[k][0] < 60_000; k++) {
      const [t, p, , hitBid] = w.thin[k];
      while (j + 1 < w.big.length && w.big[j + 1][0] <= t - LAG) { j++; const goal = w.big[j][1] * w.ratio * (1 - side * D); if (!(Math.abs(goal / at - 1) <= 0.001)) at = goal; }
      const before = last; last = p; if (!(at > 0) || !(before > 0) || w.at + t < free) continue;
      if (side * (before - at) <= 0 || side * (at - p) <= tick * at || (hitBid === 1) !== (side === 1)) continue;     // must come from the other side, trade through, and be the right kind of trade
      let usd = 0; for (let q = k; q < w.thin.length && w.thin[q][0] <= t + 1000; q++) if (side * (at - w.thin[q][1]) >= 0) usd += w.thin[q][2];
      const out = XS.map(x => { for (let q = k + 1; q < w.thin.length; q++) if (w.thin[q][0] >= t + 1000 * x && (w.thin[q][3] === 1) === (side === 1)) return side * (w.thin[q][1] / at - 1); return NaN; });
      let b = j; while (b + 1 < w.big.length && w.big[b + 1][0] <= t) b++;
      fills.push({ sym: day.sym, day: day.day, t: w.at + t, side, out, usd, stale: side * (w.big[b][1] / w.big[j][1] - 1) }); free = w.at + t + 300_000; break;
    }
  }
  return fills;
}
export function line(name, v, j) {
  const ok = v.filter(x => Number.isFinite(x.out[j])), d = new Map(); if (ok.length < 20) return console.log(name.padEnd(36), ok.length, 'only');
  for (const x of ok) d.set(x.day, [...(d.get(x.day) ?? []), x.out[j] - FEE]); const g = [...d].map(([k, y]) => [k, mean(y)]), y = g.map(x => x[1]), m = mean(y), e = Math.sqrt(mean(y.map(q => (q - m) ** 2)) / y.length), s = [...y].sort((a, b) => b - a), z = ok.map(x => x.out[j] - FEE).sort((a, b) => a - b), yr = (k) => { const q = g.filter(x => x[0].startsWith(k)); return q.length ? bp(mean(q.map(x => x[1]))) : '–'; }, u = ok.map(x => x.usd).sort((a, b) => a - b);
  console.log(name.padEnd(36), String(ok.length).padStart(5), 'fills', String(y.length).padStart(3), 'days | net a day', bp(m).padStart(6), '±', bp(e), `t ${(m / e).toFixed(1)}`, '| a fill', bp(mean(z)), 'middle', bp(z[z.length >> 1]), `${(100 * z.filter(x => x > 0).length / z.length).toFixed(0)}% won, worst twentieth ${bp(z[z.length / 20 | 0])}`, '| 2021', yr('2021'), '2022', yr('2022'), '| –10 best', bp(mean(s.slice(10))), '| dollars there: middle', u[u.length >> 1], '| no exit', v.length - ok.length);
}
if (process.argv[1]?.endsWith('twins-ticks.mjs')) {
  const days = []; for (const s of fs.readdirSync(DIR)) for (const f of fs.readdirSync(`${DIR}/${s}`)) if (f.endsWith('.json') && f.slice(0, 10) <= LAST) days.push(`${DIR}/${s}/${f}`);
  const all = new Map(); for (const f of days) { const day = JSON.parse(fs.readFileSync(f, 'utf8')); for (const D of DS) for (const L of LAGS) { const k = `${D} ${L}`; if (!all.has(k)) all.set(k, []); all.get(k).push(...run(day, D, L)); } }
  console.log(days.length, 'contract-days');
  for (const D of DS) { for (const L of LAGS) XS.forEach((x, j) => line(`D ${100 * D}%, ${L / 1000} s behind, out after ${x} s`, all.get(`${D} ${L}`), j)); const v = all.get(`${D} 1000`); line('   buys, 1 s, 60 s', v.filter(x => x.side === 1), 1); line('   sells, 1 s, 60 s', v.filter(x => x.side === -1), 1); console.log(''); }
}
