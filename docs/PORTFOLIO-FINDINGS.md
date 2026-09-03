# Regime layer + S1/S2 allocator — findings

**Date:** 2026-09-03 · Tier-A items 1 (regime layer) + 2 (portfolio allocator)
The rolling walk-forward showed edges are regime-dependent and that S1/S2 invert by
regime (S1 hot now, S2 in a drawdown). This pass built the machinery to exploit that —
a shared regime classifier and an allocator that combines the sleeves — and measured
whether a regime-conditioned S1+S2 book beats either scenario alone. **It does not, yet
— and the reason is instructive.**

Tools (offline, golden untouched):
- `tools/harness/regime-layer.js` — tags every trade with two regimes: **volatility**
  (the engine's `computeRegime`, verbatim — LOW/NORMAL/ELEVATED/CHAOS) and **trend** (a
  harness 50/200 EMA stack — BULL/BEAR/CHOP, pure sign/stack logic, nothing fitted).
- `tools/portfolio.js` — combines results files under a policy, tags by regime, and
  compares the joint book to each sleeve in-sample and out; writes the book for
  `walk-forward.js`.

---

## What the regime layer revealed (its real payoff was diagnostic)

Tagging S1 and S2 trades by trend regime immediately overturned an a-priori assumption:

| sleeve | BULL | BEAR | CHOP |
|---|--:|--:|--:|
| **S1** trend continuation (LONG) | 874 trades, **E 0.063** | 0 trades | 160 trades, **E 0.127** |
| **S2** compression breakout | 97, **E 0.068** | 91, **E 0.33** | 140, **E 0.28** |

- **S1's CHOP trades beat its BULL trades** (0.127 vs 0.063), and it fires *no* BEAR
  trades. "Trend continuation does best in a trend" is not what the data says — a gate
  that keeps only trend-aligned S1 keeps its *worse* bucket. (n=160 is small; could be
  noise — but it is emphatically not the assumed direction.)
- **S2's edge is concentrated in BEAR and CHOP** (0.33 / 0.28), and is weak in BULL
  (0.07). A compression breakout pays when the market is **not** already trending up —
  an a-priori-plausible, forward-testable refinement (deprioritize S2-in-BULL).

The layer did exactly what a regime layer is for: it showed **where** each edge lives.
That is the durable output of this pass.

---

## The allocator result: equal-weight combination does not beat S2 alone

| book | full E[R] | test (≥2024) E[R] | note |
|---|--:|--:|---|
| S1 alone | 0.073 (spans 0) | 0.037 (spans 0) | weak, regime-dependent |
| **S2 alone** | 0.23 (spans 0) | **0.39 [0.08, 0.74] ✓** | the confirmed OOS edge |
| combined · **union** | 0.111 **[0.001, 0.225] ✓** | 0.126 (spans 0) | smoother, more active |
| combined · **regime-gate** | 0.111 (spans 0) | 0.119 (spans 0) | gate dropped S1's better trades |

**Three honest conclusions:**
1. **Combining at equal risk dilutes the strong sleeve.** S2's out-of-sample +0.39 gets
   averaged down to ~0.12 by S1's weaker, more numerous trades. The joint book's test
   CI spans zero; S2's alone does not. If the goal is the highest OOS expectancy, the
   answer is *trade S2*, not *trade S1+S2 equally*.
2. **My regime gate did not help — it slightly hurt.** It removed 180 net trades
   (S1's non-trend-aligned, including the better CHOP ones) and left expectancy
   unchanged at 0.111 while widening the CI back across zero. The naive union is as good
   or better. This is the hard-rule lesson in miniature: an a-priori gate that sounds
   right (trend scenario → trend regime) must still be *measured*, and this one failed.
3. **Diversification is real but it buys smoothness, not peak return.** The combined
   book is positive in 16/20 rolling calendar windows (vs S1's 10/20), never CI-negative,
   and its full-sample union CI clears zero on 1362 trades — a steadier, more deployable
   equity curve than S1 alone. What it does not do is beat the single best edge on
   expectancy.

---

## What this implies for construction (a-priori, to forward-test — NOT fit here)

The finding is not "portfolios don't help" — it is "**equal risk is the wrong weighting**."
The confirmed edge (S2) should be the **core**; S1 is a **satellite** that adds
trend-regime participation and activity, and should carry *less* risk, not equal risk.
The a-priori-defensible next policies, to be judged by forward evidence rather than tuned:
- **Risk-parity / inverse-vol weighting** (weight each sleeve by 1/σ of its R series —
  uses dispersion, not expected return, so it does not peek at the mean).
- **Regime-sizing rather than regime-gating** — scale a sleeve's risk by its a-priori
  regime affinity (e.g. S2 heavier in BEAR/CHOP) instead of a hard on/off gate that
  throws away trades and widens the CI.
- **S2-core + S1-overlay** at a fixed, documented risk ratio (e.g. 2:1), never a ratio
  optimized on the backtest.

## Standing verdict after Tier A (1+2)
The regime layer is built and is diagnostic gold; the allocator is built and honest.
**A regime-conditioned equal-risk S1+S2 book is smoother but does not beat S2 alone
out-of-sample.** The right portfolio is S2-core with S1 as a smaller trend-regime
satellite — a risk-weighted, not equal-weighted, book. That weighting is the natural
subject of the forward paper test (`PAPER-TEST-PROTOCOL.md`): run S2 and S1 as separate
sleeves, log by regime, and let forward data — not a backtest fit — set the ratio.

### Declared limitations
- Equal risk per trade; **capital and concurrency limits not modelled** (both sleeves can
  be open at once on the same symbol).
- **Cross-sleeve return correlation not yet computed** (the diversification claim rests on
  regime-distribution disjointness and window-positivity, not a measured correlation).
- Trend regime is a fixed 50/200 stack; a different lookback would re-bucket the CHOP
  trades. The buckets are a lens, not ground truth — read them as hypotheses.
