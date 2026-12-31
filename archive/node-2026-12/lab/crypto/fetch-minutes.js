// ══════════════════════════════════════════════════════════════════
// LAB · ONE-MINUTE PRICES AROUND EVENTS      node --max-old-space-size=5000 lab/crypto/fetch-minutes.js [size] [volume]
//
// For every event of rollout.js (a move of `size` a day ago, `volume` dollars in the last
// 24 hours) it fetches that UTC day of one-minute bars, the day before it (the big hour
// itself) and the day after when the event falls in the last two hours of the day.
//
//   data/vision/1m/<SYM>/<YYYY-MM-DD>.bin   Float64 [t, o, h, l, c, quoteVolume, trades, takerBuyQuote]
//
// Resumable. Events come from the hourly panel, which ends before the sealed period.
// A day Binance has no file for gets an empty file.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { FILES, get, pool, unzip } from './archive.js';
import { Panel, HOUR } from './panel.js';
import { eventHours, leaving } from './rollout.js';
import { SEALED } from '../core/sealed.js';

const DIR = 'data/vision/1m', DAY = 24 * HOUR, COLS = [0, 1, 2, 3, 4, 7, 8, 10];
const rule = { size: Number(process.argv[2] ?? 0.1), volume: Number(process.argv[3] ?? 2.4e8) };
const world = Panel.load(), want = new Set(), date = (t) => new Date(t).toISOString().slice(0, 10);
let events = 0;
for (const t of eventHours(world, rule.size)) for (const x of leaving(world.at(t), rule)) {
  events++;
  const sym = x.sym.split('#')[0], days = [t - DAY, t, t + 2 * HOUR].filter(d => Math.floor(d / DAY) * DAY + DAY <= SEALED.crypto);
  for (const d of days) want.add(`${sym}/${date(d)}`);
}
const todo = [...want].filter(k => !fs.existsSync(`${DIR}/${k}.bin`));
console.log(events, 'events,', want.size, 'days,', todo.length, 'to fetch');
for (const s of new Set(todo.map(k => k.split('/')[0]))) fs.mkdirSync(`${DIR}/${s}`, { recursive: true });
let done = 0, missing = 0, failed = 0;
await pool(todo, 24, async (k) => {
  const [sym, day] = k.split('/');
  try {
    const buf = await get(`${FILES}data/futures/um/daily/klines/${sym}/1m/${sym}-1m-${day}.zip`), rows = [];
    if (!buf) missing++;
    else for (const line of unzip(buf).split('\n')) if (/^\d/.test(line)) { const f = line.split(','); rows.push(...COLS.map(c => Number(f[c]))); }
    fs.writeFileSync(`${DIR}/${k}.tmp`, Buffer.from(Float64Array.from(rows).buffer));
    fs.renameSync(`${DIR}/${k}.tmp`, `${DIR}/${k}.bin`);
  } catch (e) { failed++; console.log('failed', k, e.message); }
  if (++done % 1000 === 0) console.log(done, 'of', todo.length);
});
console.log('finished,', missing, 'without a file,', failed, 'failed');
