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
