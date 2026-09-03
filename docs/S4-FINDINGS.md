# S4 · Liquidity Sweep Reversal — first findings

**Date:** 2026-09-03
S4 is the fourth scenario, built veto-only under the precondition (AGENTS.md rule
1). It is the scenario the research doc built the engine toward — the one that
finally puts `absorption` to work (its single highest-weighted detector, drowned in
the old universal blend). Tool: `tools/run-s4.js` (`npm run s4`). Design in
`src/scenarios/s4-liquidity-sweep.js`.

---

## What S4 is

**Thesis:** resting stops at equal highs/lows get taken; if price immediately
*reclaims* the level, the sweep was liquidity collection, not a real break.

Direction comes from **which pool was swept**: a support wicked and reclaimed → the
grab was of sellers, reversal up → **LONG**; a resistance wicked and reclaimed →
**SHORT**. The sweep-and-reclaim is detected against `sr` clusters (the equal-level
liquidity pools, `strength` = touch count). The stop is **just beyond the sweep
wick** — the tightest, cleanest invalidation in the set — and the target is the
**opposite liquidity pool** (the far resistance/support), which is why the doc
quotes avg R 2.0–3.0. Two vetoes: a sweep on no volume (V1) and a sweep too deep to
be a grab (V2, a break that snapped back). "No reclaim within N bars" is enforced
at direction resolution (no reclaim ⇒ no direction), not as a veto.

**Declared gap:** the doc's live `forceOrder` (WebSocket liquidation-cluster) signal
is live-only; there is no liquidation feed in a kline backtest. The volume-spike
veto is the backtestable proxy for "stops were actually run here."

---

## The result — and why S4 is different from S1/S3

**1h majors (BTC/ETH/SOL), market entry, veto-only baseline:** E[R] **−0.224**
[−0.287, −0.158], n=2200, WR 27.5%. Taken flat, S4 is a significant anti-edge, like
S3. **But unlike S3, S4's score ranks — and ranks hard.**

Expectancy by score band (1h majors):

| score band | n | WR% | E[R] |
|---|--:|--:|--:|
| 0–10 | 387 | 23.8 | −0.323 |
| 10–20 | 929 | 26.8 | −0.258 |
| 20–30 | 743 | 28.8 | −0.180 |
| **30–40** | 97 | 35.1 | **+0.069** |
| **40–50** | 30 | 46.7 | **+0.234** |

Monotonic, and the top bands cross into positive territory. The discriminating
buckets are exactly the order-flow signals the doc called load-bearing:

| bucket | fired | ΔE[R] fired vs not |
|---|--:|--:|
| `absorptionAtLevel` | 36 | **+0.287** |
| `chochConfirm` | 61 | **+0.224** |
| `cvdDivergence` | 679 | +0.149 |
| `reclaimFVG` | 84 | +0.099 |

This is the mirror image of S1 (score ρ ≈ 0, no ordering) and of S3 (score ranks
weakly but cannot lift the population across zero). Here the score orders the
population *and* the top of it is already positive. `absorption` fires rarely (36×)
but when it does the edge is large — precisely the "institutional footprint drowned
in the blend" the doc predicted.

**So S4 is the first scenario that looks like it may genuinely EARN a gate** — the
score-then-gate case the whole architecture assumed and none of S1–S3 delivered.
That is a claim to *test*, not to assume — so it went through `decide-s4-score`.

**15m majors** (the doc's core TF): baseline E[R] −0.403 [−0.437, −0.368], worse
than 1h (the same "lower TF is worse" gradient S3 showed). But absorption fires far
more often (236× vs 36×) and the buckets still discriminate (absorption +0.168,
choch +0.167, cvd +0.154).

---

## `decide-s4-score` — the strongest gate signal in the project, not yet tradeable

The two-flag test (a gate must BEAT the baseline via a paired-bootstrap lift CI
excluding zero, AND be TRADEABLE via the gated set's own level CI clearing zero):

| population | best scoring | ρ | gate beats baseline? | best gated E[R] | tradeable? |
|---|---|--:|:--:|--:|:--:|
| 1h majors | orderflow (abs+choch+cvd+fvg) | **+0.21** | **yes** (many keeps) | **+0.17** [−0.16, 0.55] @5% | no (n=110) |
| 15m majors | abs+choch+cvd | +0.17 | **yes** (every keep) | −0.129 [−0.33, 0.07] @3% | no (deep baseline) |

Two things are true and both matter:

- **The score is real, and it is the strongest ranking in the project.** ρ ≈ +0.20
  on 1h (S3 peaked at +0.09, S1 at ≈0), and on 15m *every* keep fraction's lift CI
  excludes zero — the ordering is not a sample fluke. Gates reliably **beat** the
  baseline. This is the score-then-gate mechanism working for the first time.
- **It has not yet cleared the TRADEABLE bar.** On 1h the gated E[R] goes *positive*
  (+0.17 at keep-5%) but the level CI still spans zero — purely an **n problem**: the
  top 5% is only 110 trades. On 15m the ranking is rock-solid but the baseline
  (−0.403) is too deep for even the best gate to reach positive.

So S4 sits exactly where S3 never could: a gate that *works*, on the cusp of
tradeable, limited on 1h by sample size rather than by the signal.

### The obvious test — pool for n — fails, and says something real

Pooling the 1h across the full **12-symbol** universe (3 majors + the 9 illiquid
alts) *quadruples* the sample but **breaks the gate**: baseline −0.178
[−0.217, −0.143], best ρ +0.16, and **no** candidate's lift CI excludes zero any
more — the ranking that was rock-solid on majors alone is gone.

The reason is the point of the whole scenario: **absorption is an institutional
footprint, real on liquid names and noise on illiquid ones.** The 9 alts contribute
sweep signals whose "absorption" is thin-book randomness, and they dilute the
majors' genuine order-flow edge. So S4's gate is a **liquid-majors phenomenon** —
exactly what the doc claims absorption is. Pooling with alts is the wrong way to
grow n; the right way is **more liquid majors**.

---

## What follows

1. **Grow the LIQUID sample, not the pooled one.** The other six original majors
   (BNB, XRP, ADA, LINK, AVAX, DOGE — all top-decile by quoteVolume) are only cached
   at 4h/1d. Fetch them at 1h/15m and re-run `decide-s4-score` on the nine-major
   pool. Nine liquid majors should roughly triple the top-5% gated population where
   the signal is real — the honest test of whether the level CI clears zero.
2. **If it clears, S4 is the project's first score-gated scenario** — the
   architecture question flips from "is scoring ever justified?" to "yes — here, on
   order flow, on liquid names." Then calibrate a gate candidate (gate fully open,
   read the threshold) and promote it into `S4.gates` as a *separate, deliberate
   human act* (the no-gate-promotion rule); S4 would declare `signalModel:
   'score-gated'`.
3. **If it does not clear even on nine majors**, S4 joins S1/S2 as veto-relevant but
   its score, though the strongest ranker yet, is not enough to gate — and the
   architecture verdict ("scoring is telemetry") holds across all four.
4. **Out-of-sample** — whatever the gate, it must survive held-out data before it is
   real money. Same caveat as S1/S2.

## Status

S4 ships **veto-only** and **tradeable** (unlike S3): it is *not* a proven negative
edge — it is a scenario whose gate is one liquidity-controlled sample away from a
verdict. `gates` stays `null` until that test resolves.
