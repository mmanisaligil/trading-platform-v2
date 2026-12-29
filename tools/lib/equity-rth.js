// ══════════════════════════════════════════════════════════════════
// DATA · REGULAR-HOURS 5-MINUTE HISTORY   (node-only)
//
// The stock research store: SIP 5-minute bars of the regular session only,
// split-adjusted, one binary file per ticker. The full tape with extended
// hours is about 480,000 bars per ticker; the strategies trade regular hours
// only (pre-market prints are noisy — docs/EQUITY-DIAGNOSTICS.md §2).
//
//     data/equity/rth/NVDA.bin    Float64 [t, o, h, l, c, v] per bar, ascending
//     data/equity/rth/NVDA.json   provenance + integrity
//
// A file is one fetch on one adjustment base. It is never extended: a later
// split would mix two price bases. To move the end date, fetch again.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { STRIDE } from '../../src/stocks/days.js';
import { B, EQUITY_DIR, ADJUSTMENT, fetchBars, barIntegrity } from './alpaca.js';

export const RTH_DIR = path.join(EQUITY_DIR, 'rth');
const fileOf = (ticker, ext) => path.join(RTH_DIR, `${ticker.replace('.', '-')}.${ext}`);

export function readRthMeta(ticker) {
  const p = fileOf(ticker, 'json');
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}

/** readRth(ticker) → Float64Array of [t, o, h, l, c, v] rows, or null when it was never fetched. */
export function readRth(ticker) {
  const p = fileOf(ticker, 'bin');
  if (!fs.existsSync(p)) return null;
  const buf = fs.readFileSync(p);
  return new Float64Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

/** Keep the bars that open inside a regular session. `days` ascending, from normalizeCalendar. */
export function regularHours(rows, days) {
  const out = [];
  let d = 0;
  for (const r of rows) {
    while (d < days.length && r[B.T] >= days[d].close) d++;
    if (d === days.length) break;
    if (r[B.T] >= days[d].open) out.push(r);
  }
  return out;
}

/** fetchRth({ ticker, startMs, endMs, days }) — fetch, filter and store one ticker. Returns its meta. */
export async function fetchRth({ ticker, startMs, endMs, days }) {
  const all = await fetchBars({ symbol: ticker, timeframe: '5Min', startMs, endMs });
  const rows = regularHours(all, days);
  const flat = new Float64Array(rows.length * STRIDE);
  rows.forEach((r, i) => flat.set([r[B.T], r[B.O], r[B.H], r[B.L], r[B.C], r[B.V]], i * STRIDE));
  const { longGaps, ...integrity } = barIntegrity(rows);
  const meta = {
    source: 'alpaca', feed: 'sip', adjustment: ADJUSTMENT, session: 'regular hours', ticker, timeframe: '5Min',
    requested: [new Date(startMs).toISOString(), new Date(endMs).toISOString()],
    firstBar: rows.length ? new Date(rows[0][B.T]).toISOString() : null,
    lastBar: rows.length ? new Date(rows.at(-1)[B.T]).toISOString() : null,
    integrity: { ...integrity, longGaps }, fetchedAt: new Date().toISOString(),
  };
  fs.mkdirSync(RTH_DIR, { recursive: true });
  fs.writeFileSync(fileOf(ticker, 'bin'), Buffer.from(flat.buffer));
  fs.writeFileSync(fileOf(ticker, 'json'), JSON.stringify(meta, null, 2));
  return meta;
}
