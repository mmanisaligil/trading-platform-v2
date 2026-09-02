# CLAUDE.md — Strategy Selector v0.9

Project instructions for Claude Code working in this repo. Read this first, then
**`AGENT-HANDOFF.md`** for the live state of the work.

> **Naming:** the project is **Strategy Selector**. **V.I.V.I.E.N.N.E.** is the AI
> analyst entity that performs the calibration and analysis work here — it is a
> persona, not the codebase. Don't reintroduce "Vivienne" as the project name.

## What this is

**Strategy Selector** is a scenario-scored trading panel: signals scored over a
shared pure-compute engine. Seven planned scenarios (S1–S7), each **score-then-
gate**, evaluated per bar over one `analyze()` market-state object `d`. Node ESM
(`>=18`), Vite for the panel UI.

The engine core (`src/core/analyze.js`) was extracted **byte-identical** from the
prior monolith `engine.js` v8.1. That equivalence is not incidental — it is
guarded by a golden master. Do not change engine output without updating the
golden baseline deliberately and explaining why.

## Layout

```
src/core/        analyze.js (orchestrator), detectors.js, math.js, primitives.js,
                 htf.js, regime.js            — the pure engine
src/scenarios/   contract.js (evaluate), s1-trend-continuation.js, s1-geometry.js
src/config/      opts.js (analyze flags), tfc.js (timeframe contract)
src/legacy/      scoring.js                   — reference, not the live path
tools/           run-s1.js, fetch-klines.js, analyze-ranking.js, golden-*.js,
                 measure-divergence.js
tools/harness/   replay.js, simulator.js, htf-align.js   — backtest machinery
test/            *.test.js + golden/ (byte-compared baseline)
docs/            findings, fixes, calibration-loop write-ups
data/            kline cache (git-ignored, regenerable via npm run fetch)
results/         backtest output (git-ignored)
```

## Commands

```bash
npm test                 # node --test over test/*.test.js
npm run golden:verify    # byte-compare engine output vs test/golden/ baseline
npm run golden:capture   # regenerate baseline — deliberate act only
npm run fetch            # rebuild the kline cache in data/
npm run s1               # S1 calibration run (see tools/run-s1.js header for flags)
npm run dev              # Vite panel
```

S1 run example: `node tools/run-s1.js --symbols BTCUSDT,ETHUSDT,SOLUSDT --tf 4h --from 2020-01-01 --entry limit --label R2`

## Hard rules (this project's scar tissue)

1. **Never auto-commit a gate.** Calibration tools run with the gate fully open
   and print a *candidate* threshold. Promoting a number into `S1.gates` (or any
   scenario's gates) is a separate, deliberate human act. The recurring failure in
   this lineage (v7.1→v8.1, rediscovered three times) was an open-gate run's
   temporary value silently becoming committed config. `S1.gates` is currently
   `null` on purpose.
2. **Engine output is golden.** `analyze.js` is byte-identical to v8.1. Run
   `npm run golden:verify` after touching anything under `src/core/`. Never let
   git normalise line endings on `test/golden/baseline*.json` (`.gitattributes`
   pins `-text -diff`).
3. **Diagnose, don't fit.** Do not retune a detector threshold to make a bucket
   fire or a number go positive. Report the distribution and let a human decide.
4. **Costs are real by default.** A gross/`--costs none` run is a diagnostic that
   separates "no edge" from "an edge smaller than the cost of trading it" — never
   a tradable result.

## Where the work stands

S1 calibration is complete through R4. Headline: **the edge lives in S1's vetoes
and geometry, not in its score** (composite rank-correlation with outcome ≈ 0).
Open decisions are the current focus — see `AGENT-HANDOFF.md` and
`docs/S1-VALIDATION.md`.
