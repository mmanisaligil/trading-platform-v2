# Decision register

Binding decisions only, each short, dated and linked to its source. The source has the reasoning, and it wins if
the two differ. History, measurements and old assumptions are in [CHRONICLE.md](CHRONICLE.md); planned work is in
[ROADMAP.md](ROADMAP.md).

**How to use it.** Add a row when a source states something as decided. Never promote a finding or a suggestion.
Don't delete a replaced row: mark it superseded and link the new one. The three groups show who decided. Where the
source doesn't say, the row is in group 2.

Handoffs are cited as **H1** ([2026-08-31 to 09-03](archive/AGENT-HANDOFF-2026-08-31_to_2026-09-03.md)),
**H2** ([2026-09-13 to 09-14](archive/AGENT-HANDOFF-2026-09-13_to_2026-09-14.md)) and
**H3** ([2026-10-11 to 2027-01-01](archive/AGENT-HANDOFF-2026-10-11_to_2027-01-01.md)).

## 1. Decided by the user

| Date | Decision | Source |
|---|---|---|
| 2026-09-13 | The panel is plain ES modules, with no framework. | H2, log "frontend phases 1+2" |
| 2026-10-11 | Two hubs: Crypto Trading and Stock Trading. | [STOCKS-PLAN](STOCKS-PLAN.md), Decisions |
| 2026-10-11 | Stocks get a new strategy: catch a long or short early, enter with a stop, close 50% at TP1 and 50% at TP2. | [STOCKS-PLAN](STOCKS-PLAN.md) |
| 2026-10-11 | Stocks are intraday only: flat before the close. | [STOCKS-PLAN](STOCKS-PLAN.md) |
| 2026-10-11 | Stock orders are entered by hand on Binance USDT-M TradFi perps. The panel has no order path. | [STOCKS-PLAN](STOCKS-PLAN.md) |
| 2026-10-11 | Stock account: $50, $10 margin per ticker at 3x, at most 5 positions. | [STOCKS-PLAN](STOCKS-PLAN.md) |
| 2026-10-11 | Stock data comes from Alpaca's free tier. | [STOCKS-PLAN](STOCKS-PLAN.md) |
| 2026-12-28 | The project is **Trading Platform**. Strategy Selector is its engine; V.I.V.I.E.N.N.E. is the AI analyst persona. | [CLAUDE.md](../CLAUDE.md), Naming |
| 2026-12-28 | The hygiene audit's whole fix plan is approved. | Coordinating session's brief, recorded in H3 |
| 2026-12-29 | No trading until a theory is proven. | Chat; [REBUILD-PLAN](archive/REBUILD-PLAN.md) |
| 2026-12-29 | The rebuild plan is approved, with a first round of six theories. | [REBUILD-PLAN](archive/REBUILD-PLAN.md) |
| 2026-12-29 | Research continues in rounds beyond the first six theories. Every attempt is counted. The AI layer is approved. | Chat; [REBUILD-PLAN](archive/REBUILD-PLAN.md), section 8 |
| 2026-12-29 | The stock track stays, on an engine separate from crypto. | Chat; [REBUILD-PLAN](archive/REBUILD-PLAN.md) |
| 2026-12-31 | The roadmap with nine studies before costs is approved, to be built in parallel without waiting for further decisions, with a report at each build stage. | Chat; [ROADMAP](ROADMAP.md) |
| 2027-01-01 | After gate 2: wait for new data. The recorder keeps collecting for some months, and no new research is done until then. | Chat; [GATE-2](research/map/GATE-2.md) |
| 2027-01-01 | The panel gets a full Macro screen, without any trading signal. | Chat; `src/ui/macro/` |
| 2027-01-01 | One narrow exception to the pause: check on 2020 to 2023 prices whether an "80% of the time within ±X%" range holds. Sizes only, no screen changes. The pause stays otherwise. | Chat; [METHOD](research/2027-01-01-range/METHOD.md) |
| 2027-01-01 | A second narrow exception: 2024 to August 2026 is opened once for the 24-hour range. Nothing is built from it yet, and the years stay shut for everything else. | Chat; [METHOD-NEWER](research/2027-01-01-range/METHOD-NEWER.md) |
| 2027-01-01 | A third narrow exception: the sealed crypto months 2026-09-04 to 2026-12-31 are downloaded and opened once, for the repair of the 24-hour range only. The repair is learned once on 2020 to August 2026. Nothing is built, and the months stay sealed for everything else. | Chat; [PLAN-CALM-COINS](research/2027-01-01-range/PLAN-CALM-COINS.md) |
| 2027-01-01 | The Predictive Engine shows each coin's repaired 24-hour range and its own record of the last 30 days. Size only, never a signal. The label calm, normal or wild waits until the stock comparison is over. | Chat; `src/ui/predictive/day-range.js` |
| 2027-01-01 | Watchdog shows the same range beside each setup's target and stop. Information only: no verdict, veto or signal may read it. | Chat; `src/ui/watchdog/range-check.js` |
| 2027-01-01 | Watchdog and TradeRecon show an S1 plan as refused when its limit entry lies at or past its stop, as the simulator does. Display only: S1's rules stay. | Chat; `src/ui/recon/min-risk.js` |
| standing | Commits and PRs carry no `Co-Authored-By` trailer and no "Generated with Claude Code" line. | [AGENTS.md](../AGENTS.md), Attribution; [audit](archive/HYGIENE-AUDIT-2026-12-28.md), finding 5 |

## 2. Recorded as decided, decider not stated

### Project rules

| Date | Decision | Source |
|---|---|---|
| standing | The five hard rules: no auto-committed gate, golden engine output, diagnose instead of fitting, real costs by default, a pre-registered paper book. | [CLAUDE.md](../CLAUDE.md), Hard rules |
| 2026-09-02 | A scenario may propose a gate only after a `decide-*-score.js` experiment beats its own veto-only baseline, with a paired-bootstrap lift interval that excludes zero. Until then it ships veto-only. | [AGENTS.md](../AGENTS.md), rule 1; [S1-SCORING-DECISION](S1-SCORING-DECISION.md) |
| 2026-08-31 | A deliberate engine change is first checked with `golden-verify.js --legacy`, field by field, and only then rebaselined. | [ENGINE-FIXES-v09](ENGINE-FIXES-v09.md) |
| 2026-08-31 | Only perp klines are admissible for calibrating a gate. Spot is for structure and regime checks. | [H-01](archive/H-01-CALIBRATION-LOOP.md), Data admissibility |
| 2026-08-31 | `detectAbsorption` is not retuned to make it fire. It needs a designed decision, still open. | [ENGINE-FIXES-v09](ENGINE-FIXES-v09.md) |
| standing | The panel imports the engine and never copies it, shows no score headline, and is read-only. | [CLAUDE.md](../CLAUDE.md), The panel |
| standing | Commits and pushes happen only when the user asks. | [AGENTS.md](../AGENTS.md), Attribution |

### Scenario status

"Parked" is an unconfirmed lead; "retired" is a proven anti-edge. Every scenario's `gates` stays `null`.

| Date | Decision | Source |
|---|---|---|
| 2026-09-02 | S1 is veto-only and LONG-only. Its score is telemetry. | [S1-SCORING-DECISION](S1-SCORING-DECISION.md) |
| 2026-09-02 | S2 is entered at market with a fixed target. | [S2-FINDINGS](S2-FINDINGS.md), What follows |
| 2026-09-03 | S3 is retired. | [S3-SCORING-DECISION](S3-SCORING-DECISION.md) |
| 2026-09-03 | S4 is parked. | [S4-FINDINGS](S4-FINDINGS.md), Status |
| 2026-09-03 | S5 is parked: its full form can't be backtested. | [S5-FINDINGS](S5-FINDINGS.md), Decision |
| 2026-09-03 | S6 is parked. | [S6-FINDINGS](S6-FINDINGS.md), Decision |
| 2026-09-03 | S7 is retired. | [S7-FINDINGS](S7-FINDINGS.md), Decision |
| 2026-09-03 | S8 (cross-section) and S9 (carry) live beside the scenario contract, each with its own runner. | H1, log "momentum family started" |
| 2026-09-03 | S8 is not promoted: out of scope for an 18-name universe. | [S8-FINDINGS](S8-FINDINGS.md), Verdict |
| 2026-09-03 | S9 is not on the paper book. | [PAPER-TEST-PROTOCOL](PAPER-TEST-PROTOCOL.md), What goes on the paper book |
| 2026-09-03 | S10 is parked and runs with a fixed exit by default. | [S10-FINDINGS](S10-FINDINGS.md) |
| 2026-09-03 | S2 is not to be deployed as a confirmed edge. It is a hypothesis for the forward test. | [STAT-HARDENING-FINDINGS](STAT-HARDENING-FINDINGS.md) |

### Paper book `paper-v1`

The protocol is the rulebook. These rows only point into it.

| Date | Decision | Source |
|---|---|---|
| 2026-09-03 | Signals, sizing, costs, reference band and verdict rule were fixed before the forward window. | [PAPER-TEST-PROTOCOL](PAPER-TEST-PROTOCOL.md) |
| 2026-09-03 | ~~S1 is gated on a strong-trend regime.~~ **Superseded 2026-09-13** by A1.2. | [PAPER-TEST-PROTOCOL](PAPER-TEST-PROTOCOL.md), first table |
| 2026-09-13 | The forward window starts 2026-09-04 00:00 UTC. | Same, A1.1 |
| 2026-09-13 | S1 runs ungated. Regime is a tag read at review, never a filter. A gate means a new book. | Same, A1.2 |
| 2026-09-13 | Sleeve settings and the nine-major universe are the walk-forward runs' own. | Same, A1.3 |
| 2026-09-13 | No verdict before 180 days and 20 closed trades. | Same, A1.4 |
| 2026-09-13 | The ledger is append-only, frozen sources are fingerprinted, and an accepted change needs a dated amendment. | Same, A1.5 |
| 2026-09-03 | Moving to real capital is a separate human decision, outside the protocol. | Same, opening note |
| 2026-12-31 | `paper-v1` is ended early, without a verdict. The next paper book is a new one, in Rust. | Chat; same, Amendment 2 |

### Stock track

| Date | Decision | Source |
|---|---|---|
| 2026-10-11 | Research universe `us-eq-v1` is frozen at 60 tickers, with its selection bias stated. | [STOCKS-PLAN](STOCKS-PLAN.md); `src/stocks/universe.js` |
| 2026-10-11 | A stock strategy gets its own book. `paper-v1` is never touched. | [STOCKS-PLAN](STOCKS-PLAN.md), Rules carried over |
| 2026-10-11 | Strategy candidates are pre-registered before testing and judged against a random-entry null. | [STOCKS-PLAN](STOCKS-PLAN.md), P2 and Rules |
| 2026-10-11 | Real money on the stock track (P5) is for the user to decide, after P2 and P4. | [STOCKS-PLAN](STOCKS-PLAN.md), Phases |
| 2026-10-11 | P2 charges funding on every simulated hold that crosses a settlement. | [EQUITY-DIAGNOSTICS](EQUITY-DIAGNOSTICS.md), section 6 |

## 3. Defaults an agent chose

These hold until the user says otherwise. The user has not confirmed them.

| Date | Default | Source |
|---|---|---|
| 2026-10-11 | On stocks, the stop moves to break-even after TP1. | [STOCKS-PLAN](STOCKS-PLAN.md), Defaults taken |
| 2026-10-11 | Leveraged and inverse ETPs and pre-IPO contracts are excluded. | [STOCKS-PLAN](STOCKS-PLAN.md), Defaults taken |

## Superseded naming

| Date | Decision | Source |
|---|---|---|
| 2026-09-02 | ~~The project is named Strategy Selector.~~ **Superseded 2026-12-28**: that is now the engine's name. | H1, log "branding rename" |
