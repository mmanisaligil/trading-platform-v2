// ══════════════════════════════════════════════════════════════════
// WATCHDOG · DEEP SCAN — one pair, one timeframe, the newest closed bar
//
// The same seam TradeRecon and the parity test use (analyzeBar →
// evaluateScenarios over the registry), but the full market state `d` and the
// raw contract results are kept, because the deep view renders them.
// ══════════════════════════════════════════════════════════════════

import { fetchClosedKlines } from '../../adapters/binance.js';
import { analyzeBar, evaluateScenarios, barsNeeded, htfBarsNeeded } from '../../live/evaluate.js';
import { htfIntervalFor } from '../../core/htf.js';
import { SCENARIOS } from '../../scenarios/registry.js';
import { regimeAt } from '../../../tools/harness/regime-layer.js';

export async function deepScan(symbol, tf) {
  const htfTf = htfIntervalFor(tf);
  const [klines, htfKlines] = await Promise.all([
    fetchClosedKlines(symbol, tf, barsNeeded(tf)),
    htfTf ? fetchClosedKlines(symbol, htfTf, htfBarsNeeded(tf)) : Promise.resolve([]),
  ]);
  const state = analyzeBar({ klines, tf, htfKlines });
  return {
    symbol, tf, klines, state,
    results: evaluateScenarios(state, SCENARIOS),
    trend: regimeAt(klines, klines.length - 1).trend,
    barOpen: state.bar[0],
    scannedAt: Date.now(),
  };
}
