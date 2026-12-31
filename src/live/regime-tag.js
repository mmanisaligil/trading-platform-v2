// The market state at one bar: volatility from the engine, trend from a 50/200 EMA stack. Why these two, and why no
// threshold is fitted, is in tools/harness/regime-layer.js, which tags whole runs with it. The panel tags one bar.

import { computeRegime } from '../core/regime.js';
import { emaArr } from '../core/math.js';

const C = 4; // close column

/**
 * classifyTrend(closes, {fast, slow}) → 'BULL' | 'BEAR' | 'CHOP' | 'UNKNOWN'
 * Classic moving-average stack. BULL = fast above slow AND price above fast;
 * BEAR = the mirror; anything mixed (a transition) is CHOP. No magnitude
 * threshold — the only inputs are the sign of (fast−slow) and (price−fast),
 * so there is nothing here fitted to the outcome.
 */
export function classifyTrend(closes, { fast = 50, slow = 200 } = {}) {
  if (!closes || closes.length < slow + 2) return 'UNKNOWN';
  const ef = emaArr(closes, fast);
  const es = emaArr(closes, slow);
  const i = closes.length - 1;
  const price = closes[i], f = ef[i], s = es[i];
  if (![price, f, s].every(Number.isFinite)) return 'UNKNOWN';
  if (f > s && price > f) return 'BULL';
  if (f < s && price < f) return 'BEAR';
  return 'CHOP';
}

/**
 * regimeAt(klines, i, {window, fast, slow}) → { vol, trend }
 * Classify the market state at bar i from the trailing `window` bars ending at
 * i (default 400 — the 4h TFC candle count; computeRegime uses only the last
 * ~100, the EMA stack needs `slow`+ bars).
 */
export function regimeAt(klines, i, { window = 400, fast = 50, slow = 200 } = {}) {
  const start = Math.max(0, i - window + 1);
  const slice = klines.slice(start, i + 1);
  const vol = safeVol(slice);
  const closes = slice.map(k => parseFloat(k[C]));
  const trend = classifyTrend(closes, { fast, slow });
  return { vol, trend };
}

function safeVol(slice) {
  try {
    const r = computeRegime(slice);
    return typeof r === 'string' ? r : (r?.regime ?? 'NORMAL');
  } catch { return 'NORMAL'; }
}
