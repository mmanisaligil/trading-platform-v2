# S3 · Range Mean Reversion — first findings

**Date:** 2026-09-03
S3 is the third scenario and the third built veto-only under the precondition
S1 established (AGENTS.md rule 1). It is the counterpart to S2: **S2 trades the
boundary breaking, S3 trades it holding.** The research doc graded S3 the
highest-win-rate / smallest-R scenario in the set (predicted WR 60–70%, avg R
0.5–1.0), with the most dangerous failure mode — *a high hit-rate on a small move
is destroyed by one un-stopped range break.* Tool: `tools/run-s3.js`
(`npm run s3`). Design in `src/scenarios/s3-range-mean-reversion.js`.

---

## What S3 is

Direction comes from **which boundary price is pressing**, via `bollingerPctB`:
bottom of the envelope (≤ 0.05) → fade **up** (LONG), top (≥ 0.95) → fade **down**
(SHORT), mid-range → no direction. The stop is placed **just beyond the boundary**
(0.25 ATR past the tested extreme) — price through the range edge is the fade being
wrong — and the target is **value**: the volume POC, falling back to the BB mid.
One target, no partial: a reversion is binary on the boundary holding.

Five vetoes: trending market (V1, `adx > 25`), a fresh squeeze release (V2 — that
is S2's breakout, the opposite thesis), structure broken against the fade (V3),
a volatile regime (V4, ELEVATED/CHAOS), and a range too shallow to revert across
(V5).

**Two declared gaps** (not faked — the S2 discipline):
1. The doc's "BoS within N bars" veto needs a bar index `detectBoS` does not carry
   (P7). V3 uses the **current-bar directional BoS** against the fade instead — a
   documented narrowing.
2. The evidence-backed **top-decile-quoteVolume** veto (fade illiquid alts, never
   liquid majors — *liquid majors show intraday momentum*) is cross-sectional and
   cannot run in single-symbol replay. The run's **per-symbol split** is the honest
   stand-in.

---

## The result — S3 fails its veto-only baseline

The test that decides a veto-only scenario is the only one there is: does taking
every eligible signal have a positive expectancy with an interval excluding zero?
For S3 the answer is **no — and worse than no** under the natural (market) entry.

| run | entry | subset | n | E[R] | 95% CI | verdict |
|---|---|---|--:|--:|---|---|
| 4h | market | 9 symbols | 782 | **−0.126** | **[−0.229, −0.02]** | **significant anti-edge** |
| 1h | market | 3 majors | 982 | **−0.295** | **[−0.386, −0.203]** | stronger anti-edge |
| 4h | limit (retest) | 9 symbols | 248 | +0.132 | [−0.13, 0.42] | not significant; fragile |

Three things, and the contrast with S2 is again the point of the selector thesis:

**1 · The win rate is ~29%, not the thesis's 60–70%.** Exits run 69–71% stop-outs
against 27–30% target hits, at both 1h and 4h. On the crypto-perp majors the fade
is **run over** far more often than it holds. This is the single largest miss
between a research-doc prediction and the data in the project so far — and it is
the doc *predicting its own failure mode*: "fading BTC intraday is fighting the
documented pattern." It is.

**2 · Market entry is a significant anti-edge; the interval excludes zero on the
negative side.** 4h pooled-9 lands −0.126 [−0.229, −0.02]; 1h majors −0.295
[−0.386, −0.203]. This is not "no edge found yet" (S2's early state) — it is a
demonstrated *negative* edge. Every one of the three majors is individually
negative at 1h. (Fixing the runner's two-way CI message to report this negative
exclusion was part of this session — see the commit.)

**3 · The one non-negative variant is a mirage.** The 4h limit-retest entry prints
+0.132, but its CI includes zero, n collapses to 248 (the retest only fills a
subset), and **the single best trade is 30% of total R** — the exact
one-outlier-carries-it pattern S1's R4 taught us to distrust. It is not evidence
of an edge; it is evidence of a small, lucky sample.

---

## Why this is a result, not a dead end

The veto-only baseline is negative, which is precisely the condition that makes a
`decide-s3-score` experiment *worth running* — and S3 the first scenario where it
matters. The bucket telemetry discriminates in a consistent direction:

| bucket | 4h market ΔE[R] | 4h limit ΔE[R] | reading |
|---|--:|--:|---|
| `reversalCandle` | **+0.489** | +0.254 | a pin/engulf confirming the boundary held |
| `vwapStretch` | +0.092 | +0.354 | over-extension beyond the σ-bands |
| `rsiExtreme` | +0.244 | −0.064 | mixed |

A fade taken **only** when a reversal candle prints at the boundary did markedly
better than one taken on the boundary touch alone. That is a real, mechanically
sensible signal (the doc's "`pat` at the level" load-bearing input), and it is the
natural hypothesis for a gate. **But it is not built or committed here.** Per the
no-gate-promotion rule and rule 3 (diagnose, don't fit), the finding stops at:
*the veto-only baseline fails, and here is the telemetry a future gate would have
to beat it with.*

---

## What follows

1. **S3 does not ship as a tradable veto-only signal.** On current evidence it is
   an anti-edge under market entry and unproven under the retest. `signalModel`
   stays `veto-only`, `gates` stays `null`, and it earns no `directions` change
   (both sides fail symmetrically).
2. **`decide-s3-score` is now warranted** — the first scenario to reach it with a
   *negative* baseline. The hypothesis to test: does a gate on `reversalCandle`
   (± `vwapStretch`) clear a paired-bootstrap lift over the veto-only baseline with
   a CI excluding zero? If it cannot, S3 is retired to telemetry.
3. **The illiquid-alt precondition is untested.** The doc's core S3 claim — fade
   alts, not majors — needs a universe wide enough and a timeframe (5m/15m) that
   the current cache does not hold. A proper test needs `npm run fetch` for the
   intraday alt series. Until then, S3's verdict is "no edge on the *liquid* names
   at 1h/4h," which is consistent with — not a refutation of — the doc.

---

## Architecture note — the pattern turns

S1 and S2 were both veto-only with a *positive* geometry edge and a non-ranking
score. S3 is the first with **no geometry edge at all** as a pure filter. That
does two things to the open architecture question ("is score-then-gate ever
justified, or is the whole selector veto + geometry?"): it is the first evidence
that a scenario might *need* its score to be tradable — or might not be tradable at
all. `decide-s3-score` is where that fork gets resolved. See
[[veto-only-architecture-pattern]] in memory and `docs/S1-SCORING-DECISION.md`.
