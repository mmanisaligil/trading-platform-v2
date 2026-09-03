# S8 · Cross-Sectional Momentum — findings

**Date:** 2026-09-03
S8 is the last of the momentum family and the other *structural* candidate: a market-
neutral **factor** that ranks the universe by trailing (vol-adjusted) momentum and
holds a book — long the top, short the bottom. It is documented across asset classes
and in crypto, and unlike the directional scenarios it is not a per-bar kline signal.
Tools: `tools/run-s8.js` (`npm run s8`), `tools/harness/xsection.js`. The cross-
sectional layer of the three-layer design.

---

## The result — a weak factor, not a tradeable edge

**18-name universe (9 majors + 9 illiquid alts), 4h, weekly rebalance (~monthly
lookback), vol-adjusted, 0.10%/rebalance cost:**

| | annualized | Sharpe | WR |
|---|--:|--:|--:|
| full 2021–2026 | +15.9% | **0.25** | 48% |
| out-of-sample 2024→ | +8.6% | **0.19** | 49% |

The return is positive — and, notably, positive *out-of-sample* (better than every
directional scenario). But the **Sharpe is ~0.2**, far below anything tradeable
(S9 carry was 3.25 full / 1.40 OOS). A factor at Sharpe 0.2 is barely distinguishable
from noise: the volatility of the long-short book swamps the thin premium.

Two things confirm it is not a real edge here:

1. **It is fragile to specification.** The *raw* (non-vol-adjusted) version is
   outright **negative** (−11% full, Sharpe −0.18); the vol-adjustment is doing the
   work. And across rebalance/lookback settings the sign and magnitude swing wildly
   (a sweep ran −65% to +25% annualized). A robust factor is not that
   configuration-dependent — this one is picking up regime, not a stable premium.
   (No config was promoted; the a-priori weekly/monthly/vol-adjusted default is
   reported, and the fragility itself is the finding — hard rule 3.)

2. **The short side is not real as modelled.** The book shorts whatever ranks
   weakest, which is routinely the **illiquid alts** (KSM, XTZ, BAT, …). Their
   borrow/short-availability and execution costs — unmodelled here — would erode or
   erase the +15.9%. On the majors alone there is too little dispersion to form a
   book.

---

## Why cross-sectional momentum is weak on THIS universe

The factor needs **dispersion** — relative winners and losers that decouple. Crypto
majors are dominated by a single beta: when BTC moves, everything moves, and an
18-name long-short book is mostly cancelling correlated noise. The documented crypto
cross-sectional momentum results are on **100–500 coin** universes, where the tails
genuinely separate and the short side is diversified across many small names. An
18-name book cannot reproduce that, and a bigger cached universe (with its own
survivorship and liquidity problems) is not available here.

---

## Verdict

S8 does **not** ship as a tradeable factor: positive return, but Sharpe ~0.2,
spec-fragile, and dependent on shorting illiquid names it cannot really short. It is
not retired-as-loser (the return is positive OOS) — it is **out of scope for this
universe**: the factor is real in principle but needs a universe this project does
not have. Nothing is promoted.

## What follows

1. **A larger universe** (100+ liquid perps) is the only honest way to test S8
   properly — and it is a data-collection project, not a tuning one.
2. **The family is complete.** Of the three new scenarios: S9 (carry) is the one real
   edge (and decaying); S10 (trend breakout) is marginal; S8 (cross-section) is weak
   on this universe. The lesson is consistent — the durable money is **structural and
   scarce**, and on the instruments and data at hand, funding carry is the only
   structural edge large enough to see.
