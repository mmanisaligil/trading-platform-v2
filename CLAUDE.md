# CLAUDE.md — Trading Platform (Strategy Selector engine v0.9)

Project instructions for Claude Code working in this repo. Read this first, then
**`AGENT-HANDOFF.md`** for the live state of the work.

> **Naming (user, 2026-12-28):** the project is **Trading Platform**. **Strategy
> Selector** is the engine inside it, currently v0.9. **V.I.V.I.E.N.N.E.** is the AI
> analyst entity that performs the calibration and analysis work here — it is a
> persona, not the codebase. Don't reintroduce "Vivienne" as the project name.

> **Location:** this repo is `C:\MM\trading-platform\strategy-selector`. The older
> versions (`../legacy/`), the design and audit documents (`../docs/`) and the key files
> (`../keys/`, never open them) sit beside it, outside git. Nothing uses `C:\M` any more.
> The S1 spec that `src/config/tfc.js` cites is in `../docs/`.

## What this is

**Trading Platform** is a scenario-based trading panel on the Strategy Selector engine:
signals evaluated over a shared pure-compute engine, one `analyze()` market-state object
`d` per bar. Node ESM (22.13+ or 24+, see `engines` in `package.json`), Vite for the panel UI.

It has two tracks (two hubs on the landing page):
- **Crypto**: Binance USDT-M majors. The first forward paper test was ended on 2026-12-31. Most
  of this file is about it.
- **Stocks**: started 2026-10-11. US equities, with Alpaca SIP for history and Binance
  TradFi perps as the venue. Intraday only, manual entry, $10 × 3x, 5 slots. Plan and
  decisions: `docs/STOCKS-PLAN.md`.

Ten scenarios are built (S1–S10). The architecture was designed as score-then-gate;
the evidence says otherwise — **every tradeable edge is veto + geometry, and the
score is telemetry** (`docs/S1-SCORING-DECISION.md`, `docs/S4-FINDINGS.md`).
Paper book `paper-v1` ended early on 2026-12-31, without a verdict (`docs/PAPER-TEST-PROTOCOL.md`, Amendment 2).
**Research is paused since 2027-01-01** (the user's decision) until the recorder has some months of data.
Nothing trades real capital.

The engine core (`src/core/analyze.js`) was extracted **byte-identical** from the
prior monolith `engine.js` v8.1, guarded by a golden master. Do not change engine
output without updating the golden baseline deliberately and explaining why.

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
                 (also the US-equity TradFi perps: fetchEquityPerps);
                 alpaca.js — browser, through the local read-only proxy only
src/markets/     us-session.js — US session model from Alpaca's calendar (DST, early closes)
src/stocks/      instruments.js (TradFi perp ↔ US ticker), sizing.js (the $10 × 3x account,
                 50/50 legs, order ticket), universe.js (research universe us-eq-v1, FROZEN),
                 strategies.js + days.js (E1–E3, one path for backtest and panel), verdicts.js
                 (their results, set by hand from docs/STOCKS-P2-FINDINGS.md)
src/ui/          the panel: main.js (hash router), app-state.js, screens/, charts/, styles/, and one folder
                 per module (recon, watchdog, predictive, stocks, paper, research, macro)
index.html       Vite entry → npm run dev → http://127.0.0.1:5190
src/legacy/      scoring.js                   — reference, not the live path
tools/           fetch-klines.js, golden-*.js, stock-trial.js (Rust against JavaScript on live prices)
tools/harness/   replay.js, simulator.js, htf-align.js,
                 equity.js (intraday stock trades, random entries, 5-slot account)
tools/lib/       binance.js (kline cache),
                 alpaca.js (SIP bars + calendar + assets cache), env.js (.env loader),
                 args.js (command-line options),
                 significance.js (deflated Sharpe, clustered resampling, selection test),
                 equity-rth.js (regular-hours 5-minute store in data/equity/rth/)
tools/           equity-p2.js, equity-history.js, equity-spread.js,
                 vite-alpaca-proxy.js (GET-only allowlisted proxy; keys stay server-side)
lab/             the JavaScript research core (docs/archive/REBUILD-PLAN.md): core/ (clock, account, judge, test list, learners),
                 macro/, stocks/ and crypto/ (separate engines), cli.js, tests.jsonl (every locked test, append-only);
                 results in docs/LAB-FINDINGS.md
rust/            the desktop app, the Rust lab, downloads, the map, the recorder and the base of a paper book (rust/README.md)
map/             register.json (the 88 frozen questions), answers.jsonl, results.json (for the Research screen). Written by Rust only
archive/         node-2026-12/: the S1 to S10 backtests, the ended book's programs and other JavaScript nothing uses. A record, doesn't run
paper/           ledger.json + REPORT.md — the forward record (COMMITTED)
test/            *.test.js + golden/ (byte-compared baseline)
docs/            DECISIONS.md (binding), CHRONICLE.md (history, never binding), ROADMAP.md
                 (what's next), findings, protocol; README.md is the index; docs/archive/ for finished documents
data/            git-ignored. Mostly regenerable, but data/recorded/ (the recorder's output) can NOT be downloaded again
.env             Alpaca and FRED keys (git-ignored; template .env.example). Never in the browser.
results/         backtest output (git-ignored)
```

## Commands

```bash
npm test                 # node --test over test/*.test.js
npm run lint             # ESLint (eslint.config.js)
npm run golden:verify    # byte-compare engine output vs test/golden/ baseline
npm run golden:capture   # regenerate baseline — deliberate act only
npm run fetch            # rebuild the kline cache in data/
npm run dev              # the panel (Vite, 127.0.0.1:5190) — reads paper/ledger.json, never writes it
npm run app              # build the desktop app: rust/target/release/trading-platform.exe
npm run trial            # compare the stock answers of Rust and JavaScript on live prices
npm run build            # production build of the panel → dist/
npm run preview          # serve that build on 127.0.0.1:5191
npm run equity:history   # stock track: SIP 5-minute regular-hours history, 60 tickers (about 40 min)
npm run equity:spread    # stock track: sample the live bid/ask spread while the US market is open
npm run equity:p2        # stock track P2: the registered test (-- --slippage 3); spec is hash-locked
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
   a tradable result. Directional holds also pay funding.
5. **Every paper book is pre-registered.** Its rules and sources are frozen while it runs. `paper-v1` has ended: its
   ledger is a finished record. Never edit
   `paper/ledger.json` by hand, never `--accept-change` without a matching dated
   amendment in `docs/PAPER-TEST-PROTOCOL.md`, and never add a gate or sleeve to
   a running book — that is a new book with its own ledger and start date.

## Where the work stands

**No scenario is a confirmed edge** (`docs/STAT-HARDENING-FINDINGS.md`), no locked lab test gave a method for real money
(`docs/LAB-FINDINGS.md`), and the map found only effects far below costs (`docs/research/map/GATE-2.md`).
The paper book `paper-v1` (S2 core + S1 overlay, 4h, nine majors) ran from 2026-09-04 to 2026-12-30. Its last status is in
`paper/REPORT.md`, session state in `AGENT-HANDOFF.md`, next steps in `docs/ROADMAP.md`.

## The panel (frontend)

Rebuilt on the v0.9 engine with the v0.8 look (tokens in `src/ui/styles/tokens.css`).
The v0.8 audit's critical findings were all seams, so there are three rules:
- **Import, never copy.** The UI imports `src/core` and `src/scenarios` directly. The only
  way into the engine is `src/live/evaluate.js`, and `test/live-parity.test.js` pins it
  bar for bar against `replay()` for every registry scenario. Keep that test green.
- **No score headline.** Scenarios are veto + geometry. A score is telemetry. Parked and
  retired scenarios are displayed as research, never as signals.
- **Read-only.** There is no order path, and paper data is only ever read from the
  ledger. Built: shell and landing, Paper Book, and
  - TradeRecon (the scenario scanner: `src/ui/recon/` for pips and the per-bar scan
    cache, `src/adapters/queue.js` for request pacing)
  - Watchdog (the per-pair deep view: `src/ui/watchdog/` for the veto board and verdict; the coin's 24-hour range beside each
    plan is information only, and no verdict may read it)
  - Predictive Engine (each coin's tested 24-hour range, the S2 compression watch and live order flow: `src/ui/predictive/`;
    shares TradeRecon's scan cache through `src/ui/scan-service.js`)
  - Research (the recorder's status and the map's results: `src/ui/research/`; the verdicts come from `map/results.json`,
    which the map's own program writes)
  - Macro (rates, dollar, VIX, gold, Fear & Greed, Bitcoin dominance: `src/ui/macro/`). Background only: no scenario may
    read it, and it never calls a figure good or bad. Rust asks the sources (`rust/crates/feeds/src/background.rs`), so it
    works in the desktop app only
- **Hubs:** `#/crypto` and `#/stocks`. Modules carry a `hub` field (`src/ui/modules.js`).
  The stock hub has Stock Recon, Stock Watchdog (`src/ui/stocks/`: the day's candles, levels
  and the three setups with their verdicts) and the Order Ticket (manual entry; the panel only
  writes the plan). The Stock Paper Book is a placeholder until a candidate passes.
- **Keys:** Alpaca needs keys. They live in `.env` and are added by the Vite server's
  proxy (`tools/vite-alpaca-proxy.js`), which is GET-only and allowlisted (market data,
  clock, calendar, assets). Orders, positions and account are refused, and
  `test/stocks.test.js` pins that. Never read a key in browser code.
- **Live streams:** Binance market data is on `/market`, the book ticker on `/public`
  (see `src/adapters/binance.js`). A stream counts as live only once data arrives, and
  every screen falls back to REST while it doesn't.
