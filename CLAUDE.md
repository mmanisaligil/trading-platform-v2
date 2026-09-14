# CLAUDE.md — Strategy Selector v0.9

Project instructions for Claude Code working in this repo. Read this first, then
**`AGENT-HANDOFF.md`** for the live state of the work.

> **Naming:** the project is **Strategy Selector**. **V.I.V.I.E.N.N.E.** is the AI
> analyst entity that performs the calibration and analysis work here — it is a
> persona, not the codebase. Don't reintroduce "Vivienne" as the project name.

## What this is

**Strategy Selector** is a scenario-based trading panel: signals evaluated over a
shared pure-compute engine, one `analyze()` market-state object `d` per bar. Node
ESM (`>=18`), Vite for the panel UI.

Ten scenarios are built (S1–S10). The architecture was designed as score-then-gate;
the evidence says otherwise — **every tradeable edge is veto + geometry, and the
score is telemetry** (`docs/S1-SCORING-DECISION.md`, `docs/S4-FINDINGS.md`).
Backtesting is finished; the project is in its **forward paper-test phase**
(`docs/PAPER-TEST-PROTOCOL.md`). Nothing trades real capital.

The engine core (`src/core/analyze.js`) was extracted **byte-identical** from the
prior monolith `engine.js` v8.1. That equivalence is guarded by a golden master.
Do not change engine output without updating the golden baseline deliberately and
explaining why.

## Layout

```
src/core/        analyze.js (orchestrator), detectors.js, math.js, primitives.js,
                 htf.js, regime.js            — the pure engine (golden)
src/scenarios/   contract.js (evaluate / signalModel / tradeable), sN-*.js + sN-geometry.js,
                 registry.js (every contract scenario + its research status: paper/parked/retired)
src/config/      opts.js (analyze flags), tfc.js (timeframe contract), intervals.js
src/live/        evaluate.js — the panel's ONE path into the engine (replay's seam, one bar),
                 htf-forming.js (browser twin of harness/htf-align.js)
src/adapters/    binance.js — browser, read-only fapi, closed bars only, no order path
src/ui/          the panel: main.js (hash router), app-state.js, screens/, charts/, styles/
index.html       Vite entry → npm run dev → http://127.0.0.1:5190
src/legacy/      scoring.js                   — reference, not the live path
tools/           run-sN.js (per-scenario backtests), fetch-klines.js, fetch-funding.js,
                 walk-forward.js, funding-cost.js, portfolio.js, risk-allocator.js,
                 stat-harden.js, paper-monitor.js, paper-run.js, golden-*.js, decide-*.js
tools/harness/   replay.js, simulator.js, htf-align.js, run-veto-scenario.js,
                 regime-layer.js, carry.js, xsection.js, positioning.js
tools/paper/     book.js (frozen paper book + fingerprint), engine.js (forward
                 recompute), ledger.js (merge, drift, decision rule)
tools/lib/       binance.js (kline cache), funding.js (funding cache + holding cost)
paper/           ledger.json + REPORT.md — the forward record (COMMITTED)
test/            *.test.js + golden/ (byte-compared baseline)
docs/            findings, protocol, decisions; docs/archive/ for retired handoff logs
data/            kline + funding cache (git-ignored, regenerable)
results/         backtest output (git-ignored)
```

## Commands

```bash
npm test                 # node --test over test/*.test.js
npm run golden:verify    # byte-compare engine output vs test/golden/ baseline
npm run golden:capture   # regenerate baseline — deliberate act only
npm run fetch            # rebuild the kline cache in data/
npm run fetch-funding    # rebuild the funding cache
npm run s1 … s10         # per-scenario backtests (see each tools/run-sN.js header)
npm run paper            # forward paper book: refresh, recompute, update paper/ledger.json
npm run dev              # the panel (Vite, 127.0.0.1:5190) — reads paper/ledger.json, never writes it
```

## Hard rules (this project's scar tissue)

1. **Never auto-commit a gate.** Calibration tools run with the gate fully open
   and print a *candidate* threshold. Promoting a number into any scenario's
   gates is a separate, deliberate human act.
2. **Engine output is golden.** `analyze.js` is byte-identical to v8.1. Run
   `npm run golden:verify` after touching anything under `src/core/`. Never let
   git normalise line endings on `test/golden/baseline*.json` (`.gitattributes`
   pins `-text -diff`).
3. **Diagnose, don't fit.** Do not retune a detector threshold to make a bucket
   fire or a number go positive. Report the distribution and let a human decide.
4. **Costs are real by default.** A gross/`--costs none` run is a diagnostic that
   separates "no edge" from "an edge smaller than the cost of trading it" — never
   a tradable result. Directional holds also pay funding (`tools/lib/funding.js`).
5. **The paper book is pre-registered.** `tools/paper/book.js` and every source it
   fingerprints are frozen for the life of book `paper-v1`. Never edit
   `paper/ledger.json` by hand, never `--accept-change` without a matching dated
   amendment in `docs/PAPER-TEST-PROTOCOL.md`, and never add a gate or sleeve to
   a running book — that is a new book with its own ledger and start date.

## Where the work stands

Historical testing is exhausted. After walk-forward, honest costs and a
multiple-testing correction, **no scenario is a confirmed edge**
(`docs/STAT-HARDENING-FINDINGS.md`): S2 is the least-bad survivor, S1 is a regime
bet, S9 carry has decayed. The only evidence left that the search did not touch is
**forward data**. The paper book (S2 core + S1 overlay, 4h, nine majors) runs from
2026-09-04. Current status is in `paper/REPORT.md`; session state in
`AGENT-HANDOFF.md`.

## The panel (frontend)

Rebuilt on the v0.9 engine with the v0.8 look (tokens in `src/ui/styles/tokens.css`).
The v0.8 audit's critical findings were all seams, so there are three rules:
- **Import, never copy.** The UI imports `src/core` and `src/scenarios` directly. The only
  way into the engine is `src/live/evaluate.js`, and `test/live-parity.test.js` pins it
  bar for bar against `replay()` for every registry scenario. Keep that test green.
- **No score headline.** Scenarios are veto + geometry. A score is telemetry. Parked and
  retired scenarios are displayed as research, never as signals.
- **Read-only.** There is no order path, and paper data is only ever read from the
  ledger. Built so far:
  - shell and landing
  - Paper Book
  - TradeRecon (the scenario scanner: `src/ui/recon/` for pips and the per-bar scan
    cache, `src/adapters/queue.js` for request pacing)
  - Watchdog (the per-pair deep view: `src/ui/watchdog/` for the veto board and verdict)
  - Predictive Engine (the S2 compression watch plus live order flow:
    `src/ui/predictive/`; it shares TradeRecon's scan cache through
    `src/ui/scan-service.js`)

  Macro is an optional placeholder whose plan is in `src/ui/modules.js`.
- **Live streams:** Binance market data is on `/market`, the book ticker on `/public`
  (see `src/adapters/binance.js`). A stream counts as live only once data arrives, and
  every screen falls back to REST while it doesn't.
