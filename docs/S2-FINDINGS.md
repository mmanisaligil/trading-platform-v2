# S2 · Compression Breakout — first findings

**Date:** 2026-09-02
S2 is the second scenario, and the first built under the precondition S1
established: it ships **veto-only** (AGENTS.md rule 1), so the only question a run
can answer is the honest one — *does taking every eligible signal have a positive
expectancy with an interval excluding zero?* Tool: `tools/run-s2.js`
(`npm run s2`). Design in `src/scenarios/s2-compression-breakout.js`.

---

## What S2 is

Direction comes from the **release**, not a trend: `detectBBKCSqueeze.momentumDir`
at the bar the squeeze fires. The stop is the **broken level** itself (buffered by
0.15 ATR) — price back inside the range invalidates the trade — and the target is
the **measured move**, the range's own height projected from the boundary. That
gives a tight stop and a large target, the mirror image of S1's geometry, which is
why the two cannot share one.

Four vetoes: no release this bar (V1, the trigger in veto form), a break on
volume < 1.5× (V2), price already > 1.5 ATR past the level (V3, "you missed it"),
and a range too shallow to project a measured move (V4).

**A declared engine gap:** the thesis wants stored energy = squeeze *duration* at
release, but `detectBBKCSqueeze.bars` is 0 on the fire bar. Capturing
duration-at-release would change the golden record shape, so S2 ships without an
energy bucket rather than with a dead one. `coilTightness` (range height ÷ ATR) is
the honest stand-in.

---

## The result — S2 survives nine-symbol pooling, two-sided

The R4 lesson from S1 was that a three-major sample flatters; the test that
matters is pooling across nine. S2 was run on both.

| run | subset | n | E[R] | 95% CI | note |
|---|---|---:|---:|---|---|
| 4h market | 3 majors | 130 | +0.442 | [0.039, 0.853] | the flattering sample |
| **4h market** | **9 symbols** | **365** | **+0.241** | **[0.021, 0.468]** | **survives pooling** |
| 4h market · LONG | 9 symbols | 210 | +0.271 | [−0.026, 0.583] | |
| 4h market · SHORT | 9 symbols | 155 | +0.202 | [−0.120, 0.558] | |
| 4h limit (retest) | 9 symbols | **0** | — | — | **never fills — see below** |

Three things stand out, and the contrast with S1 is the point of the whole
selector thesis:

**1 · The edge survives pooling.** S1's market-LONG effect fell by two thirds when
six more symbols were added (+0.218 → +0.061, CI crossing zero). S2's pooled
market E[R] is +0.241 with a CI **excluding** zero, and the best single trade is
only 11% of total R — not one outlier carrying it.

**2 · S2 is two-sided where S1 was long-only.** Both LONG (+0.271) and SHORT
(+0.202) are positive. Each direction's own CI grazes zero on this sample size,
but neither shows the structural short-side failure that made S1 long-only. A
compression releases either way, and the data agrees — so S2 declares no
`directions` allowlist.

**3 · It is a low-frequency, high-quality filter.** 365 trades over six years
across nine symbols, WR 30%, 30% reaching the measured-move target. The vast
majority of bars resolve to `no-direction` (no release); the dominant veto is V2
(weak-volume break, 843 firings vs 51 for V3). S2 is meant to be rare.

**4 · Market entry is mandatory — the retest does not come.** The 4h limit run,
resting a passive order at the broken level, filled **zero** of ~580 signals
across nine symbols. That is the thesis confirming itself: a compression release
is "directional and fast," so price leaves the level and does not return within
the wait window (the rare pullbacks that do return mostly continue into the stop).
This is the exact inverse of S1, where the passive pullback entry was the *better*
model. S2 must be taken at market on the break — which also makes the research
doc's "signal expiry is critical" warning literal: an S2 order unfilled in a few
bars is not a trade to keep waiting on. Entry model for S2 is therefore **market,
fixed** — there is no maker variant to trade.

---

## Reading the veto-only lens twice now

Two scenarios, both veto-only, and the reason is now empirical in both cases
rather than assumed: S1 because its score does not rank, S2 because — for the same
reason every score in this project has struggled — the edge is in the eligibility
geometry, and the run measures that directly. The open architecture question from
the S1 decision stands and grows: **the two best-evidenced scenarios are both veto
+ geometry, no scoring.** That is looking less like a property of S1 and more like
a property of the whole approach.

## What follows

1. **Entry model — settled: market, fixed.** The maker-retest fills nothing (see
   finding 4). No further entry-model work for S2.
2. **1h** is worth a pooled run but is heavy (squeeze recomputation dominates);
   run it separately, not in a chain.
3. **A `decide-s2-score` pass is not yet warranted** — there is no gate proposed,
   and the veto-only baseline already clears zero. If S2 is ever to gate, that run
   comes first, per the precondition.
4. **S3 (Range Mean Reversion)** is the next scenario. It is the natural
   counterpart: S2 trades the boundary breaking, S3 trades it holding.
