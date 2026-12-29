// ══════════════════════════════════════════════════════════════════
// LAB · CRYPTO PRICES             (node-only)
//
// Bars and funding of single contracts from the Binance archive (data/vision/,
// fetch-archive.js), which ends at 2026-08, before the sealed period.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';

const HOUR = 36e5, STEP = { '5m': 300_000, '1h': HOUR };
const bin = (p) => { const b = fs.readFileSync(p); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

/**
 * prices('BTCUSDT', '1h') → { rows, close, held }
 *   rows            [{ known, t, o, c }], known = the close of the bar
 *   price(t)        the last close known at t, at most three hours old
 *   held(from, to)  what one unit long returned from the open at `from` to the open at `to`, after
 *                   funding; null when it couldn't be entered. A missing exit takes the last price before it.
 */
export function prices(symbol, interval) {
  const step = STEP[interval], raw = bin(`data/vision/${interval}/${symbol}.bin`), rows = [], openAt = new Map(), closeAt = new Map();
  for (let i = 0; i < raw.length; i += 8) {
    const t = raw[i];
    if (t + step > SEALED.crypto) break;
    rows.push({ known: t + step, t, o: raw[i + 1], c: raw[i + 4] });
    openAt.set(t, raw[i + 1]);
    closeAt.set(t + step, raw[i + 4]);
  }
  const f = bin(`data/vision/funding/${symbol}.bin`), funding = [];
  for (let i = 0; i < f.length; i += 3) if (f[i] < SEALED.crypto) funding.push([Math.round(f[i] / HOUR) * HOUR, f[i + 1]]);
  const price = (t) => { for (let x = t; x > t - 3 * HOUR; x -= step) if (closeAt.has(x)) return closeAt.get(x); return NaN; };
  const end = rows.at(-1).known;
  const held = (from, to) => {
    const a = openAt.get(from), b = to <= end ? openAt.get(to) ?? price(to) : NaN;
    if (!(a > 0 && b > 0)) return null;
    let paid = 0;
    for (const [t, rate] of funding) if (t > from && t <= to) paid += rate;
    return b / a - 1 - paid;
  };
  return { rows, price, held };
}
