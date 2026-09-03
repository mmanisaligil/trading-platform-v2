# Statistical hardening — findings

**Date:** 2026-09-03 · Tier-A item 3
We built ~8 directional scenarios × several configs each and crowned S2 "the confirmed
out-of-sample edge." Selection is the trap: the best of many trials has an inflated
Sharpe under the null even with zero skill. This pass pays for the search — Deflated
Sharpe (trial count + non-normal returns) and Bonferroni/BH-FDR on bootstrap p-values.
**The verdict is sobering: S2 does not survive the correction.** `tools/stat-harden.js`.

---

## The family (per-trade Sharpe, one-sided bootstrap p = P(mean R ≤ 0))

| code | n | mean R | Sharpe | skew | p(raw) |
|---|--:|--:|--:|--:|--:|
| **S2** | 328 | 0.230 | **0.107** | 1.45 | **0.0246** |
| S6 | 4214 | 0.074 | 0.029 | 2.78 | 0.0274 |
| S1 | 1034 | 0.073 | 0.034 | 2.37 | 0.1362 |
| S10 | 2555 | 0.055 | 0.019 | 3.03 | 0.1626 |
| S5 | 345 | −0.078 | −0.037 | — | 0.7544 |
| S3 | 782 | −0.126 | −0.082 | — | 0.9880 |
| S7 | 456 | −0.256 | −0.127 | — | 0.9946 |
| S4 | 5656 | −0.213 | −0.135 | — | 1.0000 |

**Sanity check passes:** the known RETIRED anti-edges (S3, S7, S4) sit at p ≈ 0.99–1.0 —
the tool correctly identifies them as significantly negative. And **S6 (parked) is tied
with S2** at p ≈ 0.027 — two marginal survivors at the same bar, which is itself a clue.

---

## 1 · Deflated Sharpe — S2's Sharpe is below the null-max

S2's observed per-trade Sharpe is **0.107**. The dispersion of the 8 trial Sharpes is
sd(SR) = 0.080. The expected maximum Sharpe under the null (SR0) and the resulting DSR:

| N trials | SR0 (null max) | DSR = P(SR>0) | verdict |
|--:|--:|--:|---|
| 8 | 0.117 | **0.421** | ✗ not significant |
| 20 | 0.153 | 0.186 | ✗ |
| 40 | 0.176 | 0.089 | ✗ |
| 100 | 0.203 | 0.030 | ✗ |

**Even at N=8 — one trial per scenario, the most generous possible count — the expected
best-of-null Sharpe (0.117) already exceeds S2's observed 0.107.** At the honest config
count (~30–40 trials actually run) DSR falls below 0.09. S2's Sharpe does not beat what
selection alone would manufacture. The result is not sensitive to N: S2's per-trade
Sharpe is simply too low (~0.1) to clear the selection hurdle.

## 2 · Multiple-testing — S2's nominal significance evaporates

S2's raw one-sided p is 0.0246 — nominally significant at 5%. Corrected across the family:
- **Bonferroni (FWER):** 0.0246 × 8 = **0.197** — not significant.
- **Benjamini-Hochberg (FDR):** the rank-1 threshold is (1/8)·0.05 = 0.00625; S2's 0.0246
  exceeds it — **not FDR-significant.** No scenario in the family is.

---

## What this means (honestly, with the nuance)

**"S2 is the confirmed edge" was overstated.** After paying for the search, S2 is the
*least-bad* of a family of marginal, correlated directional bets — statistically
indistinguishable from the best of ~8–40 coin-flips. It is plausibly a lucky survivor.

The one piece of **countervailing** evidence is the train/test split (S2 test ≥2024 CI
[0.08, 0.74] excluded zero on data not used to fit it). That is real and matters — but:
- the **selection** of S2 over S1 was made *after* seeing that OOS result, so it is not a
  clean hold-out;
- the **rolling** view already showed the OOS strength was a 2023–24 hump (only 2/20
  calendar windows CI-clear, trailing 6mo a KILL).

So the two lenses disagree, and the honest synthesis is the weaker of the two readings:
**S2 is an unconfirmed hypothesis, not a proven edge.** The correct posture:
- **Do not deploy S2 as a confirmed edge or size it with confidence.**
- **Forward-test it as a hypothesis** (the paper protocol) — forward data is the only
  clean hold-out left, precisely because it was not part of the search.
- Size **small**, treat any live edge as unproven until forward evidence accumulates.

This does not invalidate the project — it is the capstone of its central finding.
Directional kline signals on liquid majors are efficient-market-thin; when you test many
and correct honestly, *none* clears the bar, and the "winner" is what selection produces
from noise. The harness refusing to certify its own favourite is the system working.

## Method notes & limits
- **Per-trade Sharpe**, not a calendar-annualized equity-curve Sharpe (which needs a
  simulated book per scenario). Internally consistent (SR0 uses the same metric);
  annualizing lifts SR0 too, so it would not rescue S2. An equity-curve DSR is the
  stricter follow-up.
- **Trades treated iid** (non-overlapping per symbol, so serial dependence is modest). A
  stationary/block bootstrap is the stricter follow-up and would only widen intervals.
- **N is a judgement.** The report spans N = 8 (one per scenario) to 100; S2 fails across
  the whole range, so the ambiguity in N does not change the verdict.
- The **negative** scenarios are robustly negative — the correction is not simply
  destroying all signal; it is separating strong anti-edges (clear) from a marginal
  positive (S2/S6) that cannot be distinguished from selection noise.
