# S5 · Positioning Unwind — first findings

**Date:** 2026-09-03
S5 is the fifth scenario and the doc's "most differentiated edge — no equities
toolkit has this." It is also the one the doc is most honest about: the *documented*
funding edge is delta-neutral carry (a different trade); directional fading of
crowded positioning is a mechanism argument, not a replicated result. So S5 ships to
let the backtest speak. Tools: `tools/run-s5.js` (`npm run s5`),
`tools/fetch-funding.js` (`npm run fetch-funding`). Design in
`src/scenarios/s5-positioning-unwind.js`.

---

## What S5 is — and the data reality that shapes it

**Thesis:** when funding/OI/long-short all show one-sided crowding, the crowd is the
fuel; fade it into the unwind. Direction is the crowd inverted: positive funding
(crowded longs) → **SHORT**, negative (crowded shorts) → **LONG**.

**The data constraint is the headline.** Of S5's load-bearing inputs, only
**funding** has multi-year history on Binance (`fapi/v1/fundingRate`, full history,
8h settlements). **Open interest, long/short ratio, and liquidityPressure** (which
needs OI + LS + funding) retain **≤ ~30 days**; **live liquidation prints**
(`forceOrder`) are WebSocket-only. None can enter a 2021–2026 backtest. So this
tests the **funding-driven subset** of the thesis, not the full confluence — a real
limitation, declared, not faked.

Two of the doc's architectural notes are honoured structurally:
- **Note #1 (funding is a driver, not a modifier):** `fundingMagnitude` is a primary
  T1 scored bucket, not a flat post-blend ±.
- **Note #2 (null must DISABLE, not degrade):** `funding === null` hard-fails at
  direction resolution (→ NO_DIRECTION), and the runner skips any symbol with no
  funding cache. A positioning scenario without positioning data is *no signal*.

Vetoes: funding not extreme (V1, |funding| < 0.04%/8h vs a ~0.01% baseline); a
strong trend in the crowd's favour (V2 — the backtestable stand-in for the doc's
"OI falling" veto, which needs OI history that does not exist).

---

## The result — no demonstrated edge on the funding subset

**4h, nine majors, market entry, veto-only baseline:** E[R] **−0.078**, 95% CI
**[−0.295, 0.157]** — the interval **includes zero**. n=345 over five years (low
frequency, as the doc predicted), WR **20.9%** against a predicted 50–60%, and 79%
stop-outs. **The single best trade is 43% of total R** — the population is tiny in
effect and one outlier dominates it. There is no edge here to trade.

**1h, nine majors** (the larger, decisive sample) removes the ambiguity: E[R]
**−0.146**, 95% CI **[−0.269, −0.011]** — now **excludes zero on the negative side**,
a significant anti-edge. n=889, WR 21.8%. And the direction split kills the one 4h
lead:

| side | crowd faded | 4h (n) E[R] | **1h (n) E[R]** |
|---|---|--:|--:|
| LONG | crowded shorts (squeeze up) | +0.32 (41) | **−0.241 (130)** |
| SHORT | crowded longs | −0.132 (304) | **−0.130 (759)** |

The 4h LONG +0.32 was small-sample flatter — with three times the trades it is
−0.241. Both sides are negative at 1h; **there is no tradeable side.** SHORT is
consistently negative across both timeframes (crowded longs on majors keep being
right — momentum, the failure mode the doc's honesty note names).

---

## Reading it honestly

The backtest spoke, and on the testable (funding-only) subset it says **no edge —
and at the larger 1h sample, a significant anti-edge.** This is consistent with the
doc's own caveat that directional positioning-fade is unreplicated. It is *not* the
same as "the full S5 thesis is dead": the confluence the doc actually describes
(funding **and** OI **and** LS all crowded, plus live liquidation cascades) is
precisely what cannot be tested here, and it is a materially stronger filter than
funding alone. What can be said:

1. **Funding alone is not a tradeable directional signal** on majors — either side,
   1h or 4h. WR ~21% against a predicted 50–60%; the fade is run over (~79% stops).
2. **The apparent short-squeeze (LONG) lead was noise** — it inverted from +0.32
   (n=41) to −0.241 (n=130) with more data. No lead survives.
3. **S5 is the scenario the engine cannot fully backtest.** Its real form is
   live-only (OI + LS + liquidation feeds). That is a finding about the data, not a
   verdict on the thesis.

---

## Decision

S5 ships **`tradeable: false` — parked, and for a different reason than S3/S4.** Not
"proven loser" (S3) and not "strong lead, n-limited" (S4): S5 is **untestable in its
real form**, and the funding-only subset that *can* be tested shows no edge (a
significant anti-edge at 1h). Shipping it live off funding alone would trade a
demonstrated negative. It must not emit live signals as a funding-only scenario;
its real evaluation is a live/forward test with the full positioning feeds.

`gates` stays `null`. No `decide-s5-score` is warranted — a baseline this negative
and outlier-shaped has nothing for a gate to lift toward profit (the S3 lesson).

---

## What follows

1. **S5's real test is live/forward**, with the OI + LS + liquidation feeds the PE
   provides in production. The historical verdict is "funding subset: no edge."
2. **The funding infrastructure is reusable** — `tools/fetch-funding.js` +
   `tools/harness/positioning.js` cache and serve funding per symbol; S1's
   `fundingPenalty` and any future funding-aware work can read
   `data/perp/<sym>_funding.json`.
3. **Architecture:** S5 does not change the verdict — it is veto-only, and its score
   never gets the chance to gate because the baseline has no edge. The throughline
   holds: the tradeable edge is in vetoes + geometry, and it lives in S1/S2.
