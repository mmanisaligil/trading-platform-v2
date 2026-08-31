// ══════════════════════════════════════════════════════════════════
// CONFIG · ANALYZE OPTIONS — single source of truth
//
// ── Audit H-01, one half of the fix ───────────────────────────────
// In v0.8 the panel ran PANEL_OPTS and the backtest ran ANALYZE_OPTS,
// declared in two files that never referenced each other. The backtest
// switched off `useCrossEvents` and `useWyckoff` with the comment
// "expensive — off for speed". Downstream of the v8.1 dynamic
// denominator that shrank t3Denom (median 43 backtest vs 71 live) and
// the two systems disagreed on `signalState` for 25.8% of bars.
//
// [measured 2026-08-31] the speed premise was false. BTCUSDT 1h, 200
// analyze() calls over a 500-bar window, extracted v0.9 core:
//
//     all modules on           0.52 ms/bar    44k bars → 23 s
//     crossEvents+wyckoff off  0.47 ms/bar    44k bars → 21 s
//
// Two seconds per 44,000-bar run. The real batch cost is
// detectBBKCSqueeze (audit L-07), which both profiles had enabled.
//
// So there is no trade-off to make: ONE profile, exported once, imported
// by the panel and the harness alike. Divergence is now impossible
// without deleting this file.
// ══════════════════════════════════════════════════════════════════

/**
 * The analysis profile the system runs. Live and backtest MUST both use
 * this object — never a local literal, never a spread-with-overrides.
 *
 * Frozen so an accidental `ANALYZE_OPTS.useWyckoff = false` in one
 * consumer throws in strict mode instead of silently forking behaviour
 * for every other consumer in the process.
 */
export const ANALYZE_OPTS = Object.freeze({
  useEMA200:      true,
  useStructure:   true,
  useDivergence:  true,
  useSqueeze:     true,
  useCrossEvents: true,   // was false in the harness — see header
  useWyckoff:     true,   // was false in the harness — see header
  useCVD:         true,
  useAbsorption:  true,
  useVWAP:        true,
});

/**
 * The market the calibration lineage is fitted on.
 *
 * ── Audit H-01, the other half ────────────────────────────────────
 * The panel trades Binance USDT-M perpetuals (fapi). The v0.8 harness
 * fetched spot klines (api/v3) — a different instrument with roughly an
 * order of magnitude less volume on the same bar, which feeds volRatio,
 * calcPoCFull, calcCVD, detectAbsorption and detectWyckoff.
 *
 * Every cached file under `01 - Engine Backtesting v2/historical-data`
 * is spot. None of it is admissible for calibration; it is retained only
 * as the frozen fixture corpus for the golden master, where it proves
 * legacy/new engine equivalence and its market is irrelevant.
 */
export const CALIBRATION_MARKET = 'perp';

// The timeframe → higher-timeframe mapping is NOT declared here. It is
// `TFC[tf].htfReq`, and it stays the only copy — v0.8 kept a second one
// in backtest.js (HTF_MAP, "mirrors TFC.htfReq") which is the same
// two-sources-of-truth defect this file exists to remove. Read it with
// htfIntervalFor() from src/core/htf.js.
