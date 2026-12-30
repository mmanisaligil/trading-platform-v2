// ══════════════════════════════════════════════════════════════════
// LAB · CURRENCY QUOTES AROUND TOKYO'S FIXING      node lab/fx/fetch-ticks.js [USDJPY] [firstYear]
//
//   data/fx/<PAIR>-<YYYYMM>.bin   Float64 [t, bid, ask], the last quote of each second from 19:00 to 22:00 on the files' own clock, t in ms as if
//                                 that clock were UTC. Tokyo's 09:00 to 11:00 lies inside, in winter and in summer
//
// Source: histdata.com, tick files with bid and ask, free and without an account ("ready to be imported" for testing; no warranty). Two faults,
// found on 2026-12-31 by an attack and confirmed on the size of the moves around the fixing: the site says its clock is UTC − 5 all year, but it
// follows New York's summer time; and until May 2009 bid and ask are swapped. So the clock is stored as it is (lab/fx/fixing.js turns it into UTC),
// and the lower price is stored as the bid. One file at a time with a pause, through the page's own form. Private research only, not passed on.
// Nothing from 2025 on is asked for: that is the sealed period. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { Readable } from 'node:stream';

const pair = (process.argv[2] ?? 'USDJPY').toUpperCase(), SITE = 'https://www.histdata.com', wait = (ms) => new Promise(r => setTimeout(r, ms));
const FROM = 19 * 36e5, TO = 22 * 36e5;

async function zipOf(year, month) {
  const page = `${SITE}/download-free-forex-historical-data/?/ascii/tick-data-quotes/${pair.toLowerCase()}/${year}/${month}`;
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

/** The csv inside the zip, line by line. The quotes file is found by its name; a short text report lies beside it. */
async function* lines(b) {
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  for (let p = b.readUInt32LE(end + 16); b.readUInt32LE(p) === 0x02014b50;) {
    const n = b.readUInt16LE(p + 28), name = b.toString('utf8', p + 46, p + 46 + n), size = b.readUInt32LE(p + 20), at = b.readUInt32LE(p + 42);
    if (/\.csv$/i.test(name)) {
      const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
      yield* readline.createInterface({ input: Readable.from([b.subarray(from, from + size)]).pipe(zlib.createInflateRaw()) });
      return;
    }
    p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
}

for (let y = +(process.argv[3] ?? 2003); y <= 2024; y++) for (let m = 1; m <= 12; m++) {
  const file = `data/fx/${pair}-${y}${String(m).padStart(2, '0')}.bin`;
  if (fs.existsSync(file)) continue;
  const b = await zipOf(y, m), out = [];
  if (!b) { console.log(y, m, 'no file'); continue; }
  let second = -1;
  for await (const s of lines(b)) {
    const t = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13), +s.slice(13, 15), +s.slice(15, 18)), day = t % 864e5;
    if (!(day >= FROM && day < TO)) continue;
    const [, a, b2] = s.split(','), k = Math.floor(t / 1000);
    if (k === second) out.length -= 3;
    second = k;
    out.push(t, Math.min(+a, +b2), Math.max(+a, +b2));
  }
  fs.writeFileSync(file, Buffer.from(new Float64Array(out).buffer));
  if (m % 3 === 0) console.log(y, m, out.length / 3, 'quotes', (b.length / 1e6).toFixed(1), 'MB read');
  await wait(1500);
}
console.log('finished');
