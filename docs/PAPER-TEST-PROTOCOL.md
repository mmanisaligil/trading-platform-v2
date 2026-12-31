# Forward paper-test protocol

**Date:** 2026-09-03
The walk-forward and cost model took the scenarios as far as historical data can: S2 is
the sturdiest directional edge, cost-proof but small; S1 pays only in trend regimes; S9
has decayed. The only remaining evidence that does not yet exist is **forward** — signals
scored on bars that had not printed when the rules were fixed. This protocol defines that
test so it cannot be fudged: the rules, sizing, reference band, and kill criteria are all
committed **here, before the live window**. `tools/paper-monitor.js` is the monitoring half.

> This is a research protocol for a **paper** (simulated, no capital) book. It is not
> investment advice and not a live-trading authorization. Progression to real capital is
> a separate human decision explicitly out of scope here.

---

## What goes on the paper book

| scenario | what to paper-trade | why |
|---|---|---|
| **S2 compression breakout** | two-sided, 4h, market entry, fixed target — the WF-S2 config verbatim | sturdiest OOS edge; costs barely touch it |
| **S1 trend continuation** | LONG only, 4h, **gated on a strong-trend regime** | edge is regime-conditional — paper-test the *overlay*, not a constant |

S9 is **not** on the book — rolling carry is negative on recent windows and a realistic
hedge cost makes it worse (`COST-MODELING-FINDINGS.md`). Nothing to forward-test.

## Fixed rules (committed before the live window)

1. **Signals:** exactly what the scenario emits — no discretionary filtering. Every
   eligible signal that clears geometry is a paper trade.
2. **Sizing:** fixed fractional risk — 1 unit of risk (`|entry − sl|`) per trade, equal
   weight. No pyramiding, no conviction sizing. Results are read in R, as in the backtest.
3. **Costs:** the same model the backtest clears — taker 0.04%/side, slippage 0.02%,
   maker 0.02% on limit fills — **plus** the funding-holding charge from
   `tools/funding-cost.js` applied to every closed paper trade. No gross numbers.
4. **One position per scenario per symbol at a time** (the runner's `freeFrom` rule).
5. **Horizon:** minimum 6 months or 20 closed trades per scenario, whichever is later.

## Reference band (from the full-sample backtest — the bar live must clear)

| scenario | reference E[R] | WATCH floor (0.5×) | KILL floor |
|---|--:|--:|--:|
| S2 | +0.23 | +0.115 | 0.0 |
| S1 LONG | +0.05 (post-funding) | +0.025 | 0.0 |

## Decision rule (what the monitor emits)

Run `node tools/paper-monitor.js <fresh results.json> [--dir LONG] --months 6` after each
scenario re-run on updated klines. Per window:

- **GO** — window E[R] ≥ reference. The edge is showing live; keep the paper book at
  reference size. *GO is never permission to skip to live capital — it is permission to
  keep collecting forward evidence.*
- **WATCH** — positive but below half the reference. A soft phase; keep on paper, do not
  size up, reassess next window.
- **KILL** — window E[R] < 0 over a full window. A **circuit-breaker**: halt the paper
  allocation and review. KILL means *do not advance*, not *proven anti-edge forever* — a
  single 6-month window is small-n (see caveat). Retire only on **two consecutive KILLs**
  or a window whose CI upper bound is below zero (significantly negative, not just noisy).
- **INSUFFICIENT** — fewer than 20 trades; decide nothing, keep paper-trading.

## Current reading (2026-09-03, on the WF results files — the pre-live baseline)

This is the *last historical* window, recorded so forward windows have something to move
against. It already shows why the protocol matters:

| scenario | trailing 6mo | n | verdict |
|---|--:|--:|---|
| **S1 LONG** | **+0.222** | 97 | **✓ GO** — in a hot trend regime right now |
| **S2** | **−0.303** | 36 | **✗ KILL** — in a drawdown on the freshest data |

**The ranking is inverted from the multi-year pool.** Pooled over five years S2 is the
robust edge and S1 the regime bet; on the *trailing six months* S1 is the one paying and
S2 is underwater. This is not a contradiction — it is the regime-dependence the rolling
walk-forward measured, now at the decision layer. It is the strongest possible argument
for paper-testing **both** and allocating by regime rather than committing to one static
"tradeable" scenario.

**Caveat on both readings:** n is small (36, 97) and both CIs span zero — S2's KILL is a
conservative *do-not-advance* on point estimate, not a demonstrated anti-edge; S1's GO is
encouraging, not significant. That is precisely why the next evidence must be forward, and
why the retire rule requires persistence, not a single window.

## How to run it forward

1. Re-fetch klines: `npm run fetch` (extends the cache to the latest bars).
2. Re-run each scenario over the full span (`npm run s2 …`, `node tools/run-s1.js … --dir`),
   writing a fresh results file — same flags as the WF runs, only the data is newer.
3. `node tools/paper-monitor.js <fresh file> [--dir LONG] --months 6` for each.
4. Log the verdict with its date. GO/WATCH → continue; two KILLs → retire that scenario
   from the book. Revisit the reference band only if the universe or config changes (a
   deliberate, documented act — never a quiet re-fit).

The discipline is the deliverable: the rules above were written before the forward window
exists, so whatever the market does next, the verdict is already defined.

---

## Amendment 1 (2026-09-13): the plumbing, the start date, and the S1 gate

Written when the paper-trading plumbing was built (`tools/paper-run.js`, `npm run paper`).
The sections above are left **as originally written**. Where they conflict, this amendment
supersedes them. **No forward bar was looked at before this amendment was written.** The
first `npm run paper` ran after it.

**A1.1 Forward start = 2026-09-04 00:00 UTC.** The scenario code (`src/`) was last changed on
2026-09-03 and this protocol was committed the same day. The kline cache used by every
analysis ended at the 2026-09-03 04:00 UTC 4h bar. So the first bar after both is clean
holdout: no analysis in the project has seen it. The start is fixed in
`tools/paper/book.js` (`PAPER_BOOK.start`).

**A1.2 S1 is paper-traded ungated; regime is a tag, not a filter.** The table above says
S1 is "gated on a strong-trend regime", but it never defined the gate. The later Tier-A
work then measured the obvious gate (the 50/200 trend stack) and found it **hurt**: S1's
CHOP trades beat its BULL trades, 0.127 vs 0.063 (`PORTFOLIO-FINDINGS.md`). Choosing any
other gate now would mean fitting it to the backtest (hard rule 3). So:
- S1 and S2 both take **every** eligible signal that clears geometry (rule 1 above,
  unchanged).
- Every paper trade is tagged at its signal bar with the volatility regime (engine
  `computeRegime`) and the trend regime (harness 50/200 stack), using
  `tools/harness/regime-layer.js`.
- Any "S1 as a regime overlay" question is answered **at review time** from those tags, on
  forward data. It is never applied as a live filter in this book. Adding a gate means a
  new book (`paper-v2`) with its own ledger and its own start date.

**A1.3 Sleeve configs are the WF runs verbatim.**
- **S2**: 4h, market entry, fixed exit.
- **S1**: 4h, **limit** entry (the WF-S1 run's entry model, which the table above did not
  state), fixed exit, LONG only by scenario definition.
- Universe for both: the nine majors (BTC ETH SOL BNB XRP ADA LINK AVAX DOGE).
- Costs: `COST_DEFAULTS` plus the funding charge from `tools/lib/funding.js`. Every E[R]
  the book reports is **net of funding**.

**A1.4 How the rule is applied forward.** The same thresholds as `paper-monitor.js`
(shared code: `tools/paper/ledger.js`), applied to **forward trades only**:
- Windows are 180 days, counted from the start date.
- The state is **COLLECTING** until at least 180 days have passed **and** at least 20
  trades have closed. The trailing reading is shown during that time but decides nothing.
- **RETIRE** means two consecutive completed-window KILLs, or a completed window whose CI
  upper bound is below zero.
- Trades are assigned to windows by their signal bar.

**A1.5 Integrity.**
- **The ledger (`paper/ledger.json`) is append-only.** Every run recomputes the whole book
  from the start date, then merges into the ledger. Once a signal is logged it can never
  disappear. Its plan (direction, stop, target) is frozen, and a final outcome can never
  be overwritten.
- **Violations are logged as DRIFT, not applied.** The logged record is kept, the run
  exits non-zero, and the drift appears in `paper/REPORT.md`.
- **Frozen sources are fingerprinted.** The ledger stores a hash of every source file that
  can change a signal, a fill or an R. If any of them changes, the run refuses to write
  unless it's given `--accept-change "<reason>"`. Every accepted change must also be
  recorded as a further amendment here.
- **Commit the ledger.** Its git history is the proof that forward results were recorded
  under the pre-registered rules.

**A1.6 How to run it.** Supersedes "How to run it forward" above.
- Run `npm run paper` after any 4h close (00/04/08/12/16/20 UTC). It refreshes bars and
  funding, recomputes the book, updates the ledger, and rewrites `paper/REPORT.md`.
- Missing runs loses nothing, because the recompute is deterministic. The only thing a
  late run changes is `firstSeenAt`, which records the lag.
- `paper-monitor.js` stays as the tool for reading a backtest results file. The forward
  verdict comes from `npm run paper`.

---

## Amendment 2 (2026-12-31): the book is ended early

**The user ended `paper-v1` on 2026-12-31** to start a new book in Rust. No rule of this protocol called for it.

- **Last bar:** 2026-12-30 12:00 UTC, day 117 of 180. No position was open and no entry was pending. No drift was ever logged.
- **S2:** 9 closed trades, all losses, E[R] −1.078. **S1:** 28 closed, E[R] +0.128, CI [−0.931, 1.723].
- **There is no verdict.** Both sleeves were still COLLECTING, and the end was decided after these numbers had been seen. So the book counts
  neither as passed nor as failed, for S1 or for S2.
- **The record stays:** `paper/ledger.json` and `paper/REPORT.md` are not edited, continued or deleted. `npm run paper` must not be run again.
- The daily Windows task is switched off, not deleted.
- The fingerprinted sources (`5332affbd42d`) no longer have to stay frozen. Git keeps the version that produced the record.
- **The next book is a new one:** own name, ledger, start date and rules, written down before its first bar. No trade of `paper-v1` counts in it.
