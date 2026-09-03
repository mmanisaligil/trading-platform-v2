# S10 · Trend Breakout — first findings

**Date:** 2026-09-03
S10 is the first of the momentum-family scenarios (S8–S10) chosen from the S1–S7
finding that trading *with* momentum pays. It is the plainest form: a Donchian
channel breakout (a close beyond the prior-N-bar extreme) in a trend. Tool:
`tools/run-s10.js` (`npm run s10`). Design in `src/scenarios/s10-trend-breakout.js`.

---

## What S10 is

A close beyond the prior 20-bar channel is the break; direction is the side it broke.
Two vetoes gate it to a real trend continuation: no trend behind the break (V1 —
EMA stack must align and ADX ≥ 20; a break in chop is the fade-bait S3/S7 punished)
and already extended past the channel (V2 — chasing, the S2 lesson). Stop just inside
the broken channel edge, target the measured move (channel height projected).

---

## The result — marginal, and two lessons worth more than the number

**Nine majors, market entry, veto-only baseline:**

| TF | exit | E[R] | 95% CI | read |
|---|---|--:|---|---|
| 4h | **fixed** | **+0.055** | [−0.058, 0.166] | positive-leaning, not significant |
| 4h | trail | −0.016 | [−0.159, 0.13] | worse, and outlier-shaped |
| 1h | fixed | −0.164 | [−0.217, −0.11] | significant anti-edge |
| 1h | trail | −0.136 | [−0.22, −0.041] | significant anti-edge |

S10's best cell (4h fixed) is **positive-leaning but not significant** — the CI spans
zero — and it does not survive to 1h. On its best TF the LONG side is +0.102 and
SHORT ~0.001; the LONG-lean mirrors S1 (crypto's upward drift). It is the same
category as S6: a real momentum lead on 4h, not a confirmed edge.

**Two findings matter more than the −0.016/+0.055:**

**1 · A plain breakout is not the edge; the FILTER is.** S2 (compression breakout)
pays +0.241; S10 (channel breakout) is marginal. The only structural difference is
that S2 requires a volatility **squeeze** before the break — stored energy — while
S10 fires on any new high. So S2's edge is its *precondition*, not "breakout." This
is the whole S1–S7 lesson restated from the momentum side: **the edge lives in the
eligibility filter (which breaks you take), not in the direction.** A naive trend
follower on crypto majors drowns in false breakouts (WR ~17%, ~80% stops).

**2 · The a-priori exit was wrong — let the backtest decide the geometry.** The plan
was to TRAIL (TSMOM rides the tail). The data said otherwise: on 4h, a fixed
measured-move target (+0.055) beat the e21 trail (−0.016) and was far more robust
(top trade 18% vs a single trade = 173% of total R under trail). The tight channel
stop + measured target is a cleaner structure than a choppy trail here. S10 now runs
`--exit fixed` by default.

---

## Decision

S10 ships **`tradeable: false` — parked, not retired.** It is not a proven loser
(S3/S7): its 4h baseline is positive-leaning and its LONG side is real. But across
its declared timeframes it is net negative (1h loses), and even 4h does not exclude
zero, so it must not go live as-is.

`gates` stays `null`. A `decide-s10-score` is not the move — `htfAlign`/`expansionBar`
discriminate strongly (+0.55 each on 4h) but, per the S4 lesson, a gate on a
near-zero baseline is unlikely to reach a significant positive level.

## What follows

The productive lever is **finding #1**, not tuning: give S10 an S2-style *precondition*
— take the channel break only when it releases from a real contraction (a squeeze, or
a low-ATR-percentile regime) — and re-test out-of-sample. That would test whether the
"filter, not direction" lesson generalises, and could turn S10 into a genuine
complement to S2 rather than a noisier twin. That is scenario redesign, validated on
held-out data — not knob-tuning (hard rule 3).

**Next in the momentum family:** S9 (funding carry) — a different *shape* of edge
(delta-neutral carry), which the plain-directional scenarios keep suggesting is where
the cleaner money is.
