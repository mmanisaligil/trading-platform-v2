# Honest cost modeling — findings

**Date:** 2026-09-03
The walk-forward asked *does the edge survive on data it was not measured on*. This
asks the sibling question: *does the edge survive the costs the backtest did not
charge*. Two gaps were open after the runs — (A) directional perp trades pay funding
every 8h they are held, uncharged; (B) S9's delta-neutral Sharpe assumes the hedge is
free. Both are now modeled. Neither is a rounding error, and one is fatal.

The tools are offline overlays over the existing results files — nothing in the
validated simulator, runner, or golden engine was touched:
- `tools/funding-cost.js <results.json> [--dir]` — charges funding over each hold.
- `tools/run-s9.js … --cost C` (existing) swept for S9's hedge-cost sensitivity.

---

## Gap A — funding-holding cost on directional trades (S1, S2)

A long perp pays funding when funding > 0 — i.e. in exactly the bull regimes where the
trend scenarios look best — so omitting it flatters them where it matters. The cost in
R is **amplified by entry/risk (~20–80×)**, because R is normalized by the stop
distance (a few % of price) while funding is charged on the full notional:

```
fundingR = −sideSign · Σ(funding over the hold) · (entry / risk)     (+1 LONG, −1 SHORT)
```

That amplification made this look potentially fatal. It is not — because these
scenarios **exit quickly**, so Σ(funding) accrues over few settlements:

| scenario | avg settlements/hold | funding drag | E[R] before → after | verdict |
|---|--:|--:|--:|---|
| **S2** compression breakout | 1.8 (~15h) | −0.006R/trade | 0.230 → **0.224** | negligible |
| **S1** LONG trend continuation | 3.3 (~26h) | −0.022R/trade | 0.073 → **0.051** | small but real |

**The mechanism is exactly as predicted, just modest in size:**
- **Direction split confirms it:** S2 LONG pays −0.0145R/trade; S2 SHORT *receives*
  +0.0044R/trade (the short is on the paying side of funding — a small rebate). The
  bull-regime tax is real; it is just small for a ~15h hold.
- **It does not flip either edge, but it erodes the marginal one.** S1 LONG was already
  +0.073 spanning zero; funding takes it to **+0.051**, still spanning zero — another
  ~30% shaved off an edge that was not significant to begin with. It reinforces the
  walk-forward verdict: S1 is a regime bet, and every honest cost makes the "always-on"
  reading weaker.
- **The lesson generalizes:** funding-holding cost scales with hold time. It is small
  here because S1/S2 are hours-to-a-day trades. A multi-day-hold directional scenario
  would pay it many times over — any future slow scenario must charge it from day one.

---

## Gap B — S9's hedge cost is the difference between an edge and a loss

S9's carry model assumes the two price legs cancel perfectly (a free hedge). A real
delta-neutral hedge is not free: two legs (perp + spot), each with taker fees and
slippage, entered and exited, plus basis rebalancing as perp–spot drift moves — a
realistic **round-trip is ≈ 0.5%**, not the 0.25% base. Cost sensitivity on the
**recent regime (from 2024-06)**:

| round-trip cost | recent annualized | Sharpe | read |
|---|--:|--:|---|
| 0.15% | +0.58% | 3.06 | only if the hedge is nearly free |
| **0.25% (base)** | **+0.11%** | **0.45** | breakeven — already sub-1 Sharpe |
| **0.50% (realistic)** | **−1.06%** | **−2.53** | **net loss** |
| 0.80% (stressed / thin liquidity) | −2.46% | −3.82 | deeply negative |

**Breakeven cost on recent data is ~0.25% — right at the base assumption.** Model the
hedge honestly and recent S9 carry is negative. And the per-symbol split shows why it
cannot be salvaged by trading more: the names still mildly positive (BTC, ETH) barely
trigger (deployed ~4%, 1–2 episodes), while the ones that trade often (BNB 31 eps, AVAX
33 eps) turn into cost-bombs at realistic cost (−5%/yr each at 0.5%). What little carry
remains lives in positions that almost never fire.

This **compounds** the rolling-carry finding (`WALK-FORWARD-FINDINGS.md`): S9 was
already negative on the four most recent calendar windows *at the base 0.25% cost*.
Charging a realistic hedge cost deepens the loss. **S9 is not tradeable on current
data** — it was a genuine structural edge in 2021–23 (Sharpe ~20 early) and it has
arbitraged away.

---

## Combined verdict after costs

| | out-of-sample (rolling) | after honest costs | standing |
|---|---|---|---|
| **S2** | 18/20 windows +, 2 CI-clear, trailing year soft (+0.05) | funding drag negligible (−0.006R) | **best directional edge — small, pooled, quiet now** |
| **S1** LONG | sign flips 10/10; hot right now (+0.40) | funding −0.022R → +0.051 spanning zero | **regime overlay — never a constant** |
| **S9** carry | negative on last 4 calendar windows @ base cost | negative at realistic 0.5% hedge cost | **decayed — not tradeable on current data** |

**The honest money read:** no scenario in the project is a clean, always-on, cost-proof
edge on *current* data. S2 is the sturdiest (costs barely touch it) but is a small
pooled edge in a quiet phase. S1 pays only in trend regimes. S9's structural edge is
gone. This is not a failure of the research — it is the research working: the harness
and the cost model together refuse to certify an edge the market has removed, which is
exactly what keeps a strategy from being deployed into a headwind.

## What's still not modeled (declared)
- **Basis/cascade tail for S9** is proxied by the elevated round-trip cost, not modeled
  as a fat-tailed event. It would only worsen S9 — moot now that S9 is negative anyway.
- **Funding on the exact mark price** at each settlement is approximated by `entry`
  (first-order; the hold is short so drift within it is small).
- **Borrow cost on shorts** (S8's short leg, S9's spot-short side) remains unmodeled;
  relevant only if either is revived.
