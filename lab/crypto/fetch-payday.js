// LAB · MINUTE PRICES FOR T33      node --max-old-space-size=9000 lab/crypto/fetch-payday.js <first day> <last day, not included>
//
// Fetches from data.binance.vision the one-minute bars of every coin and day that payday.js asks for, dead contracts included, into data/vision/1m/<SYM>/<day>.bin (the
// format of fetch-minutes.js). Prints counts only. Resumable; a file Binance doesn't have is reported and not written.
import fs from 'node:fs';
import { FILES, get, pool, unzip } from './archive.js';
import { files } from './payday.js';

const DIR = 'data/vision/1m', COLS = [0, 1, 2, 3, 4, 7, 8, 10], [from, to] = process.argv.slice(2).map(x => Date.parse(x)), want = files(from, to), todo = want.filter(k => !fs.existsSync(`${DIR}/${k}.bin`));
console.log(want.length, 'files,', todo.length, 'to fetch');
let done = 0, missing = 0, failed = 0;
await pool(todo, 12, async (key) => {
  const [sym, day] = key.split('/');
  try {
    const buf = await get(`${FILES}data/futures/um/daily/klines/${sym}/1m/${sym}-1m-${day}.zip`), rows = [];
    if (!buf) { missing++; console.log('no file', key); return; }
    for (const line of unzip(buf).split('\n')) if (/^\d/.test(line)) { const f = line.split(','); rows.push(...COLS.map(c => Number(f[c]))); }
    fs.mkdirSync(`${DIR}/${sym}`, { recursive: true });
    fs.writeFileSync(`${DIR}/${key}.tmp`, Buffer.from(Float64Array.from(rows).buffer));
    fs.renameSync(`${DIR}/${key}.tmp`, `${DIR}/${key}.bin`);
  } catch (e) { failed++; console.log('failed', key, e.message); }
  if (++done % 500 === 0) console.log(done, 'of', todo.length);
});
console.log('finished,', missing, 'without a file,', failed, 'failed');
