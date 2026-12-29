// ══════════════════════════════════════════════════════════════════
// LAB · FILL ARCHIVE HOLES        node lab/crypto/fill-holes.js
//
// The monthly files miss a few days (48 coins in late February 2022, 49 in early
// April 2022). This asks Binance's public kline API for the missing hours and adds
// what it has. A hole that stays was a real halt or a relisting.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { NOT_COINS } from './not-coins.js';

const DIR = 'data/vision/1h', HOUR = 36e5, SEALED_FROM = Date.UTC(2026, 8, 1);
let holes = 0, filled = 0;
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.bin') && !NOT_COINS.has(f.slice(0, -4)))) {
  const b = fs.readFileSync(`${DIR}/${f}`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), add = [];
  for (let i = 8; i < a.length; i += 8) {
    const from = a[i - 8] + HOUR, to = a[i];
    if (to - from < HOUR) continue;
    holes++;
    for (let t = from; t < to; t += 1000 * HOUR) {
      const url = `https://fapi.binance.com/fapi/v1/klines?symbol=${f.slice(0, -4)}&interval=1h&startTime=${t}&endTime=${Math.min(to, t + 1000 * HOUR) - 1}&limit=1000`;
      let res = null;
      for (let k = 0; !res && k < 6; k++) { try { res = await fetch(url); } catch { await new Promise(r => setTimeout(r, 1000 * 2 ** k)); } }
      if (!res) throw new Error('no connection to Binance; run it again');
      if (!res.ok) { console.log(f, res.status); break; }
      for (const k of await res.json()) if (k[0] >= from && k[0] < to && k[0] < SEALED_FROM) add.push([k[0], +k[1], +k[2], +k[3], +k[4], +k[7], +k[8], +k[10]]);
      await new Promise(r => setTimeout(r, 150));
    }
  }
  if (!add.length) continue;
  filled += add.length;
  const rows = [...add];
  for (let i = 0; i < a.length; i += 8) rows.push([...a.subarray(i, i + 8)]);
  rows.sort((x, y) => x[0] - y[0]);
  fs.writeFileSync(`${DIR}/${f}`, Buffer.from(Float64Array.from(rows.flat()).buffer));
}
console.log(holes, 'holes,', filled, 'hours filled');
