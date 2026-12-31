// ══════════════════════════════════════════════════════════════════
// LAB · TWIN CONTRACTS: the same coin's perpetual against USDT and against a second dollar coin (BUSD 2021 to 2023, USDC since 2024)
//
//   node lab/crypto/fetch-twins.js <first month> <last month>        2021-01 2022-12
//
//   data/vision/twins/<SYM>/<YYYY-MM>.bin   Float32, one row for EVERY minute of the month (index = minute):
//                                           [open, high, low, close, dollars traded, trades]; all 0 where the archive has no row
//
// For every contract against BUSD or USDC with a twin against USDT, and for that twin in the same months. Source: data.binance.vision,
// monthly one-minute files, no account. August 2026 is the last month asked for (crypto is sealed from 2026-09-04). Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { FILES, get, unzip, pool } from './archive.js';

const BUCKET = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision', ROOT = 'data/futures/um/monthly/klines/', DIR = 'data/vision/twins', [from, to] = process.argv.slice(2);
if (!/^\d{4}-\d\d$/.test(from ?? '') || !/^\d{4}-\d\d$/.test(to ?? '') || to > '2026-08') throw new Error('give the first and the last month, 2026-08 at the latest');

async function names(prefix, pattern) {
  const out = []; let marker = '';
  for (;;) {
    const t = await get(`${BUCKET}?delimiter=/&prefix=${prefix}${marker && `&marker=${encodeURIComponent(marker)}`}`, 'text');
    out.push(...[...t.matchAll(pattern)].map(m => m[1]));
    if (!/<IsTruncated>true/.test(t)) return out;
    marker = t.match(/<NextMarker>([^<]+)/)?.[1] ?? out.at(-1);
  }
}

const all = new Set(await names(ROOT, /<Prefix>data\/futures\/um\/monthly\/klines\/([^<]+)\/<\/Prefix>/g)), jobs = new Map();
for (const s of [...all].filter(x => /(BUSD|USDC)$/.test(x))) {
  const twin = `${s.slice(0, -4)}USDT`; if (!all.has(twin)) continue;
  for (const m of await names(`${ROOT}${s}/1m/`, /<Key>[^<]*-1m-(\d{4}-\d\d)\.zip<\/Key>/g)) if (m >= from && m <= to) for (const x of [s, twin]) jobs.set(`${x} ${m}`, [x, m]);
}
const todo = [...jobs.values()].filter(([s, m]) => !fs.existsSync(`${DIR}/${s}/${m}.bin`)); let done = 0, missing = 0;
console.log(jobs.size, 'contract months,', todo.length, 'to fetch');
await pool(todo, 6, async ([s, m]) => {
  const zip = await get(`${FILES}${ROOT}${s}/1m/${s}-1m-${m}.zip`);
  if (!zip) { missing++; console.log('no file', s, m); return; }
  const start = Date.parse(`${m}-01T00:00:00Z`), end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);
  const a = new Float32Array(6 * (end - start) / 60_000);
  for (const line of unzip(zip).split('\n')) {
    const c = line.split(','), i = (Number(c[0]) - start) / 60_000; if (!Number.isInteger(i) || i < 0 || 6 * i >= a.length) continue;
    a.set([c[1], c[2], c[3], c[4], c[7], c[8]].map(Number), 6 * i);
  }
  fs.mkdirSync(`${DIR}/${s}`, { recursive: true });
  fs.writeFileSync(`${DIR}/${s}/${m}.tmp`, Buffer.from(a.buffer)); fs.renameSync(`${DIR}/${s}/${m}.tmp`, `${DIR}/${s}/${m}.bin`);
  if (++done % 50 === 0) console.log(done, 'of', todo.length);
});
console.log('finished,', missing, 'without a file');
