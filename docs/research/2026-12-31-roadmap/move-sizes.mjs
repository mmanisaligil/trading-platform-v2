// How far prices move, by time span: only size of moves, no direction, nothing sealed.
import { readFileSync, readdirSync } from 'node:fs';
const D = 'C:/MM/trading-platform/strategy-selector/data/vision/';
const bin = (p) => { const b = readFileSync(p); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const A = Date.UTC(2024, 0, 1), Z = Date.UTC(2026, 8, 4);
const need = (abs, cost) => (0.5 + cost / (2 * abs)) * 100;
function moves(file, stepMin, spans) {
  const d = bin(file), out = {};
  let s = 0; const n = d.length / 8;
  while (s < n && d[s * 8] < A) s++;
  let e = s; while (e < n && d[e * 8] < Z) e++;
  if (e - s < 5000) return null;
  for (const m of spans) {
    const k = m / stepMin; let sum = 0, c = 0;
    for (let i = s; i + k < e; i += Math.max(1, Math.floor(k / 4))) {
      const a = d[i * 8 + 4], b = d[(i + k) * 8 + 4];
      if (d[(i + k) * 8] - d[i * 8] !== m * 60000 || !(a > 0) || !(b > 0)) continue;
      sum += Math.abs(b / a - 1) * 1e4; c++;
    }
    out[m] = sum / c;
  }
  return out;
}
const show = (name, r, taker, maker) => { for (const [m, a] of Object.entries(r)) console.log(`${name.padEnd(22)} ${String(m).padStart(6)} min  avg move ${a.toFixed(1).padStart(7)} bp  market ${need(a, taker).toFixed(1)}%  resting ${need(a, maker).toFixed(1)}%`); };
for (const s of ['BTCUSDT', 'ETHUSDT']) show(s, moves(`${D}5m/${s}.bin`, 5, [5, 15, 60, 240, 1440, 10080]), 10.5, 4);
const all = [];
for (const f of readdirSync(D + '1h')) {
  if (!f.endsWith('.bin')) continue;
  const d = bin(D + '1h/' + f), n = d.length / 8; let v = 0, c = 0;
  for (let i = n - 1; i >= 0 && c < 24 * 400; i--) if (d[i * 8] >= A && d[i * 8] < Z) { v += d[i * 8 + 5]; c++; }
  if (c > 5000) all.push([f, v / c]);
}
all.sort((a, b) => b[1] - a[1]);
const top = all.slice(2, 52).map(([f]) => moves(`${D}1h/${f}`, 60, [60, 240, 1440, 10080])).filter(Boolean);
const med = {}; for (const m of [60, 240, 1440, 10080]) { const x = top.map((t) => t[m]).sort((a, b) => a - b); med[m] = x[x.length >> 1]; }
show(`median of ${top.length} coins`, med, 14, 4);
