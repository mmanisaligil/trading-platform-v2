# S1 · the three validation items

> **Correction 2026-12-29.** S1's average was recorded as +0.073R a trade. An order that never fills must still hold its
> slot, because nobody knows that in advance. Corrected: **+0.041R** (1,002 trades, orders wait 5 bars) or **+0.033R**
> (987 trades, 6 bars). `node lab/proof.js` reproduces both.

> **Update 2026-09-02 — items 2, 3 and 4 of the closing list are now RESOLVED**
> in [S1-SCORING-DECISION.md](./S1-SCORING-DECISION.md): S1 is **veto-only**
> (no score gates it — the gate never beats taking every eligible signal) and
> **LONG-only** (SHORT is negative with an interval excluding zero). Item 3 (T2
> inverted) is superseded for S1's live path and kicked up to an architecture
> question. This document stands as the evidence that led there.

**Date:** 2026-08-31
Follows [S1-R1-FINDINGS.md](./S1-R1-FINDINGS.md), which ended with "no gate is
fittable yet" and three pieces of work to explain why. This is what they found.

---

## 1 · Maker entry — helps on 4h, does NOT help on 1h

The R1 findings predicted a maker fill was "the single change most likely to
flip 1h". **That prediction was wrong**, and the reason is instructive.

Model: rest a passive limit at the geometry's entry anchor for up to 5 bars,
pay the maker rate (0.02%) with no slippage, and count an unfilled order as no
trade. Exits are now costed per leg by order type — a stop is stop-market and
slips, a target is a resting limit that earns maker — because charging taker on
both overstates the cost of every winning trade.

| | n | WR | E[R] |
|---|---:|---:|---:|
| 1h BTC · market | 2317 | 33.9% | −0.193 |
| 1h BTC · limit | 1473 | 31.8% | **−0.205** |
| 4h pooled · market | 1483 | 38.6% | +0.055 |
| 4h pooled · limit | 909 | 35.6% | **+0.108** |

On 1h the fee saving is cancelled by **adverse selection**: a passive buy only
fills when the pullback deepens, and a pullback that deepens is exactly the one
that fails. Win rate drops 2.1 points and 36% of signals never fill at all.

On 4h the same mechanism costs less than the fee saving is worth, and the effect
concentrates almost entirely in LONG:

| 4h pooled | n | E[R] | ±SE |
|---|---:|---:|---:|
| LONG · market | 751 | +0.218 | 0.091 |
| LONG · limit | 447 | **+0.398** | 0.166 |
| SHORT · market | 732 | −0.117 | 0.063 |
| SHORT · limit | 462 | −0.173 | 0.082 |

**A risk floor came back with it.** The first limit run printed E = −2.35R, which
is impossible when a stop is −1R by construction. A fill at the anchor can rest
basis points from the pullback stop, at which point the round trip costs more
than the entire risk. v0.8's simulator carried a 0.30-ATR floor with a comment
explaining exactly this; the rewrite dropped it and rediscovered it within a
day. It is now in the geometry, where it belongs — an entry that close to its
own invalidation is not a tight stop, it is no room.

---

## 2 · The dead detectors — one defect, one design problem

### `fvg.priceInFVG` could never be true

Mitigation scanned `closes.slice(i+1)`, which **includes the current bar**, so a
gap price was sitting inside got marked mitigated by that very fact — and
`priceInFVG` only tests unmitigated gaps. *[measured]* 2,719 sampled bars across
1h, 4h and 1d: zero firings, on every timeframe, as the logic requires.

Fixed; details and blast radius in [ENGINE-FIXES-v09.md](./ENGINE-FIXES-v09.md).

**This was never only an S1 problem.** The golden diff shows the live v0.8 panel
had a `Price in bull FVG zone +10pts` score modifier and a pre-signal maturity
contributor that were dead for the same reason, and nothing ever reported it.

### `detectAbsorption` is a conjunction too tight for higher timeframes

Not a logic defect. It needs a volume spike ≥ 2.5× the 20-bar mean AND a body
< 0.35 ATR AND a prior 10-bar move > 0.5 ATR AND proximity to structure.

| TF | n | vol spike | small body | both | fires |
|---|---:|---:|---:|---:|---:|
| 1h | 1424 | 89 | 773 | 14 | 4 |
| 4h | 1129 | 46 | 617 | 7 | **0** |
| 1d | 166 | 3 | 86 | 0 | **0** |

Left alone deliberately: retuning 2.5× to make a bucket fire is fitting a
detector to a desired outcome. It needs a decision — a timeframe-aware threshold
derived from the volume distribution, or dropping the bucket above 1h.

---

## 3 · Does the score rank trades? — the composite, no; three buckets, yes

`tools/analyze-ranking.js` runs offline on a results file, so every alternative
scoring is compared on an **identical** trade population — only the ordering
changes. Spearman rank correlation against realized R, because a gate does not
care about linearity, only about ordering.

### 4h pooled, n=1520 (noise threshold |ρ| < 0.051)

| scoring | ρ | |
|---|---:|---|
| **composite score** | **−0.019** | noise — it does not rank at all |
| t1Norm | +0.040 | noise |
| **t2Norm** | **−0.084** | **ranks INVERSELY** |
| t3Norm | +0.072 | ranks positively |
| `cvdAlign` | +0.085 | |
| `wyckoffPhase` | +0.083 | |
| `macdResumption` | +0.081 | |
| `volumeSignature` | −0.080 | |
| `rsiBand` | −0.079 | |
| `pullbackDepth` | −0.064 | |
| `entryProximity` | −0.062 | |

**T2 — the tier the spec calls "the discriminating tier" — ranks inversely, and
every one of its buckets except `macdResumption` is negative.** The design
thesis is that a healthy, shallow, well-timed pullback near the mean makes a
better trade. On 4,700 trades across two timeframes, the data says the opposite.
T3, the "reward layer" the design treats as least important, is the tier that
works.

### The upper bound, and it survives out of sample

A greedy equal-weight search over the bucket set — an upper bound on how much
ranking power these inputs contain at all, not a proposed scoring:

| subset | fitted on | ρ in-sample | ρ **out of sample** |
|---|---|---:|---:|
| `cvdAlign + wyckoffPhase + macdResumption` | 4h | 0.097 | **0.092** (on 1h) |
| `macdResumption + e200` | 1h | 0.135 | 0.068 (on 4h) |

And per symbol on 4h, against the composite on the same trades:

| symbol | n | ρ 3-bucket | ρ composite |
|---|---:|---:|---:|
| BTC | 531 | +0.112 | −0.020 |
| ETH | 501 | +0.096 | −0.056 |
| SOL | 451 | +0.105 | −0.007 |

Three equally-weighted buckets rank consistently at ρ ≈ 0.10 where the
19-bucket weighted composite ranks at zero, and the result transfers to a
different timeframe and holds across every symbol. It is a small effect — ρ 0.10
is a weak ordering, not a printing press — but it is a real one, and it is more
than the current score achieves.

### A caution on reading bucket deltas

`macdResumption` has a **negative** mean-R delta (−0.072) and a **positive** rank
correlation (+0.081). Both are correct: it fires on trades that are typically
better but occasionally much worse. R distributions have a long right tail and a
fat left one, so the mean answers a different question than the ordering does.
The earlier findings note called it a "harmful bucket" on the mean alone; that
was too strong.

---

## 4 · Is the LONG edge just the bull market?

The R1 findings flagged that a `shortDelta` fitted on 2020–2026 crypto would
encode the sample's drift. Splitting the 4h pooled trades by calendar year
tests it:

| year | n LONG | E[R] LONG | ±SE | n SHORT | E[R] SHORT | ±SE |
|---|---:|---:|---:|---:|---:|---:|
| 2020 | 92 | **+0.700** | 0.269 | 47 | −0.184 | 0.194 |
| 2021 | 142 | +0.093 | 0.151 | 72 | +0.150 | 0.219 |
| 2022 | 77 | −0.168 | 0.190 | 183 | −0.157 | 0.103 |
| 2023 | 139 | **+0.428** | 0.284 | 92 | −0.395 | 0.157 |
| 2024 | 132 | −0.002 | 0.153 | 97 | +0.032 | 0.146 |
| 2025 | 99 | +0.090 | 0.184 | 139 | −0.301 | 0.095 |
| 2026 | 70 | +0.445 | 0.459 | 102 | +0.161 | 0.279 |

Two readings, and both matter:

- **SHORT's weakness is not a sampling artefact.** If LONG's advantage were
  purely directional drift, SHORT should have worked in **2022** — the one
  clearly bearish year, and the only year where SHORT signals outnumber LONG
  two to one. It did not: −0.157. A trend-continuation short does not work in
  this construction even when the trend is down.
- **LONG's edge is not consistent either.** It is carried by 2020 and 2023;
  five of seven years are inside one standard error of zero. The pooled
  +0.218R is a real number over 751 trades, but it is not an edge you could
  count on in any given year.

## 5 · R4 — pooled across nine symbols

BTC · ETH · SOL · BNB · XRP · ADA · LINK · AVAX · DOGE, 2020–2026, gate open.
Intervals are bootstrap 95% CIs, not ±SE: one trade carries 22–60% of the total
R in these runs, and the SE of a mean badly understates that.

| run | subset | n | E[R] | 95% CI | LONG positive in |
|---|---|---:|---:|---|---|
| 4h limit | ALL | 2676 | +0.038 | [−0.052, 0.138] | — |
| 4h limit | **LONG** | 1192 | **+0.232** | **[0.060, 0.438]** | **7 / 9 symbols** |
| 4h limit | SHORT | 1484 | −0.118 | [−0.204, −0.028] | — |
| 4h market | ALL | 4260 | −0.011 | [−0.067, 0.046] | — |
| 4h market | LONG | 1971 | +0.061 | [−0.033, 0.160] | 5 / 9 |
| 4h market | SHORT | 2289 | −0.072 | [−0.140, −0.004] | — |
| 1d limit | ALL | 455 | −0.027 | [−0.216, 0.181] | 3 / 9 |

Three things fall out.

**The three-major sample was flattering.** 4h market LONG was +0.218 on
BTC/ETH/SOL and is +0.061 across nine. Adding six symbols I had not looked at
cut the effect by two thirds — which is exactly what R4 is for, and the reason
spec §9.2 insisted on pooling.

**One combination survives: 4h · LONG · limit entry.** +0.232R over 1,192
trades, CI excluding zero, positive in seven of nine symbols independently.
Its best single trade is 22% of the total, so it is not one lucky outlier.

**SHORT is negative with a CI excluding zero in both entry models.** Not weak —
negative. Combined with §4 (SHORT failed even in 2022, the one bear year), the
evidence says S1-as-declared does not have a short side.

**1d is not calibratable**, as spec §9.2 predicted: 455 trades across nine
symbols, everything spanning zero.

---

## Verdict

**The decision rule was: if a threshold gives expectancy whose interval excludes
zero, commit the gate and move on; if not, redesign the scoring model before
writing a second scenario.**

No threshold does. `run-s1` reports "no threshold gives sustained positive
expectancy" on every 4h run, and §3 explains why: the composite score's rank
correlation with outcome is −0.019. **A gate cannot be fitted to a score that
carries no information, at any threshold.**

But the run also found something the rule did not anticipate:

> S1's **vetoes and geometry** produce a measurable edge. S1's **score** does not.
> 4h · LONG · limit entry is +0.232R [0.060, 0.438] across nine symbols with the
> gate fully open — that is, taking *every* eligible signal.

The edge lives in eligibility, not in ranking. That matters beyond S1, because
the architecture assumes score-then-gate for all seven scenarios, and on the
best-evidenced one the scoring layer contributes nothing while the veto layer
does the work.

### What follows, in order

1. **Do not commit a gate.** There is nothing to commit; `S1.gates` stays `null`.
   A gate of 30 on a non-ranking score would be a number that looks like
   calibration and is not.
2. **Rebuild S1's score from what ranks, or drop it.** Two candidates, and they
   are a designed experiment rather than a tuning pass: (a) a three-bucket score
   from `cvdAlign + wyckoffPhase + macdResumption`, which held ρ ≈ 0.09 out of
   sample; (b) no score at all — S1 as a pure veto filter, which is what the R4
   result actually measures. (b) is the honest baseline that (a) must beat.
3. **Fix the tier design or admit T2 is inverted.** T2 is the tier the spec calls
   discriminating and it ranks backwards, on every sample tested. Reweighting
   inside the current tier structure cannot repair that.
4. **Decide on SHORT.** On this evidence S1 is LONG-only. That is a scenario
   design decision, not a `shortDelta`.
5. **Only then S2.** The template it would copy is the one that just failed its
   scoring half.
