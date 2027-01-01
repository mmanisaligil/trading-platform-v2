// Added after the result, without a rule: the 24-hour range started at other hours than midnight, for eight large coins, whole way.
// Reads the raw files itself and uses the learned factors, like second-count.mjs.
import fs from 'node:fs';
const h = 36e5, learned = JSON.parse(fs.readFileSync(new URL('result-24h.json', import.meta.url))).learned, total = {};
for (const sym of ['BTC', 'ETH', 'BNB', 'XRP', 'ADA', 'DOGE', 'LINK', 'LTC']) {
  const b = fs.readFileSync(`data/vision/1h/${sym}USDT.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), T0 = a[0], N = Math.round((Date.UTC(2024, 0, 1) - T0) / h);
  const hi = new Float64Array(N).fill(NaN), lo = hi.slice(), c = hi.slice(), sq = new Float64Array(N + 1);
  for (let i = 0; i < a.length && a[i] < Date.UTC(2024, 0, 1); i += 8) { const k = Math.round((a[i] - T0) / h); hi[k] = a[i + 2]; lo[k] = a[i + 3]; c[k] = a[i + 4]; }
  for (let k = 0; k < N; k++) { const r = k ? Math.log(c[k] / c[k - 1]) : 0; sq[k + 1] = sq[k] + (Number.isFinite(r) ? r * r : 0); }
  const out = [];
  for (let s = 0; s < 24; s += 4) {
    let n = 0, ok = 0;
    for (const l of learned) for (let t = Date.UTC(l.year, 0, 1) + s * h; t + 24 * h <= Date.UTC(l.year + 1, 0, 1); t += 24 * h) {
      const k = Math.round((t - T0) / h); if (k < 121 * 24 || !(c[k - 1] > 0)) continue;
      const sigma = Math.sqrt([24, 168, 720].reduce((x, m) => x + (sq[k] - sq[k - m]) / m, 0) / 3 * 24); let d = 0;
      for (let j = k; j < k + 24; j++) if (c[j] > 0) d = Math.max(d, Math.log(hi[j] / c[k - 1]), -Math.log(lo[j] / c[k - 1]));
      n++; if (d <= sigma * l.k.path.plain) ok++;
    }
    out.push((100 * ok / n).toFixed(1)); (total[s] ??= []).push(100 * ok / n);
  }
  console.log(sym.padEnd(5), out.join('  '));
}
console.log('mean ', Object.values(total).map(x => (x.reduce((p, q) => p + q) / x.length).toFixed(1)).join('  '), ' starts 00 04 08 12 16 20 UTC');
