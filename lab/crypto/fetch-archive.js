// ══════════════════════════════════════════════════════════════════
// LAB · BINANCE PUBLIC ARCHIVE    node lab/crypto/fetch-archive.js klines|spot|funding|premium [interval] [SYMBOL,…]
//
// Every USDT perpetual that ever traded, delisted ones included, so a test on
// "all coins" isn't a test on the survivors. Monthly files up to 2026-08: the
// sealed period (from 2026-09-04) is never downloaded.
//
//   data/vision/<interval>/<SYM>.bin        Float64 [t, o, h, l, c, quoteVolume, trades, takerBuyQuote]
//   data/vision/spot-<interval>/<SYM>.bin   the same columns from the spot market, only for coins that also had a perpetual
//   data/vision/premium-<interval>/<SYM>.bin  Float64 [t, o, h, l, c] of the premium index
//   data/vision/funding/<SYM>.bin           Float64 [t, rate, hours]
//
// Resumable: a symbol whose file exists is skipped. Checksums aren't fetched; the
// zip's own CRC is checked instead.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import zlib from 'node:zlib';

const BUCKET = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision', FILES = 'https://data.binance.vision/';
const LAST_MONTH = '2026-08';
const [kind = 'klines', interval = '1h', only] = process.argv.slice(2);
const SETS = {
  klines: { root: 'data/futures/um/monthly/klines/', sub: `${interval}/`, dir: `data/vision/${interval}`, cols: [0, 1, 2, 3, 4, 7, 8, 10] },
  spot: { root: 'data/spot/monthly/klines/', sub: `${interval}/`, dir: `data/vision/spot-${interval}`, cols: [0, 1, 2, 3, 4, 7, 8, 10] },
  premium: { root: 'data/futures/um/monthly/premiumIndexKlines/', sub: `${interval}/`, dir: `data/vision/premium-${interval}`, cols: [0, 1, 2, 3, 4] },
  funding: { root: 'data/futures/um/monthly/fundingRate/', sub: '', dir: 'data/vision/funding', cols: [0, 2, 1] },
};
const set = SETS[kind];

async function get(url, as) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return as === 'text' ? res.text() : Buffer.from(await res.arrayBuffer());
      if (res.status === 404) return null;
      throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      if (i === 5) throw new Error(`${url}: ${e.message}`);
      await new Promise(r => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

async function listing(prefix, tag) {
  const out = [];
  for (let marker = ''; ;) {
    const xml = await get(`${BUCKET}?delimiter=/&prefix=${prefix}&max-keys=1000&marker=${encodeURIComponent(marker)}`, 'text');
    out.push(...[...xml.matchAll(new RegExp(`<${tag}>([^<]+)</${tag}>`, 'g'))].map(m => m[1]));
    if (!xml.includes('<IsTruncated>true')) return out;
    marker = /<NextMarker>([^<]+)/.exec(xml)?.[1] ?? out.at(-1);
  }
}

/** The single file inside a zip. */
function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), dir = buf.readUInt32LE(end + 16);
  const method = buf.readUInt16LE(dir + 10), crc = buf.readUInt32LE(dir + 16), size = buf.readUInt32LE(dir + 20), at = buf.readUInt32LE(dir + 42);
  const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.subarray(start, start + size);
  const text = method === 8 ? zlib.inflateRawSync(raw) : raw;
  if (zlib.crc32(text) !== crc) throw new Error('bad checksum');
  return text.toString('utf8');
}

async function pool(items, width, job) {
  let next = 0;
  await Promise.all(Array.from({ length: width }, async () => { while (next < items.length) await job(items[next++]); }));
}

fs.mkdirSync(set.dir, { recursive: true });
const symbols = only ? only.split(',') : (await listing(set.root, 'Prefix')).map(p => p.slice(set.root.length, -1)).filter(s => /^[A-Z0-9]+USDT$/.test(s));
// Contracts named 1000X or 1000000X hold that many coins; LUNA2 and DODOX are the contracts of LUNA and DODO.
const futures = new Set(kind === 'spot' ? fs.readdirSync('data/vision/1h').map(f => f.slice(0, -4)).flatMap(s => [s, s.replace(/^1000(000)?(?=[A-Z])/, ''), s.replace('LUNA2', 'LUNA'), s.replace('DODOX', 'DODO')]) : []);
const todo = symbols.filter(s => kind !== 'spot' || futures.has(s)).filter(s => !fs.existsSync(`${set.dir}/${s}.bin`));
console.log(kind, interval, symbols.length, 'symbols,', todo.length, 'to fetch');
let done = 0, failed = 0;
await pool(todo, 24, async (s) => {
  try {
    const keys = (await listing(`${set.root}${s}/${set.sub}`, 'Key')).filter(k => k.endsWith('.zip') && /(\d{4}-\d{2})\.zip$/.exec(k)?.[1] <= LAST_MONTH).sort();
    const rows = [];
    for (let i = 0; i < keys.length; i += 6) {
      for (const buf of await Promise.all(keys.slice(i, i + 6).map(k => get(FILES + k)))) {
        if (!buf) throw new Error('a listed file is missing');
        for (const line of unzip(buf).split('\n')) {
          if (!/^\d/.test(line)) continue;                  // some months have a header, some don't
          const f = line.split(',');
          const row = set.cols.map(c => Number(f[c]));
          if (row[0] > 1e14) row[0] /= 1000;                // spot files count microseconds from 2025 on
          rows.push(row);
        }
      }
    }
    rows.sort((a, b) => a[0] - b[0]);
    const clean = rows.filter((r, i) => i === 0 || r[0] !== rows[i - 1][0]);
    fs.writeFileSync(`${set.dir}/${s}.tmp`, Buffer.from(Float64Array.from(clean.flat()).buffer));
    fs.renameSync(`${set.dir}/${s}.tmp`, `${set.dir}/${s}.bin`);
  } catch (e) { failed++; console.log('failed', s, e.message); }
  if (++done % 100 === 0) console.log(done, 'of', todo.length);
});
console.log('finished,', failed, 'failed');
