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
3. **The illiquid-alt precondition — now tested (see the addendum below).** The
   doc's core S3 claim (fade alts, not majors) was tested by fetching a genuinely
   illiquid nine-symbol basket at 1h and 15m. The liquidity gradient is real and
   consistent (illiquid ~0.18R better at both TFs) but never clears zero, and the
   doc's "lower TF is better" claim is backwards (15m worse than 1h for both). The
   precondition is **refuted** as it bears on a tradeable S3.

---

## Architecture note — the pattern turns

S1 and S2 were both veto-only with a *positive* geometry edge and a non-ranking
score. S3 is the first with **no geometry edge at all** as a pure filter. That
does two things to the open architecture question ("is score-then-gate ever
justified, or is the whole selector veto + geometry?"): it is the first evidence
that a scenario might *need* its score to be tradable — or might not be tradable at
all. `decide-s3-score` is where that fork gets resolved. See
[[veto-only-architecture-pattern]] in memory and `docs/S1-SCORING-DECISION.md`.

---

# Addendum (2026-09-03) — the illiquid-alt precondition, tested

The first write-up left S3's central open question unanswered: its verdict was "no
edge on the **liquid** names," because the doc's evidence-backed claim — *fade
illiquid alts, not liquid majors; liquid majors show intraday momentum* — was
untestable with the cached data (majors only). This addendum tests it directly.

## How "illiquid" was made objective

Ranked all **526** USDT-M perpetuals by 24h `quoteVolume` — the exact metric the
doc's veto names ("your universe scanner already ranks every pair by
quoteVolume"). The 9 majors all sit in the **top 7.6%** (BTC/ETH/SOL in the top
0.4%). Selected a 9-symbol illiquid basket, all listed in 2020 (for full history),
each **~0.5–1.5M** quoteVolume against BTC's **11,438M** — roughly a
**10,000× liquidity gap**: RLC, ZRX, YFI, KNC, QTUM, KSM, BAND, BAT, XTZ. Fetched
15m/1h/4h perp klines for all nine (`npm run fetch`, 0 gaps).

## The 2×2 — veto-only baseline E[R], market entry, 95% CI

| | liquid majors | illiquid alts | illiquid − major |
|---|---|---|---|
| **1h** | −0.295 [−0.386, −0.203] | −0.116 [−0.182, −0.05] | **+0.179** |
| **15m** | −0.483 [−0.536, −0.427] | −0.290 [−0.324, −0.257] | **+0.193** |

*(illiquid: 1h n=2589, 15m n=10,086; majors 15m n≈14k. Every cell's CI excludes
zero on the negative side; the best single trade is ~0–1% of total R — no outlier
dependence anywhere.)*

## What it says — the doc got the cross-section right and the timeframe backwards

**1 · The liquidity gradient is real and CONSISTENT.** Fading illiquid alts costs
~0.18–0.19R *less* than fading majors — at **both** timeframes, not just one (the
last column). At 1h the illiquid **SHORT** side is even break-even (−0.002 [−0.112,
0.103]). That is exactly the mechanism the doc describes: majors carry intraday
momentum that punishes the fade; alts carry less of it. The doc's cross-sectional
claim is **directionally confirmed.**

**2 · But the doc's timeframe claim is refuted, and it dominates.** The thesis says
reversion is *strongest* at the lowest timeframes. The data says the opposite:
dropping 1h → 15m makes the fade **~0.18R worse** for *both* universes (majors
−0.295 → −0.483; illiquid −0.116 → −0.290). More granularity bought more whipsaw,
not more reversion — and that timeframe penalty is the same size as the liquidity
benefit, so it cancels it exactly: illiquid-at-15m (−0.290) lands right where
majors-at-1h (−0.295) already were.

**3 · So the precondition, as it bears on a *tradeable* S3, is refuted.** The two
real effects are a liquidity level-shift (~+0.18R, never reaching zero) and a
timeframe penalty (~−0.18R) that eat each other. **No cell is a positive edge**; the
best (illiquid·1h, −0.116) is still significantly negative. WR stays ~30% and
stop-outs ~70% everywhere — never the doc's predicted 60–70% WR.

## Verdict

**S3 has no tradeable veto-only home on crypto-perp** — not liquid or illiquid, not
1h or 15m. As a pure boundary fade it is dominated everywhere by the boundary
breaking. The doc's liquidity veto is a real effect (visible at 1h) but too small
and too timeframe-fragile to rescue the scenario.

The one thing still standing is `decide-s3-score`: across every cell, `reversalCandle`
is the most consistent *positive* discriminator (4h +0.489, 15m-illiquid +0.175) —
a fade taken only on a confirming reversal candle at the boundary does markedly
better than one taken on the touch. Whether that gate can clear a paired-bootstrap
lift over a baseline as negative as −0.29 is a very high bar, and the honest
expectation is that it retires S3. But it is the rigorous way to close it, and it is
the experiment the architecture question ("is score-then-gate ever justified?") most
needs — the first scenario where the score is the *only* remaining candidate for an
edge. (Entry-model note: this grid is market entry; the 15m illiquid limit-retest
was not separately run, but the market baseline's n=10k tightness makes a
sign-flip from a smaller retest subset implausible.)
