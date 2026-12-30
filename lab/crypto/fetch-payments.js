// ══════════════════════════════════════════════════════════════════
// LAB · ONE-MINUTE PRICES AROUND LARGE FUNDING PAYMENTS      node lab/crypto/fetch-payments.js <firstYear> <lastYear> [size]
//
// For every payment of `size` (0.003 = 0.3%) or more, to longs or to shorts, the UTC day of one-minute bars that holds it, and the day before or after when the
// payment lies within three hours of midnight. Same files as fetch-minutes.js: data/vision/1m/<SYM>/<YYYY-MM-DD>.bin, Float64 [t, o, h, l, c, quoteVolume, trades,
// takerBuyQuote]. Source: data.binance.vision. Resumable; nothing from the sealed period on.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { FILES, get, pool, unzip } from './archive.js';
import { SEALED } from '../core/sealed.js';

const DIR = 'data/vision/1m', DAY = 864e5, HOUR = 36e5, COLS = [0, 1, 2, 3, 4, 7, 8, 10], [from, to, size = 0.003] = process.argv.slice(2).map(Number), date = (t) => new Date(t).toISOString().slice(0, 10), want = new Set();
for (const f of fs.readdirSync('data/vision/funding')) {
  const b = fs.readFileSync(`data/vision/funding/${f}`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  for (let i = 0; i + 2 < a.length; i += 3) {
    const y = new Date(a[i]).getUTCFullYear();
    if (y < from || y > to || !(Math.abs(a[i + 1]) >= size)) continue;
    for (const t of [a[i] - 3 * HOUR, a[i], a[i] + 3 * HOUR]) if (Math.floor(t / DAY) * DAY + DAY <= SEALED.crypto) want.add(`${f.replace('.bin', '')}/${date(t)}`);
  }
}
const todo = [...want].filter(k => !fs.existsSync(`${DIR}/${k}.bin`));
console.log(want.size, 'days,', todo.length, 'to fetch');
let done = 0, missing = 0, failed = 0;
await pool(todo, 12, async (key) => {
  const [sym, day] = key.split('/');
  try {
    const buf = await get(`${FILES}data/futures/um/daily/klines/${sym}/1m/${sym}-1m-${day}.zip`), rows = [];
    if (!buf) missing++;
    else for (const line of unzip(buf).split('\n')) if (/^\d/.test(line)) { const f = line.split(','); rows.push(...COLS.map(c => Number(f[c]))); }
    fs.mkdirSync(`${DIR}/${sym}`, { recursive: true });
    fs.writeFileSync(`${DIR}/${key}.tmp`, Buffer.from(Float64Array.from(rows).buffer));
    fs.renameSync(`${DIR}/${key}.tmp`, `${DIR}/${key}.bin`);
  } catch (e) { failed++; console.log('failed', key, e.message); }
  if (++done % 500 === 0) console.log(done, 'of', todo.length);
});
console.log('finished,', missing, 'without a file,', failed, 'failed');
