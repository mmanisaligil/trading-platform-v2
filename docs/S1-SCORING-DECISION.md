# S1 · the scoring decision — veto-only, LONG-only

**Date:** 2026-09-02
Resolves items 2, 3 and 4 of [S1-VALIDATION.md](./S1-VALIDATION.md) §"What
follows". Tool: `tools/decide-s1-score.js`, run offline on the R4 results so
every alternative scoring is tested on the **same** trade population — only the
ordering, and where a gate would cut it, changes.

---

## The experiment (item 2)

S1-VALIDATION posed it as a designed experiment, not a tuning pass:

- **(a)** a three-bucket score `cvdAlign + wyckoffPhase + macdResumption`, the
  subset that held ρ ≈ 0.09 out of sample; or `t3Norm`, the reward tier that
  actually ranks; against
- **(b)** no score at all — S1 as a pure veto filter, taking every eligible
  signal. This is what the R4 verdict's +0.232R already measures.

**(b) is the honest baseline. (a) only earns its place if gating on it beats
taking everything — by more than the sample's own noise.** The test is not "does
the score rank?" (a weak yes, ρ ≈ 0.1). It is "does the best percentile gate lift
expectancy with a paired-bootstrap CI on the *difference* that excludes zero?"
The pairing matters: the kept set is a subset of the full population, so an
unpaired two-sample test would overstate the evidence. We resample the full
population, re-cut the gate inside each draw, and record kept-mean − all-mean.

### 4h · LONG · limit — the only population S1 has an edge to gate

Veto-only baseline: **E[R] +0.232** [0.060, 0.438], n=1192.

| scoring | ρ vs R | best gate | E[R] there | lift | CI(lift) |
|---|---:|---|---:|---:|---|
| three-bucket | +0.058 | keep 25% | +0.199 | −0.033 | [−0.369, 0.157] |
| composite (incumbent) | +0.112 | keep 90% | +0.248 | +0.016 | [−0.076, 0.065] |
| t3Norm (reward tier) | +0.104 | keep 33% | +0.371 | +0.139 | **[−0.138, 0.364]** |

**Not one gate, on any of the three scorings, produces a lift whose interval
excludes zero.** The most tempting cell — t3Norm, keep top third, E[R] +0.371 —
looks like a real improvement and is not: its difference CI runs from −0.14 to
+0.36. Every gate that trims the sample widens the interval faster than it moves
the mean, which is exactly what a ρ ≈ 0.1 ordering does on ~1,200 fat-tailed
observations.

One detail sharpens the point: on the LONG-only population the three-bucket
score's ρ falls to **+0.058**. The ρ ≈ 0.09 that motivated candidate (a) was
pooled across both directions; the moment we condition on the side that actually
trades, most of it is gone.

### Verdict on item 2

> **S1 is a pure veto filter.** Its edge lives entirely in eligibility. No score
> gates it and none is committed. `S1.gates` stays `null`, now by evidence rather
> than by default.

The score is still *computed* — as telemetry, so a future scenario or a later
re-examination can read the buckets — but it does not gate. The distinction is
made explicit in code by `signalModel: 'veto-only'` (see below).

---

## Item 3 — the T2 inversion

T2 — the tier the spec calls "the discriminating tier" — ranks **inversely**
(ρ ≈ −0.08), on every sample tested. This decision **supersedes** the item for
S1's live path: a veto-only scenario does not blend tiers into a gate, so an
inverted T2 can no longer harm a signal. It cannot be "fixed" inside the current
tier structure either — reweighting a backwards-ranking tier does not un-reverse
it.

It remains an **open architecture question**, not an S1 question: the v0.9 design
assumes score-then-gate for all seven scenarios, and the best-evidenced one just
demonstrated that its scoring half contributes nothing while its veto half does
the work. Any scenario that *does* intend to gate on a score must first show, with
this same tool, that the gate beats its own veto-only baseline. That is now a
gate-promotion precondition, recorded in `AGENTS.md`.

---

## Item 4 — SHORT

Same file, SHORT population, veto-only baseline: **E[R] −0.118** [−0.204, −0.028],
n=1484 — negative, interval excluding zero. A three-bucket ρ of +0.096 does not
rescue it: a positive ordering over a negative-mean population makes the top
slice *less* negative, never positive. Combined with S1-VALIDATION §4 (SHORT
failed even in 2022, the one clearly bearish year), the evidence is consistent
across every cut.

### Verdict on item 4

> **S1 is LONG-only.** This is a scenario-design decision, not a `shortDelta`.
> `resolveDirection` still reads the trend, but a SHORT resolution is ineligible
> via the scenario's declared `directions: ['LONG']`.

---

## What changed in code

- `contract.js` gains two first-class scenario capabilities the architecture
  needed anyway: `signalModel: 'veto-only' | 'score-gated'` (default
  `score-gated`) and a `directions` allowlist checked in `checkEligibility`.
- `s1-trend-continuation.js` declares `signalModel: 'veto-only'` and
  `directions: ['LONG']`. Buckets, tiers and vetoes are unchanged; the score is
  retained as telemetry.
- Engine core (`src/core/`) is untouched — `npm run golden:verify` still passes.
- New tests in `test/contract.test.js` cover both capabilities.

## What follows

S1 is **decided and calibrated** (calibration being: no gate, LONG-only, veto
filter). The next step is **S2**, and it inherits one hard-won precondition: a
scenario proposes a gate only after `decide-s1-score.js`-style evidence shows the
gate beats its veto-only baseline. Until then every scenario ships veto-only.
