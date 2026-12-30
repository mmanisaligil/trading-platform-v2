// ══════════════════════════════════════════════════════════════════
// LAB · CURRENCIES MINUTE BY MINUTE                node lab/fx/fetch-minutes.js [firstYear] [lastYear] [PAIR …]
//
//   data/fx/1m/<PAIR>-<YYYY>.bin   12 bytes a minute: Int32 minutes since 1970 on the files' own clock, Float32 open, Float32 close (bid quotes)
//
// Source: histdata.com, yearly one-minute files, free and without an account; same terms as in fetch-ticks.js. One file at a time with a pause,
// through the page's own form. Private research only, not passed on. Nothing from 2025 on is asked for: that is the sealed period. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import zlib from 'node:zlib';

const SITE = 'https://www.histdata.com', wait = (ms) => new Promise(r => setTimeout(r, ms)), DIR = 'data/fx/1m';
const ALL = ['EURUSD', 'GBPUSD', 'AUDUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'NZDUSD', 'EURJPY', 'EURGBP', 'EURCHF'];
const from = +(process.argv[2] ?? 2003), to = Math.min(2024, +(process.argv[3] ?? 2014)), pairs = process.argv.length > 4 ? process.argv.slice(4) : ALL;

async function zipOf(pair, year) {
  const page = `${SITE}/download-free-forex-historical-data/?/ascii/1-minute-bar-quotes/${pair.toLowerCase()}/${year}`;
  for (let i = 0; i < 5; i++) {
    try {
      const html = await (await fetch(page)).text(), form = html.slice(html.indexOf('id="file_down"')), value = (k) => new RegExp(`name="${k}"[^>]*value="([^"]*)"`).exec(form)?.[1];
      if (!html.includes('id="file_down"')) return null;
      const body = new URLSearchParams(Object.fromEntries(['tk', 'date', 'datemonth', 'platform', 'timeframe', 'fxpair'].map(k => [k, value(k)])));
      const res = await fetch(`${SITE}/get.php`, { method: 'POST', headers: { referer: page, 'content-type': 'application/x-www-form-urlencoded' }, body });
      if (res.status === 403 || res.status === 429) throw Object.assign(new Error(`refused: HTTP ${res.status}`), { stop: true });
      const b = Buffer.from(await res.arrayBuffer());
      if (res.ok && b.length > 1000 && b.readUInt32LE(0) === 0x04034b50) return b;
      throw new Error(`HTTP ${res.status}, ${b.length} bytes`);
    } catch (e) {
      if (e.stop || i === 4) throw e;
      await wait(5000 * (i + 1));
    }
  }
}

function csv(b) {
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  for (let p = b.readUInt32LE(end + 16); b.readUInt32LE(p) === 0x02014b50;) {
    const n = b.readUInt16LE(p + 28), name = b.toString('utf8', p + 46, p + 46 + n), size = b.readUInt32LE(p + 20), at = b.readUInt32LE(p + 42);
    if (/\.csv$/i.test(name)) { const s = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28); return zlib.inflateRawSync(b.subarray(s, s + size)).toString('latin1'); }
    p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return '';
}

fs.mkdirSync(DIR, { recursive: true });
for (let y = from; y <= to; y++) for (const pair of pairs) {
  const file = `${DIR}/${pair}-${y}.bin`;
  if (fs.existsSync(file)) continue;
  const b = await zipOf(pair, y);
  if (!b) { console.log(pair, y, 'no file'); continue; }
  // 20030101 000000;open;high;low;close;0
  const rows = csv(b).split('\n').filter(s => /^\d{8} \d{6};/.test(s)), out = Buffer.alloc(rows.length * 12);
  rows.forEach((s, i) => {
    const f = s.split(';');
    out.writeInt32LE(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13)) / 6e4, i * 12);
    out.writeFloatLE(+f[1], i * 12 + 4);
    out.writeFloatLE(+f[4], i * 12 + 8);
  });
  fs.writeFileSync(file, out);
  console.log(pair, y, rows.length, 'minutes');
  await wait(1500);
}
console.log('finished');
