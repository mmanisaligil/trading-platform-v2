<!-- Codex gpt-6.3-astra, effort xhigh, headless, 2026-12-29. Unedited output of an independent research job. Its claims are reviewed in MASTER-REPORT.md. Not a decision. -->

**None of the ten crypto strategies demonstrates a reliable trading edge.**  
S2’s nine consecutive losses have roughly a 4% probability under its historical performance. They are concerning, but plausible.  
S1’s simulator uses future information when deciding which resting orders to accept. Correcting that roughly halves its already weak return.  
S9’s reported 8.1% annual carry falls to 4.5% after correcting two simulation errors. Recent performance remains negative.  
The common failure is weak predictive information, amplified by selection, correlated trades and execution costs.

# Why the crypto strategies fail

*Forensic review, 29 December 2026. Trading Platform, Strategy Selector v0.9.*

## 1. Verdict by strategy

**My judgement.** Confidence percentages express confidence in the diagnosis, not the probability of future profitability.

The causes are **(a)** no demonstrated signal, **(b)** signal smaller than costs, **(c)** destructive exits, **(d)** regime change, **(e)** implementation or test error, **(f)** selection and overfitting, and **(g)** unsuitable market, timeframe or execution.

R means the planned risk of one trade.

| Strategy | Principal causes | Confidence | Decisive evidence |
|---|---|---:|---|
| S1 Trend pullback | e, f | 90% | +0.073R published, +0.041R with causal order handling, four-week p=0.203 |
| S2 Compression breakout | f, possibly d | 85% | +0.230R, p=0.028, latest historical 36 trades −0.303R |
| S3 Range reversal | a, b | 80% | −0.048R gross, −0.126R published, 543 stops |
| S4 Sweep reclaim | a, b, g | 98% | −0.067R gross, 0.146R execution cost, −0.213R net |
| S5 Funding fade | a, b | 75% | −0.021R gross price return, +0.063R funding, −0.024R adjusted |
| S6 Break and retest | f, g | 85% | +0.074R, independent-trade p=0.027, four-week p=0.100 |
| S7 Exhaustion reversal | a | 90% | −0.189R gross, 379/456 stops, −0.256R published |
| S8 Relative momentum | f, g | 85% | 18 names, 295 weekly observations, Sharpe ratio 0.25 |
| S9 Funding carry | e, d, b | 95% | +8.13% reported, +4.52% corrected, −1.25% since June 2024 |
| S10 Channel breakout | f, g | 85% | +0.055R, four-week p=0.265, −0.004R from 2024 |

No strategy earns a primary diagnosis of **(c)**. The evidence does not establish that better exits would unlock a profitable signal.

## 2. Where the money goes

**Computed here.** I reconciled all 15,370 directional trades against historical candles and the simulator’s accounting. Maximum discrepancy was below 0.00005R per trade.

The sample begins in January 2021, except S3 in January 2020, and ends by 3 September 2026. S4 uses hourly candles. The others use four-hour candles.

Gross return removes execution costs while retaining the original trade population and risk denominator. Funding uses settlement times rounded to the clock hour and half exposure after partial exits. The adjusted column charges 0.05% taker fees instead of 0.04%.

| Strategy | Trades | Gross R | Fees | Slippage | Published R | Extra fee | Funding R | Adjusted R | 95% block interval |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| S1 | 1,034 | +.124 | .040 | .011 | +.073 | .006 | −.019 | +.049 | −.122 to +.224 |
| S2 | 328 | +.317 | .059 | .028 | +.230 | .014 | −.006 | +.210 | −.032 to +.473 |
| S3 | 782 | −.048 | .053 | .025 | −.126 | .012 | +.002 | −.147* | −.275 to −.012 |
| S4 | 5,656 | −.067 | .099 | .046 | −.213 | .023 | +.001 | −.235 | −.288 to −.182 |
| S5 | 345 | −.021 | .039 | .019 | −.078 | .009 | +.063 | −.024 | −.216 to +.232 |
| S6 | 4,214 | +.159 | .057 | .027 | +.074 | .014 | −.008 | +.052 | −.058 to +.167 |
| S7 | 456 | −.189 | .045 | .022 | −.256 | .011 | +.002 | −.265 | −.472 to −.039 |
| S10 | 2,555 | +.143 | .060 | .029 | +.055 | .014 | −.009 | +.031 | −.121 to +.188 |

\* S3 funding covers 702 trades. The first 80 precede the funding cache. Its full-sample return with corrected fees and before funding is −0.139R.

Intervals resample whole 28-day entry blocks. They are descriptive. I treat uncorrected probability values above 0.001 as noise. S4 is the clearest established loser.

These adjustments exclude changes to order handling and unknown live slippage.

### Did stops destroy good entries?

**Computed here.** I counted original stops followed by a later touch of the final target. The longer horizon ends at the original 120-bar timeout. Incomplete follow-up observations are excluded.

| Strategy | Original stops | Final targets achieved | Stopped in entry bar | Target within next 24 hours after stop | Target by original timeout after stop |
|---|---:|---:|---:|---:|---:|
| S1 | 738 | 178 | 235 | 33/738 | 376/727 |
| S2 | 228 | 100 | 88 | 30/228 | 145/227 |
| S3 | 543 | 238 | 227 | 83/543 | 384/541 |
| S4 | 4,092 | 1,542 | 1,728 | 1,454/4,089 | 2,638/4,082 |
| S5 | 273 | 71 | 122 | 30/273 | 176/273 |
| S6 | 3,283 | 917 | 1,138 | 198/3,283 | 1,621/3,253 |
| S7 | 379 | 57 | 159 | 5/379 | 133/371 |
| S10 | 2,120 | 428 | 957 | 120/2,120 | 1,065/2,105 |

S1 also had 114 break-even exits following a partial profit.

The apparently impressive recovery counts are misleading. On four-hour candles, 120 bars allow twenty days for recovery. They ignore intervening losses and capital usage.

I compared the actual gross exits with one uncapped 24-hour hold on identical market entries. Every difference had a block interval spanning zero. S2 gained just 0.022R under that diagnostic. S5 lost another 0.222R.

There is no compelling evidence for widening stops.

## 3. S2 — how surprising are nine losses?

**Measured in the published backtest.** S2 won 100 of 328 trades. Average winner was +3.229R. Average loser was −1.085R. Its profitability depends on occasional large payouts.

**Computed here.**

| Diagnostic | Result |
|---|---:|
| Historical win rate | 30.49% |
| Nine predetermined independent losses | (228/328)⁹ = **3.79%** |
| Nine-trade historical windows containing only losses | 11/320 = 3.44% |
| Longest historical losing streak, entry order | 16 |
| Simultaneous cross-coin pairs | 82 |
| Both members lost | 47/82 |
| Estimated simultaneous loss correlation | +0.234 |
| Forward entries sharing a timestamp | One pair among nine trades |
| Nine-loss probability with that pair correlated | **4.18%** |
| Assuming that pair is perfectly correlated | 5.45% |
| Resampling 28-day historical blocks, 100,000 draws | 2.05% |

The correlation estimate uses seven independent losses and one correlated pair, holding the historical marginal loss rate fixed. It is approximate. The historical windows overlap, and the block simulation preserves a different mix of simultaneous entries.

**My interpretation.** Roughly one chance in 24 under the pair model. Unpleasant, entirely possible, and nowhere near the requested evidentiary threshold.

The larger concern predates paper trading. The historical monitor already showed seven wins in its final 36 trades, averaging −0.303R. The earlier 2021–23 sample made +0.074R across 166 trades. The subsequent 162 made +0.390R. These swings make constant historical expectancy a questionable assumption.

The [statistical hardening findings](C:/MM/trading-platform/strategy-selector/docs/STAT-HARDENING-FINDINGS.md), lines 99–133, report S2’s four-week p-value of 0.0282 before funding. Across approximately 40 configurations, that is inadequate evidence.

### Is the forward engine different?

**Verified here.** I independently reconstructed the historical signal stream and passed it through the paper resolver.

| Check | S1 | S2 |
|---|---:|---:|
| Historical signals with geometry | 14,057 | 510 |
| Historical trades reproduced exactly | 1,034/1,034 | 328/328 |
| Forward closed trades | 28 | 9 |
| Forward net R | +3.584 | −9.703 |
| Forward funding R | −.449 | −.003 |
| Forward trades first recorded after exit | 27 | 8 |

The historical and forward paths share eligibility, geometry and simulation. Paper additionally charges funding and distinguishes pending, open and closed trades. The frozen-source fingerprint matches. The ledger reports zero drift.

The forward results are simulated historical recomputations. Eight of nine S2 trades were already closed when first logged. This provides no evidence that a sleeping human could have entered them at the assumed price.

The ledger supersedes the older eight-loss figure in the hardening document. The [paper report](C:/MM/trading-platform/strategy-selector/paper/REPORT.md), lines 5–17, records day 116 of 180. The agreed minimum of 20 closed trades also remains unmet for S2.

## 4. S1 — resting limits and adverse selection

**Computed here.** The published fill-rate denominator is misleading.

| Order population | Count |
|---|---:|
| Passive anchors on the permissible side of the stop | 2,576 |
| Touched but refused for insufficient risk | 643 |
| Untouched and already below the risk floor | 389 |
| Orders actually eligible to fill | 1,544 |
| Filled | 1,034 |
| Eligible but missed | 510 |

The reported 53.5% is 1,034 divided by 1,933. Applying the risk floor before waiting gives **67.0%**. The forward ledger’s 28/53 uses the original accounting. The ledger alone cannot establish the corrected forward denominator.

From the first available open through the sixth candle, filled setups moved −0.41% on average. Eligible missed setups rose +4.20%. Passive orders systematically miss escaping prices.

That comparison mechanically conditions on a pullback. It cannot establish adverse performance after execution. The hour following the fill hour averaged +4.3 basis points, with a block interval of −2.7 to +11.0. One basis point is 0.01%.

The strongest S1 concern is the simulator’s treatment of overlapping resting orders.

## 5. Confirmed errors

All paths below are relative to the repository. Reproductions use historical data or synthetic prices.

| Location | Minimal reproduction | Measured consequence |
|---|---|---|
| `tools/run-s1.js:139–157`, `tools/paper/engine.js:95–132` | Rest a buy at 99, then another at 101. Price touches 100. Change a subsequent low from 100 to 98. The earlier accepted 101 trade becomes skipped. | Future fills determine earlier availability. 591 signals were skipped before an existing order filled. One genuinely outstanding order gave 1,002 trades at +.041R, or 987 at +.033R when also blocking the expiry close. |
| `tools/harness/simulator.js:104–108,150–183` | Ether, 22 April 2021, 20:00 Coordinated Universal Time. The 2,470 target occurred before the 2,354.48 entry. | +1.0495R became −1.0345R. Five confirmed premature target credits. Across all 1,034 finer replays, seven returns changed and the mean moved only +.004R. |
| `tools/harness/simulator.js:50,104–106,148–150` | A five-bar wait loops through entry index plus five, inclusive. | Six candles are examined. 43 S1 fills occurred on the sixth. The timeout likewise examines 121 candles. |
| `src/scenarios/s2-geometry.js:23,54–55,79`, `tools/harness/simulator.js:130–132` | A passive order at the broken boundary risks 0.15 average true ranges against a 0.30 minimum. | Of 428 viable setups, 280 touched the limit and failed the floor, 102 missed and 46 were non-passive. The explanation in `docs/S2-FINDINGS.md:65–74` is false. Published market trades are unaffected. |
| `tools/lib/funding.js:97–109`, `simulator.js:169–173,250–251` | Move a settlement from the exit timestamp to two milliseconds later. It disappears. Holding half a position still incurs full funding. | Clock normalization changes settlement inclusion on 3,125 trades. S1 funding changes from −.0217R to approximately −.0186R after both adjustments. |
| `tools/harness/carry.js:45–61` | Funding is +0.10%, then −0.10%. The model collects the first payment and avoids the second despite learning each rate at settlement. | Look-ahead inflates annual S9 performance by approximately 0.74 percentage points after correcting weights. |
| `tools/run-s9.js:47–69`, `tools/rolling-carry.js:52–70` | A settlement belonging solely to Solana receives weight 1 instead of 1/9. Every timestamp is annualized as eight hours. | 75 additional settlements. At 0.50% cost, correcting calendar time and weights reduces +8.13% to +5.26%, before correcting settlement timing. |
| `tools/run-s1.js:304–309` | Inspect the archived S1 cost configuration and the individual trade entry modes. | Configuration says market. All 1,034 trades used limits. Metadata error only. |
| `tools/paper/ledger.js:54–58` | Supply 20 trades averaging +.12R against S2’s +.23R reference. | Code returns GO. Protocol lines 43–56 require the full reference and leave the intermediate band undefined. No current decision is affected. |

## 6. S8 and S9 — separate accounting

**Computed here.** These strategies use annual percentage returns, without stop-based R.

| Strategy and period | Observations | Gross annual | Annual cost | Net annual |
|---|---:|---:|---:|---:|
| S8 weekly, 2021–2026 | 295 rebalances | 21.07% | 5.21% | 15.86% |
| S8 weekly, 2024–2026 | 138 | 13.85% | 5.21% | 8.64% |
| S9 corrected, 2021–2026 | 576 episodes | 10.16% | 5.64% | 4.52% |
| S9 corrected, 2024–2026 | 141 | 3.44% | 2.93% | 0.52% |
| S9 corrected, June 2024–September 2026 | 95 | 1.08% | 2.34% | −1.25% |

S8’s approximately 0.25 full-sample Sharpe falls to 0.19 from 2024. An estimated turnover-based taker and slippage charge totals 6.34% annually. Funding remains unknown for 768 of 1,770 constituent positions. The six-leg book is operationally unattractive for this account.

S9 uses the project’s assumed combined 0.50% round-trip hedge cost. It cannot separate actual fees, slippage, borrowing and basis losses. The corrected latest four overlapping windows at the cheaper 0.25% assumption returned −1.26%, −1.02%, −0.76% and −0.76% annualized.

[Binance’s funding rules](https://www.binance.com/en/support/faq/detail/98488a516eb84e3eb34605683dffd554) require holding the position at settlement. This is an exchange rule, with no performance sample or cost-adjusted study. My correction assumes only settled rates were available to the decision.

## 7. Suspicions checked and remaining uncertainty

| Check | Finding |
|---|---|
| Primary and higher-timeframe look-ahead | `replay.js:123–145` and `htf-align.js:95–126` use closed information. No future candle found. |
| S2 direction indexing | `src/core/detectors.js:47–52` shifts the earlier moving-average endpoint by one candle. Aligning it changed zero of 810 volume-qualified releases and zero published trades. |
| S2 breakout validation | `s2-geometry.js:57–61` checks the stop instead of the boundary. All 45 inside-range geometries failed the later risk floor. Zero affected trades. |
| S5 stale rates | `positioning.js:34–42` reads funding at candle open. 65/345 had newer information by close. Ten would fail the funding threshold or direction check. The intended timestamp remains uncertain. |
| S8 future availability | `xsection.js:81–82` requires a future price before ranking. Potential survivorship error, but all 5,310 historical candidate observations had endpoints. Zero exclusions here. |
| Stop-first pessimism | Even awarding all 45 ambiguous S4 candles to the target improves its mean by only .025R. |
| Price integrity | No missing intervals or duplicate timestamps found in the nine-major directional candle series inspected. |
| Historical selection | The eight finalists exclude discarded configurations. The 252 cross-validation splits reuse known history. They cannot establish independent confirmation. |

I also compared gross one-day directional returns against other matching weekdays, hours, months and coins. None passed the 0.001 threshold. This comparison cannot fully control for volatility, trend or overlapping exposure.

## 8. What the failures have in common

**My judgement.** The reversal strategies generally lose before trading costs. Momentum strategies have positive historical gross returns, but insufficient independent evidence. Short timeframes magnify execution costs. Carry had an identifiable income source, but its measured opportunity contracted.

The most informative future research would examine economically motivated sources of forced trading, independently observable positioning changes, and slower signals that tolerate manual execution. Each deserves a fresh registration, realistic costs and an explicitly causal execution model.

Further score combinations and exit searches on these same candles would mainly increase the number of trials.

**What would prove me wrong?** A frozen strategy demonstrating positive returns after actual account costs on genuinely unseen observations, with contemporaneously timestamped executable orders, independent market episodes and evidence surviving the stated statistical threshold.

The existing evidence cannot establish a permanent regime change, actual passive queue priority, achievable manual fills, point-in-time universe membership or attainable dollar returns on $50.

The paper book should remain unchanged while it collects evidence.

---

**Reproducibility.** All diagnostic scripts, cut counts, sample coverage, unsuccessful checks and sensitivity calculations are retained in the [cut register](./CUTS.md) and its accompanying files in the research folder. No repository files were changed. No sealed prices were used.
