// ══════════════════════════════════════════════════════════════════
// STOCKS · SESSION DAYS   (pure — browser and node)
//
// Turns 5-minute bars into the days the strategies read (./strategies.js):
// slots from the open, plus the ATR, volume profile and previous close of the
// sessions before. The backtest and the live view build days here, so a live
// day can't be read differently from a tested one.
// ══════════════════════════════════════════════════════════════════

import { SLOT_MS, ATR_DAYS, sessionStats } from './strategies.js';

/** Bars arrive flat: [t, o, h, l, c, v] per bar, ascending, regular hours only or not. */
export const STRIDE = 6;
const MAX_SLOTS = 78;
const LONG_GAP_MS = 30 * 86_400_000;

/**
 * buildDays(flat, calendar) → one entry per calendar day (same index as `calendar`), null where unusable.
 * Usable: the 14 previous sessions exist after the ticker's last gap of more than 30 days.
 */
export function buildDays(flat, calendar) {
  const rows = flat.length / STRIDE;
  let start = 0;
  for (let i = 1; i < rows; i++) if (flat[i * STRIDE] - flat[(i - 1) * STRIDE] > LONG_GAP_MS) start = i;

  const raw = [];
  let r = start;
  for (const d of calendar) {
    while (r < rows && flat[r * STRIDE] < d.open) r++;
    const n = Math.round((d.close - d.open) / SLOT_MS);
    const day = { date: d.date, open: d.open, n, o: nan(n), h: nan(n), l: nan(n), c: nan(n), v: new Float64Array(n) };
    let hi = -Infinity, lo = Infinity, last = NaN;
    for (; r < rows && flat[r * STRIDE] < d.close; r++) {
      const k = r * STRIDE, s = Math.round((flat[k] - d.open) / SLOT_MS);
      day.o[s] = flat[k + 1]; day.h[s] = flat[k + 2]; day.l[s] = flat[k + 3]; day.c[s] = last = flat[k + 4]; day.v[s] = flat[k + 5];
      hi = Math.max(hi, day.h[s]); lo = Math.min(lo, day.l[s]);
    }
    raw.push(Number.isFinite(last) ? { ...day, hi, lo, last } : null);
  }

  return raw.map((day, i) => {
    if (!day || i <= ATR_DAYS) return null;
    let tr = 0;
    const volMean = new Float64Array(MAX_SLOTS), count = new Int32Array(MAX_SLOTS);
    for (let j = i - ATR_DAYS; j < i; j++) {
      const p = raw[j], q = raw[j - 1];
      if (!p || !q) return null;
      tr += Math.max(p.hi, q.last) - Math.min(p.lo, q.last);
      let cum = 0;
      for (let s = 0; s < Math.min(p.n, MAX_SLOTS); s++) { cum += p.v[s]; volMean[s] += cum; count[s]++; }
    }
    for (let s = 0; s < MAX_SLOTS; s++) volMean[s] /= count[s];
    day.prevClose = raw[i - 1].last; day.prevHigh = raw[i - 1].hi; day.prevLow = raw[i - 1].lo; day.atr = tr / ATR_DAYS; day.volMean = volMean;
    day.stats = sessionStats(day);
    return day;
  });
}
const nan = (n) => new Float64Array(n).fill(NaN);

/** The day as it stood at `now`: only bars that have closed. The forming bar is never read. */
export function dayUntil(day, now) {
  const done = Math.max(0, Math.min(day.n, Math.floor((now - day.open) / SLOT_MS)));
  const cut = { ...day };
  for (const f of ['o', 'h', 'l', 'c', 'v']) cut[f] = day[f].slice(0, done);
  cut.stats = sessionStats(cut);
  return cut;
}
