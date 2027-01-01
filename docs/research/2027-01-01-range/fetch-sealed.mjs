// Downloads hourly futures prices for PLAN-CALM-COINS.md from Binance's public archive into data/sealed-2026-09/ (git-ignored), a folder no loader of lab/ reads.
//   node docs/research/2027-01-01-range/fetch-sealed.mjs     from the repository's folder. Resumable; prints counts, never a price.
// Monthly files for August (to compare the reader with the saved prices) to November, daily files for December. Only contracts that are in data/vision/1h:
// a newer one can't have the 121 days of history the range needs before 2026-12-31.
import fs from 'node:fs';
import { FILES, get, pool, unzip } from '../../../lab/crypto/archive.js';
import { NOT_COINS } from '../../../lab/crypto/not-coins.js';

const DIR = 'data/sealed-2026-09', END = Date.UTC(2027, 0, 1), COLS = [0, 1, 2, 3, 4, 7, 8, 10], BUCKET = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision';
fs.mkdirSync(DIR, { recursive: true });
const last = (s) => { const b = fs.readFileSync(`data/vision/1h/${s}.bin`); return b.length ? b.readDoubleLE(b.length - 64) : 0; };
const names = fs.readdirSync('data/vision/1h').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).filter(s => !NOT_COINS.has(s) && last(s) >= Date.UTC(2026, 7, 1)), todo = names.filter(s => !fs.existsSync(`${DIR}/${s}.bin`));
console.log(`${names.length} contracts traded in August 2026, ${todo.length} to fetch`);
const keys = async (prefix) => { const x = await get(`${BUCKET}?prefix=${prefix}&max-keys=1000`, 'text'); return [...x.matchAll(/<Key>([^<]+\.zip)<\/Key>/g)].map(m => m[1]); };
let done = 0, failed = 0;
await pool(todo, 24, async (s) => {
  try {
    const monthly = (await keys(`data/futures/um/monthly/klines/${s}/1h/${s}-1h-2026-`)).filter(k => /2026-(08|09|10|11)\.zip$/.test(k)), daily = await keys(`data/futures/um/daily/klines/${s}/1h/${s}-1h-2026-12-`), rows = new Map();
    for (const k of [...monthly, ...daily]) {
      const buf = await get(FILES + k); if (!buf) throw new Error(`missing ${k}`);
      for (const line of unzip(buf).split('\n')) if (/^\d/.test(line)) { const f = line.split(','), r = COLS.map(c => Number(f[c])); if (r[0] < END) rows.set(r[0], r); }
    }
    const list = [...rows.values()].sort((a, b) => a[0] - b[0]);
    fs.writeFileSync(`${DIR}/${s}.tmp`, Buffer.from(Float64Array.from(list.flat()).buffer)); fs.renameSync(`${DIR}/${s}.tmp`, `${DIR}/${s}.bin`);
  } catch (e) { failed++; console.log('failed', s, e.message); }
  if (++done % 50 === 0) console.log(done, 'of', todo.length);
});
console.log('finished,', failed, 'failed');
