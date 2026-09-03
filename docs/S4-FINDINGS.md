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

### Resolved on NINE liquid majors — the gate does not clear the bar

Fetched the other six top-decile majors (BNB, XRP, ADA, LINK, AVAX, DOGE) at 1h and
re-ran on the full nine. This is the honest test, and it settles S4:

| | 3 majors (1h) | **9 majors (1h)** |
|---|---|---|
| baseline E[R] | −0.224 | −0.213 [−0.252, −0.171] |
| order-flow ρ | +0.21 | **+0.20** (holds — the ordering is real) |
| gate beats baseline? | yes | **yes** (lift CIs exclude zero to keep-25%) |
| best gated E[R] | +0.17 [−0.16, 0.55] @5% | **−0.121** [−0.20, −0.04] @25% |
| tradeable (level CI > 0)? | no (n=110) | **no** |

**The +0.17 on three majors was small-sample flatter.** On nine, the very bands that
were positive on BTC/ETH/SOL (40–50 = +0.234) come back **negative** (40–50 = −0.089)
— the other six majors do not share it. The score's *ordering* is robust (ρ holds at
+0.20, the strongest in the project, and the gate reliably beats the baseline), but
the *level* it orders never crosses zero: tightening the gate walks E[R] up
monotonically (−0.18 → −0.12 → +0.086 at keep-3%) yet the tradeable CI never
excludes zero, and at the tightest keeps the lift loses significance too (n=170).
**No gate on nine liquid majors is both significant and tradeable.**

## Verdict

S4 is the **strongest score-then-gate candidate the project has produced — and it
still does not clear the tradeable bar.** This is the decisive architecture result:
the score-gate *mechanism* works here (it ranks, it beats the baseline) in a way it
never did for S1 or S3, and it is **still not enough** to lift a negative
veto+geometry baseline into positive territory. Across all four scenarios, scoring
has never produced a tradeable gate. The working conclusion is now a firm one:
**the tradeable edge is in the vetoes and geometry; the score is telemetry.**

S4 is therefore **not tradeable as it stands** — neither veto-only (−0.21) nor under
any confirmed gate. It is *parked*, not retired-as-loser like S3: its score is a
genuine, strong ranker and the tightest gate trends positive, so a materially
different **geometry** (the reclaim entry/target, not the score) or an **out-of-sample**
pass could still change the picture. But on current evidence it does not ship live.

---

## What follows

1. **Two things could still change S4's picture, and neither is the score:**
   - **Geometry.** The score is not the limiting factor — the negative *baseline* is.
     A different entry (the reclaim retest via `--entry limit`, which selects better
     fills) or a different target (partial at the mid-range before the far pool) could
     lift the whole population, gate or no gate. This is the untried lever.
   - **Out-of-sample.** Whatever the shape, it must survive held-out data. Same
     caveat as S1/S2.
2. **The score-gate question is answered for S4:** the mechanism works but does not
   produce a tradeable gate. Do not promote a gate; `gates` stays `null`.

## Status

S4 ships `tradeable: false` — **parked, not retired.** Distinct from S3 (a proven
negative edge): S4's score is the strongest ranker in the project and its tightest
gate trends positive, so it is a live *research* lead, not a dead one. But taken
flat it is −0.21 and no confirmed gate lifts it positive, so it must not emit live
signals as it stands. Revisit via geometry or out-of-sample, not via more scoring.
