# Risk-weighted allocator — findings

**Date:** 2026-09-03 · direct follow-up to `PORTFOLIO-FINDINGS.md`
Equal-risk combination diluted the strong sleeve. The fix is to weight by RISK, not
equally. `tools/risk-allocator.js` treats each scenario as a monthly return stream and
builds a fund-of-strategies: **inverse-vol / risk parity** (weights ∝ 1/σ, using
dispersion only — never the mean), a **fixed ratio**, or equal. Weights are fit on the
**train months only** and applied to test, so the OOS book never sees test-period vol.

> Read alongside `STAT-HARDENING-FINDINGS.md`: the underlying directional edges do **not**
> survive multiple-testing. This is the correct construction *method* and a forward-test
> vehicle — not evidence the book is profitable.

---

## Result (monthly streams, annualized; split 2024-01-01)

| book | full Sharpe | **test (≥2024) Sharpe** |
|---|--:|--:|
| S2 alone | 0.85 | **1.33** |
| S1 alone | 0.32 | 0.18 |
| equal-weight (50/50) | 0.61 | 0.71 |
| **ratio S2:2 / S1:1** | 0.78 | 1.02 |
| **inverse-vol (S2 77% / S1 23%)** | **0.87** | **1.19** |

Two clean conclusions, one caveat that dominates:

1. **Risk-weighting beats equal-weight out-of-sample** (inverse-vol 1.19 vs equal 0.71).
   This confirms the `PORTFOLIO-FINDINGS` diagnosis: equal risk was the wrong frame.
   Inverse-vol, using only the train-period volatility of each stream, independently puts
   **77% of the risk on S2** — it arrives at an S2-dominant book without ever looking at
   returns. Risk parity "discovers" that S1 should be a minority sleeve.
2. **But no weighting beats S2 alone** (best test Sharpe is S2 by itself, 1.33). S1 does
   not earn its risk: at every weight, adding S1 lowers the book's risk-adjusted return
   versus just holding S2. The "S2-core + S1-satellite" thesis is only half-right — the
   correct satellite weight for S1, on this data, is approximately **zero**.
3. **Caveat that swamps the rest:** the test window is **32 monthly observations**. The
   CIs are enormous (inverse-vol test annualized CI ≈ [+0.6%, +40.7%]). A Sharpe of 1.19
   vs 1.33 is deep inside the noise; none of these books is *distinguishable* from another,
   or from zero, on 32 months. Combined with the stat-hardening verdict (S2's own edge is
   not significant after correcting for the search), the honest read is that **the ranking
   here is suggestive, not decisive.**

---

## What to actually do with this

- **Method, keep:** inverse-vol / risk parity is the right construction rule and belongs
  in any multi-sleeve book — it self-corrects the equal-weight dilution and needs no
  return forecast to do it.
- **Allocation, honest:** on current evidence the book is *S2-dominant*, and S1 adds
  little. Do not size S1 as an equal partner. Its value, if any, is as a **regime overlay**
  (activated only when its trend regime is hot — recall the paper-monitor showed S1 = GO /
  S2 = KILL on the trailing 6 months), not as a constant sleeve in a risk-parity book.
- **Conviction, low:** S2 itself is an unconfirmed hypothesis (`STAT-HARDENING-FINDINGS`).
  So the deliverable is a **forward-test book**: run S2 as the primary at small size,
  inverse-vol any second sleeve that later clears the hardening bar, and let forward months
  — not this 32-point split — set the weights. The tool is ready to re-fit on live data.

### Limits
- Monthly summed-R streams treat "number of signals" and "risk per signal" as one; a
  per-signal risk model would refine the vol estimate. 32 test months is small-n.
- Weights fit on train (36 months) are themselves noisy; inverse-vol is stable to that
  (it only uses dispersion), a return-chasing weighting would not be — which is exactly
  why inverse-vol is the a-priori choice and performance-weighting was avoided.
