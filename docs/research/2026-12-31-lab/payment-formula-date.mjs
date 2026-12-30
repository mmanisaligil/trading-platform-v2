// Payments and premium only, no prices: in which month did shorter cycles start to pay premium x hours / 8 instead of the whole premium?
import fs from 'node:fs';
const { Panel, HOUR } = await import('file:///C:/MM/trading-platform/strategy-selector/lab/crypto/panel.js');
const P = Panel.load(), H0 = Date.UTC(2019, 8, 1) / HOUR, m = new Map(), days = new Map();
for (const c of P.coins) {
  const f = `data/vision/funding/${c.sym.split('#')[0]}.bin`;
  if (!fs.existsSync(f)) continue;
  const b = fs.readFileSync(f), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  for (let j = 1; j < a.length / 3; j++) {
    const T = Math.round(a[j * 3] / HOUR) - H0, L = Math.round(a[j * 3 - 3] / HOUR) - H0, N = T - L, r = a[j * 3 + 1];
    if (![1, 2, 4].includes(N) || Math.abs(r) < 0.002 || T - c.first >= c.n || L < c.first) continue;
    let s = 0, k = 0;
    for (let h = L; h < T; h++) { const p = c.prem[h - c.first]; if (Number.isFinite(p)) { s += p; k++; } }
    if (!k || Math.abs(s / k) < 0.002) continue;
    const at = new Date((T + H0) * HOUR).toISOString(), key = `${N}h ${at.slice(0, 7)}`;
    if (!m.has(key)) m.set(key, []);
    m.get(key).push(r / (s / k));
    if (at >= '2025-03' && at < '2025-12') { const d = `${N}h ${at.slice(0, 10)}`; if (!days.has(d)) days.set(d, []); days.get(d).push(r / (s / k)); }
  }
}
const q = (v) => { v.sort((x, y) => x - y); return [v[v.length >> 2], v[v.length >> 1], v[(3 * v.length) >> 2]].map(x => x.toFixed(2)).join(' / '); };
for (const k of [...m.keys()].sort()) if (k.slice(-7) >= '2024-09' && k.slice(-7) <= '2026-02') console.log(k, m.get(k).length, 'payment / average premium', q(m.get(k)));
const d = [...days.keys()].sort().filter(k => k.startsWith('4h'));
let before = null;
for (const k of d) { const v = days.get(k), x = v.sort((p, r) => p - r)[v.length >> 1]; if (v.length >= 4 && (before === null || Math.abs(x - before) > 0.3)) console.log('  day', k, v.length, x.toFixed(2)); if (v.length >= 4) before = x; }
