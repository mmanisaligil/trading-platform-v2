// Which estimate is closest to the recorded payment: plain or later hours heavier? All years (no price return). Then the rule on training with both. Then counts by cycle.
const R = 'file:///C:/MM/trading-platform/strategy-selector/'; import fs from 'node:fs';
const { load, choose, due, RULE } = await import(R + 'lab/crypto/payday.js'), { betsIn } = await import(R + 'lab/core/run.js'), { byDate } = await import(R + 'lab/core/judge.js');
const L = load(), P = L.world, HOUR = 36e5, H0 = Date.UTC(2019, 8, 1) / HOUR, mean = (v) => v.reduce((a, x) => a + x, 0) / v.length, bp = (x) => (1e4 * x).toFixed(1);
const heavy = (c, i, from) => { let s = 0, w = 0; for (let j = from; j < i; j++) if (!Number.isNaN(c.prem[j])) { s += (j - from + 1) * c.prem[j]; w += j - from + 1; } return s / w; };
const err = {};
for (const t of L.times) for (const x of choose(P.at(t), { ...RULE, least: 0.003 })) {
  const c = P.byName.get(x.sym), i = t / HOUR - H0 - c.first, paid = c.paid[i + 1]; if (!paid) continue;
  const scale = t >= RULE.scaled ? x.cycle / 8 : 1, from = x.cycle === 1 ? i - 1 : i + 1 - x.cycle, h = heavy(c, i, from) * scale, y = new Date(t).getUTCFullYear(), k = `${y}`;
  (err[k] ??= []).push([paid, x.est, h, x.cycle]);
}
for (const [k, v] of Object.entries(err)) { const mid = (a) => [...a].sort((p, q) => p - q)[a.length >> 1]; console.log(k, v.length, 'cases; middle miss: plain', bp(mid(v.map(r => Math.abs(r[0] - r[1])))), 'heavy', bp(mid(v.map(r => Math.abs(r[0] - r[2])))), '| average payment', bp(mean(v.map(r => r[0]))), 'plain', bp(mean(v.map(r => r[1]))), 'heavy', bp(mean(v.map(r => r[2]))), '| cycles', [1, 2, 4, 8].map(c => `${c}h:${v.filter(r => r[3] === c).length}`).join(' '), '| middle size plain', bp(mid(v.map(r => r[1])))); }
// training
const min = new Map(), day = (s, t) => { const k = `${s.split('#')[0]}/${new Date(t).toISOString().slice(0, 10)}`; if (!min.has(k)) { const f = `data/vision/1m/${k}.bin`; if (!fs.existsSync(f)) min.set(k, null); else { const b = fs.readFileSync(f), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m = new Map(); for (let i = 0; i < a.length; i += 8) if (a[i + 6] > 0) m.set(a[i], [a[i + 1], a[i + 4]]); min.set(k, m); } } return min.get(k); };
let missing = 0; const got = { plain: new Map(), heavy: new Map(), both: new Map(), onlyPlain: new Map(), onlyHeavy: new Map() }, add = (k, t, r) => got[k].set(t, [...(got[k].get(t) ?? []), r]);
for (const t of L.times) if (t < Date.UTC(2023, 0, 1)) for (const x of choose(P.at(t), { ...RULE, least: 0.002 })) {
  const c = P.byName.get(x.sym), i = t / HOUR - H0 - c.first, h = heavy(c, i, x.cycle === 1 ? i - 1 : i + 1 - x.cycle), a = x.est <= -0.005, b = h <= -0.005; if (!a && !b) continue;
  const m = day(x.sym, t); if (!m) { missing++; continue; } let buy, sell, k = 2; for (; k < 6 && !buy; k++) buy = m.get(t + k * 6e4)?.[0]; sell = m.get(t + 59 * 6e4)?.[0]; for (k = 58; !sell && k > 2; k--) sell = m.get(t + k * 6e4)?.[1]; if (!buy || !sell) continue;
  const r = sell / buy - 1 - (x.dollars >= 1e8 ? 0.002 : 0.003); if (a) add('plain', t, r); if (b) add('heavy', t, r); add(a && b ? 'both' : a ? 'onlyPlain' : 'onlyHeavy', t, r);
}
for (const [k, m] of Object.entries(got)) { const v = [...m.values()].map(mean), q = mean(v), e = Math.sqrt(mean(v.map(x => (x - q) ** 2)) / v.length); console.log('training', k.padEnd(10), v.length, 'moments, net', bp(q), '±', bp(e)); } console.log('minute files missing', missing);
for (const [nm, a, z] of [['training', 2020, 2023], ['first', 2023, 2025], ['second', 2025, 2027]]) { const n = {}; for (const t of L.times) if (t >= Date.UTC(a, 0, 1) && t < Date.UTC(z, 0, 1)) for (const x of choose(P.at(t))) { const k = `${x.cycle}h`; n[k] = (n[k] ?? 0) + 1; } console.log(nm, 'trades by cycle', JSON.stringify(n)); }
