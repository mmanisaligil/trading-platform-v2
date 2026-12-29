// ══════════════════════════════════════════════════════════════════
// LAB · US SESSIONS               (node-only)
//
// One row per regular US session for one ticker, from the 5-minute store. Both
// engines read it: stocks trade it, and crypto uses the index funds as a signal.
// Sessions from 2025-01-01 on are cut here and can't be asked for.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { normalizeCalendar } from '../../src/markets/us-session.js';
import { DATA_ROOT } from '../../tools/lib/binance.js';
import { readRth } from '../../tools/lib/equity-rth.js';
import { SEALED } from '../core/sealed.js';

const SLOT = 300_000, STRIDE = 6;

let days = null;
export function usCalendar() {
  days ??= normalizeCalendar(JSON.parse(fs.readFileSync(path.join(DATA_ROOT, 'equity', 'calendar.json'), 'utf8')).rows)
    .filter(d => d.close <= SEALED.stocks);
  return days;
}

/**
 * sessions(ticker) → [{ known, date, open, close, early, o, c, volume, dollars, px }] ascending.
 * px[k] is the price at 09:30 + 5k minutes: the open of that bar, NaN when no trade printed in it.
 */
export function sessions(ticker) {
  const flat = readRth(ticker), out = [];
  if (!flat) return out;
  const rows = flat.length / STRIDE;
  let r = 0;
  for (const d of usCalendar()) {
    while (r < rows && flat[r * STRIDE] < d.open) r++;
    const n = Math.round((d.close - d.open) / SLOT), px = new Float64Array(n).fill(NaN);
    let c = NaN, volume = 0, dollars = 0;
    for (; r < rows && flat[r * STRIDE] < d.close; r++) {
      const k = r * STRIDE;
      px[Math.round((flat[k] - d.open) / SLOT)] = flat[k + 1];
      c = flat[k + 4];
      volume += flat[k + 5];
      dollars += flat[k + 5] * flat[k + 4];
    }
    if (Number.isFinite(c)) out.push({ known: d.close, date: d.date, open: d.open, close: d.close, early: d.earlyClose, o: px[0], c, volume, dollars, px });
  }
  return out;
}

/** Bar slot of a New York clock time, e.g. slotOf('10:00') → 6. */
export const slotOf = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return (h * 60 + m - 570) / 5; };
