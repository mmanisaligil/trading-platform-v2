// Checks on T29 after its result: stricter fills, more cost, later sales, neighbours, without the best days. Nothing here is a new test.
const R = 'file:///C:/MM/trading-platform/strategy-selector/', { load, day, RULE } = await import(R + 'lab/crypto/dips.js'), { meanTest } = await import(R + 'lab/core/judge.js');
const L = load(), decide = L.make(L.world), S = Date.UTC(2024, 0, 1), S25 = Date.UTC(2025, 0, 1), bets = L.times.map(t => [t, decide(L.world.at(t))[0]]).filter(x => x[1]);
const run = (rule = RULE, mult = 1) => bets.map(([t, b]) => { const r = day(L.world, t, b, rule); return { t, x: r.ret - mult * r.cost, fills: r.fills }; });
const show = (name, rows) => { const f = (v) => { const m = meanTest(v.map(r => r.x), { block: 14, iters: 40000 }), n = v.reduce((a, r) => a + r.fills.length, 0); return `${(1e4 * m.mean).toFixed(1).padStart(6)} ± ${(1e4 * m.se).toFixed(1)} p ${m.p < 0.0001 ? '<0.0001' : m.p.toFixed(4)} (${n ? (1e4 * v.reduce((a, r) => a + r.x, 0) * RULE.places / n).toFixed(0) : '-'} a fill)`; }; console.log(name.padEnd(44), '|', f(rows.filter(r => r.t < S)), '|', f(rows.filter(r => r.t >= S)), '|', f(rows.filter(r => r.t >= S25))); };
console.log('bp a day on the whole book'.padEnd(44), '| 2020–23 | 2024–Aug 2026 | 2025–Aug 2026');
const base = run(); show('as locked', base);
show('double cost', run(RULE, 2)); show('cost × 4 (0.4 to 0.6% to get out)', run(RULE, 4));
for (const th of [0.003, 0.005, 0.01, 0.02]) show(`filled only ${100 * th}% beyond the order`, run({ ...RULE, through: th }));
for (const hold of [1, 2, 3, 6, 8, 12, 24]) show(`sold after ${hold} h`, run({ ...RULE, hold }));
for (const below of [0.05, 0.07, 0.08, 0.12, 0.15, 0.2]) show(`${100 * below}% below`, run({ ...RULE, below }));
const drop = (rows, k) => { const best = new Set([...rows].sort((a, b) => b.x - a.x).slice(0, k).map(r => r.t)); return rows.filter(r => !best.has(r.t)); }, dropBoth = (k) => [...drop(base.filter(r => r.t < S), k), ...drop(base.filter(r => r.t >= S && r.t < S25), k), ...drop(base.filter(r => r.t >= S25), k)];
for (const k of [1, 3, 5, 10]) show(`without the ${k} best days of each part`, dropBoth(k));
const months = {}; for (const r of base) { const k = new Date(r.t).toISOString().slice(0, 7); months[k] = (months[k] ?? 0) + r.x; }
const order = Object.entries(months).sort((a, b) => b[1] - a[1]); console.log('best months %', order.slice(0, 6).map(([k, v]) => `${k} ${(100 * v).toFixed(1)}`).join(', '), '· worst', order.slice(-6).map(([k, v]) => `${k} ${(100 * v).toFixed(1)}`).join(', '), '· months above zero', order.filter(x => x[1] > 0).length, 'of', order.length);
const best3 = new Set(order.slice(0, 3).map(x => x[0])); show('without the 3 best months', base.filter(r => !best3.has(new Date(r.t).toISOString().slice(0, 7))));
const name = (r) => new Date(r.t).toISOString().slice(0, 10), days = [...base].sort((a, b) => b.x - a.x); console.log('best days %', days.slice(0, 10).map(r => `${name(r)} ${(100 * r.x).toFixed(1)} (${r.fills.length})`).join(', ')); console.log('worst days %', days.slice(-10).map(r => `${name(r)} ${(100 * r.x).toFixed(1)} (${r.fills.length})`).join(', '));
const f = base.flatMap(r => r.fills.map(x => ({ d: name(r), sym: x.sym, net: x.ret - x.fee }))).sort((a, b) => b.net - a.net); console.log('best fills %', f.slice(0, 12).map(x => `${x.sym} ${x.d} ${(100 * x.net).toFixed(0)}`).join(', ')); console.log('worst fills %', f.slice(-12).map(x => `${x.sym} ${x.d} ${(100 * x.net).toFixed(0)}`).join(', '), '· share above zero', (100 * f.filter(x => x.net > 0).length / f.length).toFixed(0));
