// TRAINING 2016 to 2018. As early3, with the unit factor from the median of 21 sessions, every exit time, by year.
const R = 'file:///C:/MM/trading-platform/strategy-selector/', { Auctions, places } = await import(R + 'lab/stocks/tug.js'), { Mornings } = await import(R + 'lab/stocks/mornings.js');
const w = Auctions.load(), M = Mornings.load({ top: 550 }), D = w.days, mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map(x => (x - m) ** 2))); };
const st = (v) => `${(1e4 * mean(v)).toFixed(1).padStart(5)} t ${(mean(v) / sd(v) * Math.sqrt(v.length)).toFixed(1).padStart(4)} sd ${(1e4 * sd(v)).toFixed(0).padStart(3)}`;
const IN = [['night', 1], ['night', 5], ['night', 21], ['night', 63], ['night', 120], ['day', 63], ['day', 120]], SG = [-1, -1, -1, -1, -1, 1, 1], kinds = {};
const factor = (n, c, i) => { const v = []; for (let j = Math.max(0, i - 10); j <= i + 10; j++) if (n.ac[j] > 0 && c[j] > 0) v.push(n.ac[j] / c[j]); v.sort((a, b) => a - b); const m = v[v.length >> 1], own = n.ac[i] / c[i]; return Math.abs(own / m - 1) > 0.05 ? own : Math.abs(m - 1) < 0.0015 ? 1 : m; };
const out = {}, T = ['9:35', '9:40', '9:45', '9:50', '9:55', '10:00', '10:05', '10:10', 'close'];
for (let i = 121; i < D.length && D[i].date < '2019'; i++) {
  const m = M.days[i], v = w.at(D[i].open - 6e5); if (!m) continue; const rows = [];
  for (const [s, k] of m.row) { const n = w.panel.byName.get(s), pn = M.panel.byName.get(s); if (!n || !pn || !(v.value(n, 'ac', 1) > 5) || !(n.ao[i] > 0)) continue; const f = factor(n, pn.close, i); if (!(f > 0)) continue; if (f !== 1 && Math.abs(f - 1) < 0.2) (kinds[s] ??= []).push(f);
    const x = IN.map(([q, z]) => v.sum(n, q, z)); if (!x.every(Number.isFinite)) continue; const path = []; let last = n.ao[i]; for (let j = 6; j < 14; j++) { const p = m.b[(k * 14 + j) * 3 + 1] * f; if (p > 0) last = p; path.push(last / n.ao[i] - 1); } path.push((n.ac[i] > 0 ? n.ac[i] : last) / n.ao[i] - 1); rows.push({ x, path }); }
  const z = new Float64Array(rows.length); SG.forEach((c, j) => places(rows.map(r => r.x[j])).forEach((p, k) => { z[k] += c * p; })); const o = rows.map((r, k) => [z[k], r]).sort((a, b) => b[0] - a[0]).map(q => q[1]);
  for (const e of [25, 50]) for (let j = 0; j < 9; j++) ((out[e] ??= {})[T[j]] ??= []).push([D[i].date.slice(0, 4), (mean(o.slice(0, e).map(r => r.path[j])) - mean(o.slice(-e).map(r => r.path[j]))) / 2]);
}
for (const [e, o] of Object.entries(out)) for (const [t, v] of Object.entries(o)) console.log(`${e} a side`, t.padEnd(6), st(v.map(q => q[1])), '| years', ['2016', '2017', '2018'].map(y => (1e4 * mean(v.filter(q => q[0] === y).map(q => q[1]))).toFixed(1)).join(' '));
console.log('names with a small unit factor:', Object.entries(kinds).map(([s, v]) => `${s} ${mean(v).toFixed(3)}×${v.length}`).slice(0, 50).join(', '));
