// The words of the 24-hour range, one copy for the Predictive Engine and Watchdog.

import { px, utc } from '../lib/format.js';
import { MIN_AGE_DAYS } from './day-range.js';

/** A forecast, so no more digits than it can carry. */
export const edgePx = (price) => px(Number(price.toPrecision(4)));
export const rangePct = (r) => `+${r.upPct.toFixed(1)} / −${r.downPct.toFixed(1)}%`;
export const rangeHours = (r) => `${utc(r.from).slice(5)} to ${utc(r.until).slice(5)} UTC`;

/** Why a pair has no range to show, or null when it has one. rec: the loader's record, failed: an error text. */
export function noRange(symbol, { isCoin, rec, busy, failed }) {
  if (!isCoin) return `No range: ${symbol} isn’t a coin contract of the pair list, and the range was tested on coins only.`;
  if (!rec) return busy ? 'Reading a month and a half of hourly prices…' : failed ? `The range of ${symbol} could not be read: ${failed}` : `The range of ${symbol} is not read yet.`;
  if (rec.state === 'young') return `No range yet: ${symbol} has ${rec.age} days of history and the range needs ${MIN_AGE_DAYS}.`;
  if (rec.state === 'gaps') return `No range: too many hourly prices of ${symbol} are missing in the last month.`;
  return null;
}
