# S3 · Scoring Decision — retired to telemetry

**Date:** 2026-09-03
**Verdict: S3 is not tradeable. Retired — veto-only, no gate, `tradeable: false`.**
Tool: `tools/decide-s3-score.js`. This closes S3, the third scenario, and is the
first *retirement* in the project.

---

## The question S3 forced

`decide-s1-score.js` asked one thing: does a gate beat the veto-only baseline? For
S1 that sufficed, because S1's baseline was already **positive** — any significant
lift meant "even better." S3's baseline is **negative in every cell**
(`docs/S3-FINDINGS.md`), so a gate has to clear **two** bars, not one:

1. **BEATS BASELINE** — the paired-bootstrap lift CI on (E[R|kept] − E[R|all])
   excludes zero. The score carries real ordering information.
2. **TRADEABLE** — the *gated* population's own level CI excludes zero on the
   **positive** side. A gate can lift −0.29 → −0.15 with an airtight lift CI and
   still lose money on every trade it keeps.

S3 is rescued only by clearing **both**. `decide-s3-score.js` reports each flag
separately.

---

## The result, across every real population

Run on all three non-mirage S3 populations (the 4h·limit +0.132 cell is excluded —
n=248, one trade = 30% of R, the S1-style mirage):

| population | n | baseline E[R] | best gated E[R] | beats baseline? | tradeable? |
|---|--:|--:|--:|:--:|:--:|
| illiquid · 1h | 2589 | −0.116 | −0.011 [−0.141, 0.129] | no (lift CI touches 0) | **no** |
| majors · 4h (pooled-9) | 782 | −0.126 | negative | no | **no** |
| illiquid · 15m | 10086 | −0.290 | −0.151 [−0.259, −0.034] | **yes** | **no** |

The 15m row is the honest, decisive one. With n=10,086 the `reversalCandle`-based
score **genuinely ranks** — Spearman ρ ≈ +0.09, and several gates' lift CIs exclude
zero (e.g. keep-10% lifts +0.139 [0.026, 0.238]). This is *not* the S1 situation
where the score carried no ordering at all. **But the best a gate achieves is
E[R] −0.151, with a level CI that still excludes zero on the negative side.** The
score is real; the fade is simply too deep in the hole for ranking to lift it
across zero.

On the least-negative population (illiquid·1h), the best gate reaches only
break-even (−0.011) and cannot clear zero with confidence. Nowhere does a gate
produce a positive, tradeable population.

---

## Decision

- **S3 ships `tradeable: false`** (new contract flag, this session). Its eligibility
  and geometry still compute — so it stays fully **measurable** in a backtest and
  can be re-tested if the engine or data changes — but `scoreScenario` reports
  **`RETIRED`**, never `TRIGGERED`. A proven negative edge can never emit a live
  signal. This is the same discipline as `gates: null`: make the wrong thing
  impossible in code, not just documented.
- `gates` stays `null`; no `directions` allowlist (both sides fail symmetrically —
  there is no good side to keep).
- **Nothing was written as a gate.** The candidate scores were measured and rejected
  (the no-gate-promotion rule).

---

## What it means for the architecture

This is the sharpest evidence yet on the open question — *is score-then-gate ever
justified, or is the whole selector veto + geometry?*

- **S1:** score does not rank (ρ ≈ 0). Veto-only.
- **S2:** built veto-only; positive geometry edge, score is telemetry.
- **S3:** score **does** rank (ρ ≈ +0.09, lift CIs exclude zero) — and it *still*
  doesn't matter, because the underlying veto + geometry has no edge for the score
  to gate toward profit.

So across three scenarios the pattern holds without exception: **the tradeable edge
lives in the vetoes and the geometry, never in the score.** S3 adds the strongest
form of the claim — a scenario where the score is *demonstrably* informative and
*still* cannot make an edgeless fade tradeable. Scoring has yet to earn its place as
a gate anywhere. The architecture should keep watching S4–S7, but the working
conclusion is hardening: the scoring layer is telemetry, not a signal gate.

---

## What follows

S3 is closed. Next scenario: **S4 · Liquidity Sweep Reversal** (research doc §S4) —
the one that finally puts `absorption` to work, same veto-only precondition. See
`AGENT-HANDOFF.md`.
