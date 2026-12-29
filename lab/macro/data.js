// ══════════════════════════════════════════════════════════════════
// LAB · MACRO DATA                (node-only)
//
// Rates, the dollar, the long Nasdaq history and release days, each with the
// moment it became known. Measured on 2023–2024 first-release dates: a day's
// Treasury yield reaches FRED the next business day, index closes the same evening. The times here are never earlier.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { nyToUtcMs } from '../../src/markets/us-session.js';
import { FOMC } from './fomc.js';

const DAY = 864e5, iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const read = (name) => JSON.parse(fs.readFileSync(`data/macro/${name}.json`, 'utf8'));

export function nextWeekday(date) {
  let t = Date.parse(date) + DAY;
  while ([0, 6].includes(new Date(t).getUTCDay())) t += DAY;
  return iso(t);
}
const NEXT_MORNING = (date) => nyToUtcMs(nextWeekday(date), '08:00');  // the Treasury posts its yields the evening before
const SAME_EVENING = (date) => nyToUtcMs(date, '17:00');
const KNOWN = { NASDAQCOM: SAME_EVENING, VIXCLS: SAME_EVENING };

/**
 * macroRows('DGS2') → [{ known, date, v }]
 * The dollar index is revised later (88% of its values, and 2% of its one-month directions), so it comes as first
 * published, from 2019 on. Yields since 2015 were never revised.
 */
export const macroRows = (id) => id === 'DTWEXBGS'
  ? read('first-DTWEXBGS').map(([date, v, published]) => ({ known: SAME_EVENING(published), date, v }))
  : read(id).map(([date, v]) => ({ known: (KNOWN[id] ?? NEXT_MORNING)(date), date, v }));

/** Scheduled releases: [{ kind, date, at, known }]. The date is public weeks ahead; `known` says one week. */
export function releases() {
  const of = (kind, dates, time) => dates.map(date => ({ kind, date, at: nyToUtcMs(date, time), known: nyToUtcMs(date, time) - 7 * DAY }));
  return [...of('fomc', FOMC, '14:00'), ...of('cpi', read('release-cpi'), '08:30'), ...of('jobs', read('release-jobs'), '08:30')].sort((a, b) => a.at - b.at);
}
