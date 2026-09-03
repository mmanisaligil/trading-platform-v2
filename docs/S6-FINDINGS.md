# S6 · Structure Break & Retest — first findings

**Date:** 2026-09-03
S6 is the sixth scenario and the one the research doc flagged as **unbuildable**
without new engine work. It is built here with the engine untouched — and it is the
closest any *new* scenario has come to a veto-only edge: a positive, two-sided 4h
baseline (right at the significance threshold), though it does not hold down to 1h.
Tool: `tools/run-s6.js` (`npm run s6`). Design in
`src/scenarios/s6-break-retest.js`.

---

## The doc said "unbuildable." It was not.

The doc's blocker: `detectBoS`/`detectCHoCH` return bare booleans with no bar-age,
so you cannot tell a break two bars old from one eighty bars old — and it flags this
as "required new engine work." True of the *engine's* BoS. But S6 does not need it:
like S4's `detectSweepReclaim`, S6 computes its **own bar-indexed break-retest
primitive** from `d`'s OHLC arrays, entirely in the scenario layer. `detectBreakRetest`
finds the most recent swing a later bar *closed through* by conviction (the break,
with its bar-age), whose flipped level the current bar is retesting and holding.

**No engine change. Golden master byte-identical.** The "new engine work" was a
scenario-layer primitive — the same move S2/S3/S4 already made. This is the
architecture's quiet vindication: structure detection belongs in the scenario that
needs it, not bolted onto a universal engine.

---

## What S6 is

**Thesis:** a level that breaks with conviction flips polarity; the retest of the
flipped level is a low-risk entry with invalidation one level away. A swing **high**
broken up and retested from above → **LONG** (flipped resistance is now support); a
swing **low** broken down and retested → **SHORT**. Vetoes: break too old (V1, > 12
bars), retest already failed once (V2, price closed back through — the flip did not
hold), break on no volume (V3). Geometry is the doc's **best-in-set**: stop just
beyond the flipped level (a fraction of an ATR — the level *is* the invalidation),
target the measured move (the pre-break consolidation depth projected).

---

## The result — a positive, two-sided, well-sampled baseline

**4h, nine majors, market entry, veto-only baseline:** E[R] **+0.074**, 95% CI
**[−0.001, 0.152]**. The point estimate is clearly positive and the lower bound sits
*exactly* at zero — S6 is right at the threshold of significance. And it is the good
kind of result:

- **Two-sided:** LONG +0.079 [−0.028, 0.186], SHORT +0.068 [−0.045, 0.184] — both
  positive, symmetric, no dead side.
- **Well-sampled and robust:** n=4214, and the single best trade is only **7% of
  total R** — no outlier is carrying it (contrast S5's 43%).
- **The score ranks the right way:** the 70–80 band is +0.246 (WR 37.6%) against a
  +0.074 baseline — high-conviction retests do materially better.

WR is 22% with a far measured-move target, so this is a low-hit-rate / high-R shape
(best trades +21R), the opposite of a fade — and exactly what "best risk geometry"
implies: a tight stop at the flipped level, a target one structure away.

### But 1h does not confirm — it reverses

**1h, nine majors:** E[R] **−0.097**, 95% CI **[−0.132, −0.059]** — a significant
anti-edge, both sides negative (LONG −0.118, SHORT −0.076), n=17,216, every symbol
negative bar DOGE. The 4h positive does **not** generalise down a timeframe; it is
the same "lower TF is worse" gradient S3 and S4 showed. On 1h the break-retests are
noisier and get run over (≈79% stops), and the higher-timeframe structure that makes
a 4h retest meaningful is not there.

| TF | E[R] | 95% CI | n | read |
|---|--:|---|--:|---|
| **4h** | +0.074 | [−0.001, 0.152] | 4,214 | positive, right AT the threshold |
| **1h** | −0.097 | [−0.132, −0.059] | 17,216 | significant anti-edge |

---

## Reading it — a lead, not a confirmed edge

S6 is the closest any *new* scenario has come to a veto-only edge — a positive,
two-sided, outlier-free 4h baseline. But it is **not confirmed**: on its best
timeframe the CI's lower bound sits exactly at zero (it does not *exclude* zero, the
bar S1 and S2 clear), and on 1h it is a clear loser. By the standard applied to
S1/S2, that is not yet tradeable.

It is genuinely distinct from the retired scenarios, though: S3/S7 are proven
losers; S6-4h is positive-leaning and robust. It is the same category as S4 — a real
research lead limited by a threshold, not a dead thesis. And it is once again a
**veto + geometry** shape, never a score-gated one — the throughline holds.

## Decision

S6 ships **`tradeable: false` — parked, not retired.** The 4h baseline is
positive-leaning but not significant, and the 1h baseline is negative, so a veto-only
S6 across its declared timeframes (15m·1h·4h) would be net negative — it must not
emit live signals as-is. But the 4h result is a genuine lead. `gates` stays `null`.

## What follows

1. **Out-of-sample / walk-forward on 4h** is the test that would settle S6: does the
   +0.074 hold on held-out 4h data, and does restricting to 4h (where the structure
   is meaningful) make it significant? That is a deliberate, non-fitted next step —
   not "pick the TF that won," but "test whether the timeframe the thesis predicts
   (higher = cleaner structure) is where the edge lives."
2. **`decide-s6-score`** is secondary — the 70–80 band (+0.246 on 4h) hints a gate
   could lift the 4h baseline over the line, but the honest first move is the
   out-of-sample test of the baseline itself.
