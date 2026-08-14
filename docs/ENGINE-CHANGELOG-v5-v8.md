# Engine Calibration Lineage — v5.0 → v8.1

Preserved from the `engine.js` header block at extraction into v0.9.
This history predates this repository, so it exists nowhere in git. It is
the *why* behind every number in `src/config/tfc.js`.

**Read this before changing a TFC value.** Several parameters have been
moved and reverted more than once; the reverts are the interesting part.

---

## v8.1 — Audit fixes · dynamic denominator · entry band · SL-BE

**Phase 1 — audit fixes**
| ID | Change |
|---|---|
| A1 | `ENGINE_VERSION` constant added (single source of truth) |
| A2 | `atr()` → Wilder smoothing (was SMA — inconsistent with `computeRegime`) |
| A3 | `calcADX()` → proper Wilder-smoothed DI/DX/ADX (was single-pass approximation) |
| A4 | Absorption scoring → else-if chain (prevented last-write-wins overwrite) |
| A5 | POC migration scoring → else-if chain (same fix pattern) |
| A6 | S/R clustering tolerance → ATR-normalised (was a fixed 0.4%) |
| B1 | 4H SHORT gate made regime-aware — CHAOS/ELEVATED now *lowers* the gate |
| B4 | Pre-signal absorption capped at 24pts (was uncapped at 28) |

**Phase 1 regression calibration**
- CAL-01 `TFC['4h'].minConfShort` 85 → 65
- CAL-02 `adxChop` threshold 20 → 18 (Wilder ADX reads structurally lower)
- CAL-03 `entryBandMult` 1h 1.5→1.7, 4h 1.6→1.8

**Phase 2 — dynamic denominator (DD-01/02/03)**
Root cause it addressed: score inversion in backtest — the 40-50 bucket returned
+0.20R while the 50-60 bucket returned −0.05R. The fixed T3 denominator (86)
penalised good setups for modules that could never fire (null OI/LS data).
Dynamic denominators lifted good trades from ~39 to 50-55.

- T2 denominator: base 72, +15 if squeeze present, +12 if rsiDiv present
- T3 denominator: base floor 7, plus per-module credits when data is non-null
- `scoreTiers` gained `t2Denom` / `t3Denom` for debugging

**EB-01 — entry band widening.** All TFs `entryBandMult += 0.15`.
866 of 1,482 signals (58.4%) expired unfilled. Wilder ATR produces tighter
bands than the SMA ATR the prior calibration was fitted against.
*Roll back if post-Phase-2 expiry drops below 35%.*

**BE-01 — break-even trigger.** All TFs `beMult += 0.3`.
131 SL_BE exits (21.3%): BE fired at 1× ATR profit, price then reverted to a
flat exit. A trade that reached +1R typically had +1.3R available first.

---

## v8.0 — Setup classification layer + scoring architecture fixes

| ID | Change |
|---|---|
| V8-01 | Multi-signal direction gate (`resolveDirection`) — binary EMA gate → weighted vote |
| V8-02 | `TFC['1d'].minConfShort` 45→70 — it was BELOW `minConf`, i.e. inverted |
| V8-03 | `TFC['1m'].minConfShort` 45→68 · `TFC['5m']` 45→66 — CAL overrides restored |
| V8-04 | T3 negative asymmetry fix — `negPenalty` t2×1.3, t3×1.8 |
| V8-05 | `lsRatio` scoring made direction-aware (trading against the crowd = bonus) |
| V8-06 | Absorption gated on S/R proximity (`absorptionWeak` field added) |
| V8-07 | CVD upgraded to proportional delta (close-in-range method) |
| V8-08 | Wyckoff enriched with POC migration context |
| V8-09 | Pre-signal maturity caps: cross 40 · rsiDiv 16 · wyckoff 22 · fvg 16. Divisor 1.5→2.0 |
| V8-10 | `SETUP_LIBRARY` — 12 named archetypes · `classifySetup` router · T3 denom 71→86 |
| V8-11 | Regime ATR computation O(n×14) → O(n) Wilder smoothing |

---

## v7.3 — Backtest-driven calibration (15M · 1H · 4H)

**15m:** `minConf` 55→60 (60-70 was the only non-negative bucket) · `minConfShort`
45→68 · `atrMult` 1.2→1.0 (RR inversion: avg loss −1.78R exceeded avg win +1.18R;
a tighter SL shrinks loss R and triggers BE sooner) · `entryBandMult` 1.2→1.5
(58.2% expiry) · `watchThresh` 25→30

**1h:** `entryBandMult` 1.15→1.5 — 56.5% expiry was the primary bottleneck.
Only 10 of 23 signals filled, but **80% WR on those that did fill** confirmed the
signal quality was real; the entry zone was the problem, not the signal.

**4h:** `minConfShort` 45→85 — SHORT WR 19.6% across 2022-2026, with 83.6% of 55
trades being SHORT into a BTC bull cycle · `entryBandMult` 1.2→1.6 (41.5% expiry)

---

## v7.2 — Backtest bug-fix release

`TFC['1h'].minConfShort` 45 → 75 (SIM-003). The v7.1-CAL open-gate override was
never reverted; the SHORT gate at 45 admitted low-conviction trades at 26.6% WR.
Restored to the v5.2 anchor of 75.

---

## v7.1 — Tier scoring system (B3 threshold-gated blend)

T1 structural / T2 momentum / T3 confluence, with a structure gate at 0.50 that
switches the blend weights between `[0.55, 0.30, 0.15]` and `[0.70, 0.20, 0.10]`.

## v7.0 — Asset-agnostic regime detection

`computeRegime` (ATR percentile + Z-score dual confirmation) and `resolveParams`.
Upgrades require both metrics to agree; downgrades require only one.

## v6.0 — Absorption · POC migration · liquidity pressure

`detectAbsorption`, `calcPoCFull` (POC became an object — soft break),
`computeLiquidityPressure`. Denominator 160 → 195.

## v5.2 — Backtest calibration (15M + 1H BTC)

`TFC['15m'].atrMult` 1.0→1.2 (58.5% SL hit rate) · `TFC['1h'].minConf` 55→50
(best bucket 50-60 at 3.41R) · `TFC['1h'].minConfShort` 63→75 (SHORT WR 0% in
6 trades) · `crossProx` cap 10→7 · `wyckoff` spring cap 12→8 · CVD bonus gated
on EMA stack alignment · `$` DOM helper removed from the engine (audit E-01)

## v5.1 — Backtest calibration (2018–2026 BTC/ETH 4H)

`TFC['4h'].minConf` 50→60 (best bucket 60-70 at 1.35R) · `atrMult` 1.6→1.8
(SL too tight, 49% hit rate) · `minConfShort` introduced per TF (SHORT WR 22%
vs LONG 54%) · SHORT requires CHoCH bear (−15pt penalty if absent) ·
StochRSI `preBullCross`/`preBearCross` boolean logic bug fixed
(`!kp<dp` is always false)

## v5.0 — Pre-signal intelligence layer

`preSignal` maturity scoring and the WAIT/HUNT/FORMING/WATCH state machine.

---

## Recurring failure mode worth noting

`minConfShort` was overridden to 45 for an open-gate calibration run in v7.1 and
then **left in place across three separate timeframes**, requiring individual
rediscovery and reversion in v7.2 (1h), v8.0 (1m, 5m, 1d) and v8.1 (4h).

The v0.9 lesson: an open-gate calibration run must never write its temporary
value into committed config. Run with the gate injected, not edited.
