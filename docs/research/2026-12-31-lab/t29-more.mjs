// T29: is it the resting order, or only being long after a fall? The whole market or single coins? Other block lengths. After the result, for information.
const R = 'file:///C:/MM/trading-platform/strategy-selector/', { load, day, RULE } = await import(R + 'lab/crypto/dips.js'), { meanTest } = await import(R + 'lab/core/judge.js');
const L = load(), w = L.world, decide = L.make(w), S = Date.UTC(2024, 0, 1), S25 = Date.UTC(2025, 0, 1), days = [], F = [];
for (const t of L.times) { const [b] = decide(w.at(t)); if (!b) continue; const r = day(w, t, b); days.push({ t, x: r.ret - r.cost }); for (const f of r.fills) F.push({ ...f, t, H: w.byName.get(f.sym).first + f.i }); }
const btc = w.byName.get('BTCUSDT'), parts = [['2020–23', 0, S], ['2024', S, S25], ['2025–Aug 26', S25, Infinity]], bp = (v) => (v.length ? (1e4 * v.reduce((a, b) => a + b, 0) / v.length).toFixed(0) : '-'), per = {};
for (const f of F) per[f.H] = (per[f.H] ?? 0) + 1;
const table = (name, get, keep = () => true) => console.log(name.padEnd(58), parts.map(([n, a, b]) => { const v = F.filter(f => f.t >= a && f.t < b && keep(f)).map(get).filter(Number.isFinite); return `${n}: ${bp(v)} bp (${v.length})`; }).join(' · '));
table('as locked, net a fill', f => f.ret - f.fee);
table('market order at the close of the hour of the fall instead', f => { const c = w.byName.get(f.sym); return (f.b < c.n ? c.o[f.b] : c.c[c.n - 1]) / c.c[f.i] - 1 - 0.0025; });
table('gain already there at the close of that hour', f => { const c = w.byName.get(f.sym); return c.c[f.i] / (c.c[f.i - 1] * 0.9) - 1; });
const fell = (H, k) => { const i = H - btc.first; return btc.c[i - 1] / btc.c[i - 1 - k] - 1; };
table('Bitcoin had lost 1% or more in 24 hours before the order', f => f.ret - f.fee, f => fell(f.H, 24) <= -0.01); table('it had not', f => f.ret - f.fee, f => fell(f.H, 24) > -0.01);
table('5 or more coins filled in the same hour', f => f.ret - f.fee, f => per[f.H] >= 5); table('one or two', f => f.ret - f.fee, f => per[f.H] <= 2);
const old = (f) => f.i >= 24 * 365; table('coin older than a year', f => f.ret - f.fee, old); table('younger', f => f.ret - f.fee, f => !old(f));
for (const block of [7, 14, 30, 90]) console.log('blocks of', block, 'days: p', parts.map(([n, a, b]) => { const r = meanTest(days.filter(d => d.t >= a && d.t < b).map(d => d.x), { block, iters: 40000 }); return `${n} ${r.p.toFixed(4)}`; }).join(' · '), '· 2024 to Aug 2026', meanTest(days.filter(d => d.t >= S).map(d => d.x), { block, iters: 40000 }).p.toFixed(4));
for (const [n, a, b] of parts) { const v = days.filter(d => d.t >= a && d.t < b).map(d => d.x); let c = 0, top = 0, dd = 0; for (const x of v) { c += x; top = Math.max(top, c); dd = Math.max(dd, top - c); } const m = v.reduce((s, x) => s + x, 0) / v.length, sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length); console.log(n, 'a year on the account, no compounding', (36500 * m).toFixed(1) + '%', 'Sharpe', (m / sd * Math.sqrt(365)).toFixed(2), 'deepest fall day by day', (100 * dd).toFixed(1) + '%'); }
