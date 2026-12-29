// ══════════════════════════════════════════════════════════════════
// RECON · SCANNER — one pair, one timeframe, the newest closed bar
//
// analyze() runs ONCE per (pair, tf, bar) and every registry scenario is
// evaluated from that one state (design doc §5.3). The result is cached by
// bar: re-scanning a pair whose newest closed bar has not changed costs no
// request and no analysis; changing filters or sort never rescans at all.
// ══════════════════════════════════════════════════════════════════

import { fetchClosedKlines } from '../../adapters/binance.js';
import { analyzeBar, evaluateScenarios, barsNeeded, htfBarsNeeded } from '../../live/evaluate.js';
import { htfIntervalFor } from '../../core/htf.js';
import { intervalMs } from '../../config/intervals.js';
import { SCENARIOS } from '../../scenarios/registry.js';
import { regimeAt } from '../../../tools/harness/regime-layer.js';
import { classifyPip } from './pips.js';
import { compressionView } from '../predictive/compression.js';

/** Open time of the newest bar on the tf grid that has fully closed by `now`. */
export function lastClosedOpen(tf, now = Date.now()) {
  const step = intervalMs(tf);
  return Math.floor(now / step) * step - step;
}

/**
 * createScanner({ queue }) → { get, isFresh, scan }
 * A record: { symbol, tf, barOpen, close, scannedAt, regime: { vol, trend }, pips[] }
 * pips follow SCENARIOS order (see ./pips.js for what each state means).
 */
export function createScanner({ queue }) {
  const cache = new Map();                       // `${symbol}|${tf}` → newest record
  const inFlight = new Map();                    // `${symbol}|${tf}|${barOpen}` → the scan already running

  const isFresh = (rec, now = Date.now()) => !!rec && rec.barOpen === lastClosedOpen(rec.tf, now);

  /** Two screens asking for the same pair on the same bar share one scan. */
  function scan(symbol, tf, { force = false } = {}) {
    const have = cache.get(`${symbol}|${tf}`);
    if (!force && isFresh(have)) return Promise.resolve({ rec: have, cached: true });
    const key = `${symbol}|${tf}|${lastClosedOpen(tf)}`;
    if (!inFlight.has(key)) inFlight.set(key, run(symbol, tf).finally(() => inFlight.delete(key)));
    return inFlight.get(key);
  }

  async function run(symbol, tf) {
    const htfTf = htfIntervalFor(tf);
    const [klines, htfKlines] = await Promise.all([
      queue.push(() => fetchClosedKlines(symbol, tf, barsNeeded(tf))),
      htfTf ? queue.push(() => fetchClosedKlines(symbol, htfTf, htfBarsNeeded(tf))) : Promise.resolve([]),
    ]);

    const state = analyzeBar({ klines, tf, htfKlines });
    const results = evaluateScenarios(state, SCENARIOS);
    const rec = {
      symbol, tf,
      barOpen: state.bar[0],
      close: parseFloat(state.bar[4]),
      scannedAt: Date.now(),
      // vol = the engine regime that resolved cfg; trend = the harness 50/200
      // stack the paper book tags trades with (tools/harness/regime-layer.js).
      regime: { vol: state.regime, trend: regimeAt(klines, klines.length - 1).trend },
      pips: SCENARIOS.map((entry, i) => classifyPip(results[i], entry)),
      // S2's precondition on this bar — the Predictive Engine's watch list.
      compression: compressionView(state.d),
    };
    cache.set(`${symbol}|${tf}`, rec);
    return { rec, cached: false };
  }

  return { get: (symbol, tf) => cache.get(`${symbol}|${tf}`) ?? null, isFresh, scan };
}
