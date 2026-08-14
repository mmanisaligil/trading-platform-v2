// ══════════════════════════════════════════════════════════════════
// CONFIG · TIMEFRAME CONFIGURATION
//
// Extracted verbatim from engine.js v8.1 — values byte-identical, because
// the golden baseline captures `resolvedCfg` on every record.
//
// ⚠️ PROVISIONAL FOR v0.9
// The GATE values (minConf, minConfShort, watchThresh) were calibrated
// against the v0.8 blended scorer: a different bucket set, a different
// denominator, and no vetoes. They are NOT transferable to scenario
// scoring and must be re-derived per scenario from an open-gate run.
// See "v0.9 S1 Trend Continuation — Scenario Spec.md" §8.
//
// The GEOMETRY values (atrMult, beMult, tp1, tp2, entryBandMult) are
// ATR-normalised and port more reliably — but were still fitted to the
// v0.8 trade population, not a per-scenario one.
//
// Full v5.1→v8.1 calibration lineage: docs/ENGINE-CHANGELOG-v5-v8.md
// ══════════════════════════════════════════════════════════════════

// ── CIRCUIT BREAKER — regime-aware ────────────────────────────────
export const CIRCUIT_BREAKER = {
  maxConsecLoss: 5,    // NORMAL: pause after N consecutive losses
  resetOnWin:    true,
  regimeThresholds: {
    LOW:      6,       // more tolerant in calm markets
    NORMAL:   5,
    ELEVATED: 4,
    CHAOS:    3,       // hair-trigger in chaotic conditions
  },
};

// ── TF CONFIG ─────────────────────────────────────────────────────
// Fields:
//   label          — display string
//   interval       — exchange API interval string
//   candles        — kline limit for analysis
//   atrMult        — SL distance multiplier (ATR-based fallback)
//   beMult         — BE trigger offset (× ATR from entry). 1.0 = 1 ATR in profit
//   tp1 / tp2      — take-profit ATR multipliers
//   htfReq         — required higher timeframe for the HTF filter (null = none)
//   minConf        — min score % for LONG to be actionable        [PROVISIONAL]
//   minConfShort   — min score % for SHORT (always >= minConf)    [PROVISIONAL]
//   maxMove        — max % from EMA21 before EXTENDED             [→ ATR-normalise]
//   entryBandMult  — entry band width (× ATR). >1 widens the zone, cuts expiry
//   rL / rS        — RSI thresholds for LONG / SHORT scoring
//   watchThresh    — score % threshold for WATCH state            [PROVISIONAL]
//   note           — human-readable summary (consumed by the Watchdog checklist)
export const TFC = {
  '1m': {
    label:'1m', interval:'1m', candles:200,
    // [v8.0-FIX] minConfShort 45→68 — the v7.1-CAL open-gate override was never
    //            reverted. Micro-TF SHORT noise is maximal; 45 admitted junk.
    // [v8.1 EB-01] entryBandMult 1.0→1.15 · [v8.1 BE-01] beMult 0.8→1.1
    atrMult:0.7, beMult:1.1, tp1:1.2, tp2:2.0, htfReq:'5m',
    minConf:60, minConfShort:68, watchThresh:25, maxMove:0.8,
    entryBandMult:1.15, rL:30, rS:70,
    note:'[v8.1] 1m: entryBandMult 1.0→1.15 (EB-01) · beMult 0.8→1.1 (BE-01)'
  },
  '5m': {
    label:'5m', interval:'5m', candles:250,
    // [v8.0-FIX] minConfShort 45→66 — restored from the CAL override.
    // [v8.1 EB-01] entryBandMult 1.0→1.15 · [v8.1 BE-01] beMult 0.9→1.2
    atrMult:0.8, beMult:1.2, tp1:1.3, tp2:2.2, htfReq:'15m',
    minConf:58, minConfShort:66, watchThresh:25, maxMove:1.2,
    entryBandMult:1.15, rL:32, rS:68,
    note:'[v8.1] 5m: entryBandMult 1.0→1.15 (EB-01) · beMult 0.9→1.2 (BE-01)'
  },
  '15m': {
    label:'15m', interval:'15m', candles:300,
    // [v7.3-CAL] minConf 55→60 (60-70 was the only non-negative bucket)
    //            atrMult 1.2→1.0 — RR inversion fix: avg loss -1.78R exceeded
    //            avg win +1.18R; a tighter SL shrinks loss R and triggers BE sooner.
    //            entryBandMult 1.2→1.5 — 58.2% expiry, zone too tight for 15M momentum.
    // [v8.1 EB-01] entryBandMult 1.5→1.65 · [v8.1 BE-01] beMult 1.0→1.3
    atrMult:1.0, beMult:1.3, tp1:1.5, tp2:2.5, htfReq:'1h',
    minConf:60, minConfShort:68, watchThresh:30, maxMove:2,
    entryBandMult:1.65, rL:35, rS:65,
    note:'[v8.1] 15M: entryBand 1.5→1.65 (EB-01) · beMult 1.0→1.3 (BE-01)'
  },
  '1h': {
    label:'1H', interval:'1h', candles:300,
    // [v7.2-FIX] minConfShort 45→75 — CAL override never reverted; SHORT WR
    //            collapsed to 26.6% at gate 45. 75 was the v5.2 anchor.
    // [v7.3-CAL] entryBandMult 1.15→1.5 — 56.5% expiry was the primary bottleneck.
    //            10/23 signals filled at 1.15, and 80% WR on those that did fill
    //            confirms signal quality — the zone was the problem, not the signal.
    // [v8.1-CAL] entryBandMult 1.5→1.7 (CAL-03) — Wilder ATR reads lower than SMA
    //            ATR, narrowing bands vs the prior calibration baseline.
    // [v8.1 EB-01] entryBandMult 1.7→1.85 · [v8.1 BE-01] beMult 1.0→1.3
    //            (131 SL_BE exits at 21.3% — BE was firing before the move matured)
    atrMult:1.3, beMult:1.3, tp1:2.0, tp2:3.5, htfReq:'4h',
    minConf:50, minConfShort:75, watchThresh:25, maxMove:3,
    entryBandMult:1.85, rL:40, rS:60,
    note:'[v8.1] 1H: entryBand 1.7→1.85 (EB-01) · beMult 1.0→1.3 (BE-01)'
  },
  '4h': {
    label:'4H', interval:'4h', candles:400,
    // [v7.3-CAL] minConfShort 45→85 — 4H SHORT WR 19.6% across 2022-2026, with
    //            83% of trades being SHORT into a BTC bull cycle.
    // [v8.1-CAL] minConfShort 85→65 (CAL-01) — gate 85 combined with the B1
    //            inversion produced ZERO SHORTs across a 4-year run. Score
    //            suppression from the fixed denominator held SHORTs at 55-65.
    // [v8.1 EB-01] entryBandMult 1.8→1.95 · [v8.1 BE-01] beMult 1.0→1.3
    atrMult:1.8, beMult:1.3, tp1:2.5, tp2:5.0, htfReq:'1d',
    minConf:60, minConfShort:65, watchThresh:30, maxMove:4,
    entryBandMult:1.95, rL:45, rS:55,
    note:'[v8.1] 4H: entryBand 1.8→1.95 (EB-01) · beMult 1.0→1.3 (BE-01)'
  },
  '1d': {
    label:'1D', interval:'1d', candles:400,
    // [v8.0-FIX] minConfShort 45→70 — was BELOW minConf (45 < 50), i.e. logically
    //            inverted. 1D SHORT warrants the highest conviction gate.
    // [v8.1 EB-01] entryBandMult 1.0→1.15 · [v8.1 BE-01] beMult 1.2→1.5
    atrMult:2.0, beMult:1.5, tp1:3.5, tp2:7.0, htfReq:null,
    minConf:50, minConfShort:70, watchThresh:25, maxMove:6,
    entryBandMult:1.15, rL:50, rS:50,
    note:'[v8.1] 1D: entryBandMult 1.0→1.15 (EB-01) · beMult 1.2→1.5 (BE-01)'
  }
};
