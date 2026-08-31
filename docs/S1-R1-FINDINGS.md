# S1 · R1–R3 open-gate results — no gate is fittable yet

**Date:** 2026-08-31
**Runs:** `npm run s1 -- --symbols … --tf … --from 2020-01-01 --exit fixed|trail`
**Raw:** `results/s1_*.json` (every trade, with its bucket values, is in the file)

Perp klines, unified `ANALYZE_OPTS`, live window, keyed+forming HTF — i.e. the
post-H-01 harness. Gate fully open, one position at a time, next-bar-open market
entry, stop-before-target on ambiguous bars, taker fees and slippage charged.

## Headline

**No timeframe produced a gate worth committing.** S1's five numbers stay `null`.

That is a result, not a stall: the run answered *why* in a way that points at
specific work, and three of the causes are defects rather than absence of edge.

| Run | Symbols | TF | n | WR | E[R] | ±SE |
|---|---|---|---:|---:|---:|---:|
| R1-fixed | BTC | 1h | 2542 | 31.6% | **−0.250** | 0.035 |
| R1-trail | BTC | 1h | 2363 | 33.5% | **−0.208** | 0.038 |
| R2-trail | BTC·ETH·SOL | 1h | 6830 | 33.9% | **−0.126** | 0.024 |
| R3-trail | BTC·ETH·SOL | 4h | 1520 | 37.4% | **+0.047** | 0.057 |
| DIAG (costs zeroed) | BTC | 1h | 2377 | 35.2% | **+0.029** | — |

## 1 · On 1h, the entire loss is the cost of trading

The gross-vs-net pair is unambiguous. Same trades, same exits, fees and slippage
zeroed: **+0.029R gross, −0.208R net.** Mean round-trip cost is **0.227R per
trade**, and expectancy falls monotonically with it:

| round-trip cost | n | E[R] | WR |
|---|---:|---:|---:|
| < 0.10R | 512 | −0.079 | 41% |
| 0.10–0.20R | 865 | −0.210 | 35% |
| 0.20–0.30R | 461 | −0.212 | 30% |
| 0.30–0.50R | 337 | −0.299 | 27% |
| > 0.50R | 188 | −0.378 | 23% |

The mechanism is structural, not a tuning problem. S1's stop is the pullback
extreme, which V6 and V8 keep close to price, so the median stop is **0.89 ATR**
— and on BTC 1h, ATR is roughly 0.5% of price. A round trip costs 0.12% of price
(0.04% taker × 2 + 0.02% slippage × 2), which is ~0.24R against a stop that
tight. S1 on 1h is a coin flip that pays a quarter of R to enter.

Three ways out, none of them calibration: trade a higher timeframe (below),
enter with maker limit orders in the entry zone the geometry already computes,
or widen the stop and accept fewer, larger trades. **The first two are worth
testing before concluding anything about S1's edge.**

## 2 · 4h is where the strategy is viable — and it is still not significant

Pooled 4h is **+0.047R ± 0.057** over 1,520 trades: positive, but inside one
standard error. Per symbol: BTC +0.070, SOL +0.120, ETH −0.044. The same trade
logic that loses on 1h is roughly break-even on 4h, which is what the cost
analysis predicts — ATR is a larger fraction of price, so the same fee is a
smaller fraction of R.

**This is not yet a gate.** Fitting one on +0.047 ± 0.057 would be fitting noise.
R4's multi-symbol pooling (≥6 symbols) is the prerequisite, exactly as spec §9.2
argued for 1d.

## 3 · The score does not rank trades

The point of a gate is that higher scores earn more. They do not:

| band | R2 (1h, n=6830) | R3 (4h, n=1520) |
|---|---:|---:|
| 40–50 | −0.174 | −0.113 |
| 50–60 | −0.163 | **+0.221** |
| 60–70 | −0.021 | −0.112 |
| 70–80 | **−0.454** | +0.014 |

Non-monotonic on both, and the 70–80 band is the **worst** band in every 1h run
— including the costs-zeroed one (−0.204 against +0.029 overall), so it is not a
cost artefact:

| run | n(70–80) | E[R] 70–80 | E[R] all |
|---|---:|---:|---:|
| R1-fixed 1h | 77 | −0.516 | −0.250 |
| R1-trail 1h | 100 | −0.419 | −0.208 |
| R2-trail 1h | 238 | −0.454 | −0.126 |
| DIAG gross 1h | 101 | −0.204 | +0.029 |

Replicated four times: **the setups S1 likes most are the ones that lose.** The
spec's own thesis predicts this shape — a setup that lights up every confluence
bucket is a *mature, extended* trend, which is a bad entry — and §2 claims the
tier decomposition fixes it. On this evidence it does not; the confluence tier
still rewards lateness.

## 4 · Bucket coverage — where the weights are wrong

Expectancy of trades where a bucket fired, minus where it did not (4h pooled):

| bucket | weight | fired | ΔE[R] |
|---|---:|---:|---:|
| `wyckoffPhase` | 6 | 461 | **+0.234** |
| `cvdAlign` | 8 | 759 | **+0.170** |
| `discountZone` | 10 | 546 | +0.116 |
| `emaVelocity` | 10 | 1034 | +0.106 |
| `rsiBand` | 15 | 1306 | +0.094 |
| `swingTrend` | 10 | 879 | +0.034 |
| `volumeSignature` | 12 | 1244 | +0.023 |
| `crossFresh` | 6 | 13 | +0.005 |
| `e200` | 10 | 1494 | −0.038 |
| `htfAlign` | **18** | 1008 | **−0.068** |
| `macdResumption` | **15** | 178 | **−0.072** |
| `pocAlign` | 8 | 923 | −0.087 |

Four buckets carry no information at all because they fire on every trade:
`emaStack`, `adxStrength`, `pullbackDepth` and `entryProximity` — 70 points of
weight that the vetoes have already guaranteed by the time scoring runs. The
spec anticipated this for T1 ("largely redundant by the time scoring runs") but
`pullbackDepth` and `entryProximity` are T2, the tier that is supposed to
discriminate.

The best discriminator carries the smallest weight in its tier (6), while the
two largest weights in T1 and T2 — `htfAlign` at 18 and `macdResumption` at 15 —
have *negative* deltas. `macdResumption` also fires on only 178 of 1,520 trades,
so a 15-point bucket is dark 88% of the time.

**None of this justifies reweighting yet.** These are univariate deltas on one
pooled sample, and a bucket can look negative because it correlates with a
regime rather than because it is wrong. It justifies a designed experiment,
which is R-work, not a config edit.

### Buckets that never fire

Four T3 buckets initially scored 0 on every trade. Two causes, different in kind:

- **My defects, now fixed.** `cvdAlign` compared `cvd.cvdDir` against
  `'bull'/'bear'`; `calcCVD` emits `'up'/'down'`. `pocAlign` guarded on
  `poc.migrating` being truthy, but it is the string `'flat'` when flat — so the
  guard passed everything. With the fix, **`cvdAlign` is the second-strongest
  discriminator in the whole set (+0.170)**: an 8-point bucket that was silently
  contributing nothing was in fact one of the two things S1 should be paying
  most attention to.
- **Engine-level, still open.** Over 863 sampled 4h bars, `fvg.priceInFVG` was
  `false` on every one and `absorption` fired on none. Those detectors appear
  inert at 4h — the same shape as the audit's note that the Wyckoff spring is
  effectively unexercised — and they need their own investigation before either
  bucket can be trusted or dropped. `fundingPenalty` is dark for a known reason:
  funding is not replayed historically yet (research doc Part 6).

That leaves 24 points of unearnable positive weight in a 62-point derived
denominator, so **t3Norm is structurally capped near 0.61**.

The contract layer did not catch the first pair, and could not: `buildScenario`
rejects NaN and out-of-bounds values, but a bucket that returns a legitimate `0`
forever is indistinguishable from one that is simply not firing today. That is
audit C-03's failure mode wearing a different hat, so `run-s1` now reports dead
and always-on buckets on every run.

## 5 · Direction

4h pooled: **LONG +0.248R ± 0.094 (n=760)** against **SHORT −0.154R ± 0.062**.
LONG clears two standard errors; SHORT is negative.

That is the `shortDelta` evidence the spec asked for, and it agrees with the
whole v0.8 lineage (`minConfShort` raised repeatedly, "SHORT WR 19.6%", "ZERO
SHORTs in 4yr run"). **Caveat that has to travel with the number:** 2020–2026
BTC/ETH/SOL is a structurally bullish sample, and a trend strategy in a bull
market will favour LONG regardless of scoring. A `shortDelta` fitted here would
encode the sample's drift. Splitting the sample by year, or adding a bear-phase
instrument set, has to come first.

## What was NOT done

No gate, no `shortDelta`, no bucket weight, and no veto threshold was written to
config. `S1.gates` is still `null` and the scenario still reports `UNCALIBRATED`.
The v7.1→v8.1 failure in this project's lineage was exactly an open-gate run's
temporary number quietly becoming committed config, three separate times.

## Recommended order

1. **Maker-entry model** — the geometry already computes the entry zone; a limit
   fill at the anchor removes ~half the round-trip cost and is the cheapest test
   of whether 1h is salvageable.
2. **R4 pooling to ≥6 symbols on 4h** — the only path to a 4h gate with a sample
   that can carry it.
3. **Investigate `priceInFVG` and `absorption` at 4h** — 24 points of dead
   denominator is an engine question, not a scenario question.
4. **Then, and only then, revisit T3 weights** — with the 70–80 anomaly as the
   thing to explain, not to tune away.
