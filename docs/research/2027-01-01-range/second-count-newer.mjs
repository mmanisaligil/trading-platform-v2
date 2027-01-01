// Separate count of the 24-hour range, whole way, 2024 to August 2026, from the raw files. Shares no code with range.mjs or newer.mjs; uses the learned factors.
import fs from 'node:fs';
const r = JSON.parse(fs.readFileSync(new URL('result-newer.json', import.meta.url))), h = 36e5, END = Date.UTC(2026, 8, 1);
for (const sym of ['BTC', 'ETH']) {
  const b = fs.readFileSync(`data/vision/1h/${sym}USDT.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m = new Map();
  for (let i = 0; i < a.length; i += 8) if (a[i] < END) m.set(a[i], [a[i + 2], a[i + 3], a[i + 4]]);
  for (const start of [0, 12]) {
    let n = 0, ok = 0;
    for (let t = Date.UTC(2024, 0, 1) + start * h; t + 24 * h <= END; t += 24 * h) {
      const v = [24, 168, 720].map(N => { let s = 0; for (let k = 1; k <= N; k++) s += Math.log(m.get(t - k * h)[2] / m.get(t - (k + 1) * h)[2]) ** 2; return s / N; });
      const width = Math.sqrt((v[0] + v[1] + v[2]) / 3 * 24) * r.factor[new Date(t).getUTCFullYear()], p = m.get(t - h)[2];
      let far = 0; for (let k = 0; k < 24; k++) { const [hi, lo] = m.get(t + k * h); far = Math.max(far, Math.log(hi / p), Math.log(p / lo)); }
      n++; if (far <= width) ok++;
    }
    console.log(`${sym} from ${start}:00 UTC, ${n} days: ${(100 * ok / n).toFixed(2)}, program ${(100 * r.starts[start][sym]).toFixed(2)}`);
  }
}
