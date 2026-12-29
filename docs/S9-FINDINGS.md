# S9 · Funding Carry — findings

> **Correction 2026-12-29.** The yearly returns below are too high. The code counted a funding payment before the rate
> could be known, and gave extra weight to settlements that only one coin had. Recalculated at 0.50% cost, 2021 to
> 2026-09-03: **+4.52% a year instead of +8.13%**, and **−1.25% a year since June 2024**. Source:
> [master report](research/2026-12-29/MASTER-REPORT.md). The figures below stay as they were first published.

**Date:** 2026-09-03
S9 is the second momentum-family scenario and the first that is **not a directional
kline signal** — it is a delta-neutral **carry**: hold the funding-receiving side
(perp hedged against spot) while funding is elevated, and collect the funding stream.
It is the funding edge the research doc actually documents (delta-neutral carry,
Sharpe ~6.1) — the *opposite* of S5, which faded the crowd directionally and lost.
Tools: `tools/run-s9.js` (`npm run s9`), `tools/harness/carry.js`. It lives **beside**
the veto-only contract (no `d`, no geometry) — the carry layer of the three-layer
design.

---

## The result — the first clean edge in the project, and the first to be measured out-of-sample

**Full sample (2021–2026), nine majors, equal-weight portfolio:**

| round-trip cost | annualized | Sharpe |
|---|--:|--:|
| 0.25% (optimistic) | **+11.1%** | 4.61 |
| 0.50% (realistic) | **+8.1%** | 3.25 |
| 1.0% (harsh) | +2.2% | 0.76 |
| stricter entry (0.06%/8h) @ 0.50% | +9.9% | 4.04 |

Every one of the nine symbols is individually positive (annualized +2.7% to +14.6%,
Sharpe 1.4–8.7). This is the documented carry edge showing up in our own data — and
the first scenario in the whole project with a high Sharpe and consistent positive
returns across the universe. It validates the design instinct: the funding edge is
real **as carry**, exactly where S5's directional fade found nothing.

### But it has decayed — the out-of-sample test is the headline

| period | annualized (0.5% cost) | Sharpe |
|---|--:|--:|
| 2021–2026 (full) | +8.1% | 3.25 |
| **2024–2026 (held out)** | **+0.75%** | **1.40** |

The rich carry was **2021–2023** — the leverage-mania era of persistent extreme
funding. **Out-of-sample on 2024–2026 it compresses to +0.75% annualized.** That is
still *positive out-of-sample* — the first thing in this entire project to survive a
train/test split at all — but it is a shadow of the headline. This is exactly what
carry trades do as a market matures and the trade crowds: the edge arbitrages away.
S9 is **real but compressed**; sizing to the 2021–2023 return would be fitting the
past.

---

## Honest caveats (this is a carry FLOOR, not a promise)

1. **The delta-neutral assumption is first-order.** "Price legs cancel" holds only
   for a clean continuous hedge. Hedge slippage, basis drift, and the tail risk that
   the hedge breaks in a liquidation cascade are **not modelled** — each erodes the
   Sharpe. The real number is below these.
2. **Cost-sensitive.** It breaks near a 1% round-trip; a stricter entry threshold
   (fewer, longer episodes, less re-entry churn) is the robust configuration.
3. **~20% deployment.** Capital is in the trade only during elevated funding; the
   annualized figures are on always-available capital. Higher utilisation means
   leverage or rotation — and more risk.
4. **Operationally a two-legged trade** (perp + spot), not a click on the signal
   panel. Different execution and margin machinery.
5. Not investment advice — this is an analysis of a backtest.

---

## Where it leaves the project

S9 is the **first NEW tradeable edge** the rebuild has produced, and it is a
different *shape* than everything before it — which is the whole point of the
three-layer architecture (signals · cross-section · carry). The lesson compounds the
S1–S7 finding: on liquid crypto majors, the durable money is **structural** (carry),
not in directional kline patterns — and even the structural edge is **compressing**
as the market matures.

## What follows

1. **Model the hedge honestly** before believing the Sharpe — add spot-leg slippage
   and a basis series (the fetcher supports `--market spot`), and a cascade-tail
   stress. The Sharpe after that is the real one.
2. **Re-run S9 on a rolling window**, not one split — the decay is the story, and a
   walk-forward would show whether +0.75% is a floor or still falling.
3. **S8 (cross-sectional momentum)** is the last of the family — the other structural
   edge, and the one most likely (like carry) to have been richer early. Build it
   with the same out-of-sample discipline from the start.
