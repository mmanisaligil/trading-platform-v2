// ══════════════════════════════════════════════════════════════════
// LAB · FUNDS BY THE MINUTE       (node-only)
//
// One-minute bars of a few large funds, regular hours, from fetch-funds.js. A view at a
// moment holds only minutes that have ended: at 10:00 the last one is 09:59 to 10:00.
// Session i, minute m; m = 0 starts at 09:30. A shortened session has fewer minutes.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';
import { usCalendar } from '../macro/sessions.js';

export const MINUTES = 390, FIELDS = 6, OPEN = 0, HIGH = 1, LOW = 2, CLOSE = 3, VOLUME = 4, MINUTE = 60_000;
const DIR = 'data/equity/funds', START = Date.UTC(2016, 0, 1);

export class Funds {
  /** bars: { SYM: Float32Array [sessions × 390 × 6] } */
  constructor(days, bars) { this.days = days; this.bars = bars; this.sealedFrom = SEALED.stocks; }

  static load(names) {
    const days = usCalendar().filter(d => d.open >= START && d.close <= SEALED.stocks), bars = {};
    for (const s of names) {
      const b = fs.readFileSync(`${DIR}/${s}.bin`);
      bars[s] = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      if (bars[s].length !== days.length * MINUTES * FIELDS) throw new Error(`${s}: the file doesn't match the calendar`);
    }
    return new Funds(days, bars);
  }

  at(now) {
    if (!(now < this.sealedFrom)) throw new Error('asked for a moment inside the sealed period');
    return new FundsView(this, now);
  }

  withFutureChanged(cut, change) {
    const bars = {};
    for (const [s, a] of Object.entries(this.bars)) {
      const b = bars[s] = a.slice();
      this.days.forEach((d, i) => {
        if (d.close <= cut) return;
        for (let m = Math.max(0, Math.floor((cut - d.open) / MINUTE)); m < MINUTES; m++) {
          const at = (i * MINUTES + m) * FIELDS, k = change.factor();
          for (let f = 0; f < FIELDS; f++) b[at + f] *= k;
        }
      });
    }
    return new Funds(this.days, bars);
  }

  /** Any bar, past or future. Only for measuring what a decision earned. */
  value(sym, i, m, field) { return this.bars[sym][(i * MINUTES + m) * FIELDS + field]; }
}

export const minutesOf = (day) => Math.round((day.close - day.open) / MINUTE);

class FundsView {
  constructor(world, now) {
    this.world = world; this.now = now; this.days = world.days;
    let lo = 0, hi = world.days.length;                    // sessions that have opened by now
    while (lo < hi) { const mid = (lo + hi) >> 1; if (world.days[mid].open <= now) lo = mid + 1; else hi = mid; }
    this.today = lo - 1;
    this.done = lo ? Math.min(minutesOf(world.days[lo - 1]), Math.floor((now - world.days[lo - 1].open) / MINUTE)) : 0;   // minutes of today that have ended
  }

  /** NaN when nothing traded; an error when the minute hasn't ended. */
  bar(sym, i, m, field) {
    if (i > this.today || (i === this.today && m >= this.done)) throw new Error('a view only looks back');
    return this.world.value(sym, i, m, field);
  }
  /** The first trade of the day is known one minute after the opening at the latest. */
  open(sym, i) { return this.bar(sym, i, 0, OPEN); }
  close(sym, i) { return this.bar(sym, i, minutesOf(this.days[i]) - 1, CLOSE); }
}
