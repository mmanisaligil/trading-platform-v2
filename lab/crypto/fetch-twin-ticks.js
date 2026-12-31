// ══════════════════════════════════════════════════════════════════
// LAB · TWIN CONTRACTS, SINGLE TRADES around the minutes in which an order 0.5% away from the big contract could have been filled
//
//   node lab/crypto/fetch-twin-ticks.js <list.json> [how many] [seed]      list = [[thin contract, day], …]; a random sample when "how many" is given
//
//   data/vision/twin-ticks/<THIN>/<day>.json    { sym, day, windows: [{ at, ratio, side, thin, big }] }
//     at      start of the minute (ms); ratio = usual price of the thin contract over the big one, the middle of the 60 minutes before
//     side    1 when a buy order could have been filled, −1 for a sell order, 0 for both
//     thin    [ms after `at`, price, dollars, 1 when a seller hit the bid]: every trade from the minute to six minutes later
//     big     [ms after `at`, price] of the USDT contract from 30 seconds before to the end of the minute, one row for each change of the price
//
// The choice of minutes uses the bars of that minute: it says where a fill was possible, never whether it paid. Needs the bars of fetch-twins.js. Source: data.binance.vision, daily files of
// single trades, no account. Nothing after 2026-08-31 is asked for. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import zlib from 'node:zlib';
import { FILES, get, pool } from './archive.js';
import { seeded } from '../../tools/lib/significance.js';

const BARS = 'data/vision/twins', DIR = 'data/vision/twin-ticks', W = 6, MIN = 60_000, NEAR = 0.005, [file, many, seed] = process.argv.slice(2);
let list = JSON.parse(fs.readFileSync(file, 'utf8')); if (list.some(([, d]) => d > '2026-08-31')) throw new Error('sealed');
if (many) { const rand = seeded(Number(seed ?? 1)), key = new Map(list.map(x => [x, rand()])); list = [...list].sort((a, b) => key.get(a) - key.get(b)).slice(0, Number(many)); }

const bars = new Map();
function load(s, m) { const k = `${s}/${m}`; if (!bars.has(k)) { if (bars.size > 40) bars.clear(); const f = `${BARS}/${k}.bin`; if (!fs.existsSync(f)) return null; const b = fs.readFileSync(f); bars.set(k, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } return bars.get(k); }

/** The minutes of a day in which an order NEAR away could have been filled: [{ i, ratio, side }], i = minute of the day. */
export function chances(s, day) {
  const a = load(s, day.slice(0, 7)), b = load(`${s.slice(0, -4)}USDT`, day.slice(0, 7)), first = (Number(day.slice(8)) - 1) * 1440, ratios = [], out = [];
  for (let i = Math.max(1, first - 60); i < first + 1440; i++) {
    const p = i - 1; if (a[p * W + 5] > 0 && b[p * W + 5] > 0) ratios.push([p, a[p * W + 3] / b[p * W + 3]]);
    while (ratios.length && ratios[0][0] < i - 60) ratios.shift();
    if (i < first || !(b[i * W + 5] > 0) || !(b[p * W + 5] > 0) || !(a[i * W + 5] > 0) || ratios.length < 10) continue;
    const top = Math.max(b[i * W + 1], b[p * W + 1]), low = Math.min(b[i * W + 2], b[p * W + 2]), v = ratios.map(x => x[1]).sort((x, y) => x - y), r = v[v.length >> 1];
    const buy = a[i * W + 2] <= top * r * (1 - NEAR), sell = a[i * W + 1] >= low * r * (1 + NEAR);
    if (buy || sell) out.push({ i: i - first, ratio: r, side: buy && sell ? 0 : buy ? 1 : -1 });
  }
  return out;
}

function inflate(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), dir = buf.readUInt32LE(end + 16), at = buf.readUInt32LE(dir + 42), size = buf.readUInt32LE(dir + 20), from = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
  const text = zlib.inflateRawSync(buf.subarray(from, from + size)); if (zlib.crc32(text) !== buf.readUInt32LE(dir + 16)) throw new Error('bad checksum'); return text;
}
/** Rows [t, price, quantity, 1 when a seller hit the bid] of a day's file between two times. The file is sorted by time, so the start is found by halving. */
function rows(text, from, to) {
  const lineAt = (x) => { const s = x > 0 ? text.lastIndexOf(10, x - 1) + 1 : 0, e = text.indexOf(10, s); return [s, e < 0 ? text.length : e]; }, parse = (s, e) => { const c = text.toString('latin1', s, e).split(','); return [Number(c[5]), Number(c[1]), Number(c[2]), /true/i.test(c[6]) ? 1 : 0]; };
  let lo = 0, hi = text.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1, [s, e] = lineAt(mid), t = parse(s, e)[0]; if (!(t >= from)) lo = e + 1; else hi = s > lo ? s : lo; if (hi - lo < 2) break; }
  const out = []; for (let s = lineAt(Math.min(lo, text.length - 1))[0]; s < text.length;) { let e = text.indexOf(10, s); if (e < 0) e = text.length; if (e > s) { const r = parse(s, e); if (r[0] >= to) break; if (r[0] >= from) out.push(r); } s = e + 1; }
  return out;
}

if (process.argv[1]?.endsWith('fetch-twin-ticks.js')) {
  const todo = list.filter(([s, d]) => !fs.existsSync(`${DIR}/${s}/${d}.json`)); let done = 0, missing = 0, bytes = 0; console.log(list.length, 'contract-days,', todo.length, 'to fetch');
  await pool(todo, 5, async ([s, d]) => {
    const hits = chances(s, d), t0 = Date.parse(`${d}T00:00:00Z`), url = (x) => `${FILES}data/futures/um/daily/aggTrades/${x}/${x}-aggTrades-${d}.zip`; if (!hits.length) throw new Error(`no minute on ${s} ${d}`);
    const thinZip = await get(url(s)), bigZip = thinZip && await get(url(`${s.slice(0, -4)}USDT`)); if (!bigZip) { missing++; console.log('no file', s, d); return; }
    bytes += thinZip.length + bigZip.length; const thin = inflate(thinZip), big = inflate(bigZip);
    const windows = hits.map(({ i, ratio, side }) => {
      const at = t0 + i * MIN, b = []; for (const [t, p] of rows(big, at - 30_000, at + MIN)) if (p !== b.at(-1)?.[1]) b.push([t - at, p]);
      return { at, ratio, side, thin: rows(thin, at, at + 7 * MIN).map(([t, p, q, m]) => [t - at, p, Math.round(p * q), m]), big: b };
    });
    fs.mkdirSync(`${DIR}/${s}`, { recursive: true }); fs.writeFileSync(`${DIR}/${s}/${d}.tmp`, JSON.stringify({ sym: s, day: d, windows })); fs.renameSync(`${DIR}/${s}/${d}.tmp`, `${DIR}/${s}/${d}.json`);
    if (++done % 25 === 0) console.log(done, 'of', todo.length, Math.round(bytes / 1e6), 'MB');
  });
  console.log('finished,', missing, 'without a file');
}
