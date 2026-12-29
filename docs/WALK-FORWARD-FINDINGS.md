# Walk-Forward / Out-of-Sample — findings

> **Correction 2026-12-29.** Two inputs were too high. S9 is +4.52% a year instead of +8.1% (−1.25% since June 2024).
> S1 averages +0.041R or +0.033R a trade instead of +0.073R, because an unfilled order must hold its slot. See the
> [master report](research/2026-12-29/MASTER-REPORT.md).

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

---

## Update — true ROLLING calendar walk-forward (2026-09-03)

The train/test split above uses one cut point; the "rolling windows" it printed were
*equal trade-count* slices, which compress quiet years and stretch busy ones. The
honest rolling view walks the **calendar**: a fixed 365-day window stepped 90 days,
overlapping, so each edge is re-measured year-by-year on the same time axis as the
market. `tools/walk-forward.js --rolling` (directional) and `tools/rolling-carry.js`
(S9). It **refines all three verdicts — and one of them flips.**

| scenario | rolling calendar picture (20 windows, 1y/90d) | refined verdict |
|---|---|---|
| **S2** | 18/20 windows E[R]>0, but only **2 clear zero**; a hump — peak +0.62 in the 2023→24 windows, fading to **+0.05** on the trailing year | real but **INTERMITTENT**; needs the multi-year pool to show, and is soft right now |
| **S1** LONG | sign **flips 10↑/10↓**; −0.23/−0.28 through the 2022–23 bear, **+0.40 (CI-clear)** on 2025-06→2026-06 | textbook **REGIME BET** — and currently in a *hot* regime |
| **S9** carry | peak **+34%/yr** (2021) decaying monotonically; the **four most recent windows are NEGATIVE** (−0.98/−0.77/−0.56/−0.57%, Sharpe < 0) | **DECAYED THROUGH ZERO** — a net loser after cost on fresh data |

### The flip: S9 is no longer positive out-of-sample
The 2024 train/test split reported S9 at **+0.75%/yr** — but that averaged a still-alive
early-2024 tail with a dead 2025–26. The calendar view separates them: the carry
crossed zero in late 2024 and the trailing four rolling years all lose money after the
0.25% round-trip cost. Funding now sits near baseline; the strategy barely trades, and
when it does the cost exceeds the funding collected. **The only *structural* edge in
the project has arbitraged away on current data.** It was real (Sharpe ~20 in 2021),
and it is gone.

### What the calendar view adds over one split point
- **S2's "+0.39 test" was itself carried by 2023–24.** The split hid that the edge is
  a hump, not a level — strong mid-sample, soft on the trailing year. S2 stays the
  most robust *directional* edge (rarely negative, 18/20 positive point estimate) but
  it is **not strong enough to distinguish from zero in any single recent year** — it
  is a small edge that needs pooling and patience, not a live-hot signal today.
- **S1's regime-dependence is now explicit and *timed*.** The sign flips with the
  market; right now (2025–26) it is in a positive regime. This is an argument for
  *conditioning* S1 on a trend-strength gate, not sizing it flat — precisely what the
  train/test read implied but could not show window-by-window.
- **Right-now ranking is almost the reverse of the pooled ranking.** On the freshest
  windows S1 is hot (+0.40), S2 is soft (+0.05), S9 is dead (−0.57%). The multi-year
  pool says the opposite. That gap *is* the case for regime-aware allocation over a
  static book — and the warning against trusting any single in-sample or even
  single-split number.

## Method notes & what's next

- `tools/walk-forward.js <results.json> [--split DATE] [--windows N] [--dir] [--rolling
  --win 365 --step 90 --minslice 12]` — reads any veto-scenario results file (trades
  carry `openTime`); `--rolling` adds the overlapping-calendar view. Reuses the same
  `summarize`/`bootstrapCI` as the runs.
- `tools/rolling-carry.js --symbols … --from … [--win 365 --step 90]` — the S9 analogue:
  equal-weight portfolio carry series, annualized + Sharpe'd in each calendar window,
  with a decay verdict (first-year vs last-year annualized).
- **Now done:** the rolling calendar walk-forward and its S9 carry counterpart. The
  remaining honest-money gap is **costs**: directional 4h trades cross funding windows
  (a holding cost not yet charged), and S9's delta-neutral Sharpe still ignores hedge
  slippage/basis/tail. That is the next block of work — it is what separates "survives
  a split" from "profitable live," and the S9 decay above shows how much a cost the
  model omits can matter.
- **Bottom line after rolling:** the only edge currently CI-positive on the freshest
  calendar year is **S1 in its present trend regime**; S2 is a genuine-but-small pooled
  edge that is quiet now; S9 has decayed to a net loss. Forward paper-testing S2 is
  still warranted (its multi-year robustness is real), but with eyes open that the
  trailing year is soft, and S1 should be forward-tested *as a regime-gated overlay*.
