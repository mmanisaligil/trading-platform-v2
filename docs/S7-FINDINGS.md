# S7 · Exhaustion Reversal — first findings

**Date:** 2026-09-03
S7 is the seventh scenario and the theoretical mirror of S1: an extended move with
decelerating momentum and stacked divergence is distribution, not continuation. It
is also the doc's cleanest argument for scenarios over a universal blend — the
`EXTENDED` state (`distFromE21` large) is a **stand-down** in S1 and the **trigger**
in S7. One number, opposite meanings, decided by which trade you are in. Tool:
`tools/run-s7.js` (`npm run s7`). Design in `src/scenarios/s7-exhaustion-reversal.js`.

---

## What S7 is

Direction **fades** the extension: price stretched ≥ 2 ATR **above** its mean (e21)
and exhausting → **SHORT**; ≥ 2 ATR **below** → **LONG**. Extension is measured in
ATR (portable), not the engine's percent `distFromE21`. Two vetoes: fewer than two
concurrent regular divergences (V1 — the doc's core "require ≥ 2" rule, across
`rsiDiv`/`macdDiv`/`cvd`) and no volume anomaly (V2 — exhaustion prints on a climax).
The stop sits beyond the exhaustion extreme, the target is the mean (POC/BB-mid/e50),
and the reward floor is 2.0R — the doc calls S7 "a knife-catcher," and a shallow fade
of a trend is exactly the trade to refuse.

**Declared gap:** the doc's "ADX still rising" veto needs an ADX slope; `analyze()`
emits only the current ADX (no history), so that veto is not implemented — it would
need an engine change to expose an ADX series.

---

## The result — the knife wins

**4h, nine majors, market entry, veto-only baseline:** E[R] **−0.256**, 95% CI
**[−0.428, −0.061]** — a significant anti-edge. n=456 over five years (low frequency,
as intended), WR **16.4%**, and **83% stop-outs**. Fading extended moves on crypto
majors gets run over — exactly the risk the doc names ("a knife-catcher without
strict vetoes").

The direction split says which side is worse, and why:

| side | fades | n | E[R] | 95% CI |
|---|---|--:|--:|---|
| LONG | extended-down (catch the falling knife up) | 211 | −0.135 | [−0.393, 0.139] |
| SHORT | extended-up (short the blow-off) | 245 | −0.361 | [−0.617, −0.092] |

**SHORT is significantly negative** — shorting an extended pump on a majors book gets
squeezed, crypto's persistent upward drift punishing the fade. LONG (catching an
extended selloff) merely spans zero. Neither is tradeable.

**1h, nine majors** confirms it on a larger sample: E[R] **−0.232**, 95% CI
**[−0.339, −0.109]**, n=1702, WR **15.6%** — every one of the nine symbols
individually negative, SHORT again the worse side (−0.319 vs LONG −0.128). The
anti-edge is robust across both timeframes, not a 4h artefact.

The bucket telemetry has one honest signal and one dead one: `pocAgainstMove` (value
migrating against the move — the distribution tell) discriminates at ΔE[R] +0.317,
but `absorptionExhaust` fired **once** in 456 trades — the known `detectAbsorption`
tightness, dead on 4h just as it is elsewhere above 1h.

---

## Reading it honestly

S7 joins S3/S5/S7 as a fade whose thesis the crypto-majors tape does not reward on
the timeframes tested. The mechanism (over-extension + divergence = exhaustion) is
sound, but on this universe the trend persists more often than it exhausts, and the
fade is a **significant anti-edge**. The `EXTENDED`-inversion architecture point
stands — S7 expresses a trade S1's blend structurally cannot — but the trade itself
does not pay here.

## Decision

S7 ships **`tradeable: false` — retired**, like S3: a proven negative edge on the
tested data (WR 16%, CI excluding zero on the negative side). No `decide-s7-score` is
warranted — a −0.256 baseline at 16% WR has nothing for a gate to lift toward profit
(the S5 lesson). `gates` stays `null`.

## What follows

Nothing further on S7 in this direction. If revisited, the levers are the ones that
help every fade in this set: a liquidity/regime filter (fade only illiquid or
ranging names), or a live-forward test — not more scoring. The scenario stack is now
complete through the buildable set; **S6 remains blocked on an engine primitive**
(bar-indexed BoS/CHoCH), which is the one piece of new engine work left.
