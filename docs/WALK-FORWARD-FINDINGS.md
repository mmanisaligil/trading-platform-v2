# Walk-Forward / Out-of-Sample — findings

**Date:** 2026-09-03
S9's carry result forced the question onto everything: an in-sample edge (+11%/yr)
collapsed out-of-sample (+0.75%). `tools/walk-forward.js` asks it of every scenario —
it partitions a scenario's **existing** trade population by time (no re-fit): train
(< 2024) vs test (≥ 2024), plus rolling windows. The verdict reorders the project.

---

## The three behaviours

Out-of-sample, the edges split into three kinds — and which scenario is in which is
**not** what the in-sample headlines implied.

| scenario | full | train (2021–23) | **test (2024–26)** | OOS verdict |
|---|--:|--:|--:|---|
| **S2** compression breakout | +0.23 [0.004, 0.47] | +0.074 (spans 0) | **+0.39 [0.07, 0.74]** | **SURVIVES — and strengthens** |
| **S1** trend continuation | +0.073 (spans 0) | +0.104 (spans 0) | +0.037 (spans 0) | **NOT confirmed** |
| **S9** funding carry | +8.1%/yr Sh 3.25 | (rich) | +0.75%/yr Sh 1.40 | **DECAYS** (still positive) |

*(S1/S2 in E[R]; S9 in annualized carry. S1/S2 from 2021-01 so the CIs differ from the
2020-inclusive headlines — which is itself the point below.)*

### S2 — the sturdiest edge, and it holds
S2's out-of-sample E[R] is **+0.39 [0.07, 0.74]**, a CI **excluding zero** — *stronger*
than its own train window (+0.074, which spans zero). The compression-breakout thesis
is not a 2021 artefact; it works on data it was never measured on. Of everything in
the project, **S2 is the one directional edge that passes a clean train/test split.**
Caveat: 4h keeps n small (test n=162) and the rolling windows are noisy (+0.02 → +0.16
→ +0.62 → +0.12) — real, but bumpy.

### S1 — the headline was a 2020 story
S1's famous +0.232 [0.060, 0.438] came from a **2020-start** sample. Re-run from 2021
it is **+0.073, CI spanning zero**, and the test window (+0.037) is weaker than train
(+0.104). S1's edge was concentrated in the 2020–21 strong-trend regime (COVID crash
and recovery — ideal for trend continuation) and is **marginal in the choppier years
since.** This does not make S1 worthless — it makes it **regime-dependent**, not a
standalone always-on edge. Its "tradeable" status should be read as "tradeable *when
trends are strong*," and it should not be sized as a constant.

### S9 — real but fading
Covered in `docs/S9-FINDINGS.md`: the carry was rich in the 2021–23 leverage era and
has largely arbitraged away (+0.75%/yr out-of-sample). Still positive OOS — the only
*structural* edge — but compressing.

---

## What the harness changes about the conclusions

1. **Out-of-sample is not optional — it flips verdicts.** In-sample, S1 looked like
   the anchor and S2 the smaller sibling. Out-of-sample it is the reverse: **S2 is the
   robust directional edge; S1 is a regime bet.** No amount of in-sample CI would have
   shown this — only held-out data did.
2. **The tradeable set, re-stated honestly:**
   - **S2 (compression breakout)** — confirmed out-of-sample. The core directional edge.
   - **S9 (funding carry)** — confirmed positive out-of-sample but compressing; size to
     the *current* (+0.75%/Sh 1.4) regime, not the 2021–23 headline.
   - **S1 (trend continuation)** — regime-dependent; a trend-overlay, not a constant.
   - Everything else stays parked/retired.
3. **This is the discipline going forward.** No scenario is "tradeable" on an in-sample
   number again; the train/test split (and ideally a rolling walk-forward) is the gate.

---

## Method notes & what's next

- `tools/walk-forward.js <results.json> [--split DATE] [--windows N] [--dir]` — reads
  any veto-scenario results file (trades now carry `openTime`) and reports train/test
  + rolling windows using the same `summarize`/`bootstrapCI` as the runs.
- **Not yet done:** a true *rolling* walk-forward (re-fit-free here, but the windows
  are fixed slices); and S9's carry deserves the same rolling view on its per-period
  series (its runner already does a --from split). Both are small extensions.
- **The honest money caveat still stands** for all three: costs are modelled but
  funding-holding costs (directional 4h trades cross funding windows) and S9's hedge
  slippage/basis/tail are not. The out-of-sample survival of S2 is the strongest
  positive result in the project; it is a green light to *forward-test on paper*, not
  a claim of live profitability.
