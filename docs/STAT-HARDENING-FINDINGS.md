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


---

## Follow-up, 2026-12-28: the three stricter tests

`npm run stat:strict -- <files>` (`tools/stat-strict.js`), on the same eight result files. The settings were written
into the tool before its first run. **The verdict stands: S2 is an unconfirmed hypothesis.**

**1 · Block bootstrap.** Whole calendar blocks are resampled, not single trades, because longs in several coins on the
same day are not separate evidence. One-sided p for mean R above zero:

| | mean R | single trades (above) | 1 week | 4 weeks | 13 weeks |
|---|--:|--:|--:|--:|--:|
| **S2** | +0.230 | 0.025 | 0.027 | 0.028 | 0.013 |
| S6 | +0.074 | 0.027 | 0.087 | 0.100 | 0.060 |
| S1 | +0.073 | 0.136 | 0.187 | 0.203 | 0.203 |
| S10 | +0.055 | 0.163 | 0.252 | 0.265 | 0.188 |

- **S6 is no longer level with S2.** Its 0.027 came from counting trades that move together as separate.
- **S2 hardly changes.** Its best value, 0.013 times 8 scenarios, is 0.10: still not significant after paying for the
  search. With 13-week blocks there are only about 23 blocks, so that column is the least reliable.

**2 · Equity-curve deflated Sharpe.** Weekly R, empty weeks counted as zero. S2's weekly Sharpe is 0.107 (0.78 a year).
Deflated by the spread of the family it scores 0.003 at 8 trials, against a pass mark of 0.95. That spread (0.177) is
wide mostly because S4 is so bad, which makes this version harsh. *Worked out by hand afterwards, so not a registered
test:* with only the spread pure chance gives (1/√295 = 0.058), the 8-trial score is about 0.65. It fails either way.

**3 · Purged cross-validation of the choice.** The time from 2021 to 2026 was cut into ten equal parts. In each of 252
half-and-half splits, the best scenario on one half was scored on the other.

- S2 was picked in 226 of 252. The pick made money on the other half in 93%, on average +0.25R.
- **What this supports:** choosing S2 over the other seven was not a fluke of one period.
- **What it can't show:** that S2 has an edge. All ten parts were known when S2 was designed, and the roughly 40
  configurations tried on the way aren't in the family.
- S2's gains sit in the later half: three of the first five parts are negative, and the last five are all between +0.30R
  and +0.78R. The forward book so far has 8 closed S2 trades, all losses.

Results are after fees and slippage and before funding.
