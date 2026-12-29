**There is genuine hourly predictability across cryptocurrencies. Most of it is worth less than the cost of trading it.**  
The strongest lead I found is the predictable change in the displayed 24-hour return when an exceptionally large hourly move drops out.  
A public study reports approximately 28 bp gross per trade on selected liquid contracts in 2025–2026. Its execution assumptions are optimistic.  
I recommend one hourly model that decides which of these events deserve a trade. Use market orders for the official test.  
My forecast is −0.19 bp per calendar day after costs, annual Sharpe −0.17, and **a 1% chance of passing**.

# 1. What has actually been measured?

The evidence below comes from published research and public research repositories. I inspected the implementation of the most relevant studies. I have not independently rerun them on your archive. I exclude results requiring prices from the sealed period.

An information coefficient (IC) measures the correlation between a signal's ranking and subsequent returns. A statistically significant IC can correspond to a very small trading profit.

## Evidence by signal

| Signal | Researcher, sample and universe | Measured result | Costs and limitations |
|---|---|---|---|
| Hourly reversal | [Kitron and Wengrowicz](https://arxiv.org/html/2608.21888v1), January 2025–February 2026, Binance spot | 58% of 169 pairs showed statistically significant hourly reversal after correcting for multiple tests. The effect disappeared by four hours. | Survivor universe. Their BTC/ETH trading calculation at 15 minutes peaked around **1.3 bp/trade**, against a minimum assumed cost of 5 bp. They did not establish hourly profitability. |
| Daily reversal | [ssanin82](https://github.com/ssanin82/dtc-stat-arb/blob/master/docs/signal-test.md), April 2021–20 August 2026, Binance perpetuals, 50 liquid coins | **+2.42 bp/day** from prices, +0.22 from funding. | **−6.64 bp/day net**, Sharpe −1.34. Daily turnover 1.03 times capital. Survivor universe for this test. |
| Daily reversal, independent check | [What Doesn't Work](https://whatdoesntwork.com/research/one-day-crypto-mean-reversion/), January 2022–18 August 2026, nine large coins | **−1.12 bp/trade** following the opposite of yesterday's direction. | −11.12 after 10 bp costs. Final quarter −24.45 net. Fixed survivors. |
| Price continuation | [Dima](https://dimaquant.substack.com/p/do-breakouts-work-in-crypto-research), 2021–2025, historical top 40 Binance perpetuals, retired coins included | A new 20-day closing high preceded **+27.2 bp** the next day, 15.4 bp above the universe. New lows underperformed by 11.7 bp. | Gross event averages. Upside continuation was stronger in 2021 and 2024, weaker in 2025. The profitable longer-holding portfolios exceed the requested horizon. |
| Bitcoin leading smaller coins | [Kurihara and Matsumoto](https://link.springer.com/article/10.1007/s10690-026-09589-z), four selected periods between February 2024 and March 2025, five small coins plus BTC, ETH and LTC | BTC's previous minute improved forecasts. Most of the direct effect was already negligible at two to three minutes. | Their trading simulation charged 2 bp per transaction. Selected coins and regimes. Little support for an hourly lead. |
| Bitcoin lead at 12 hours | [TDZNBEER](https://github.com/TDZNBEER/crypto-backtest-lab/blob/main/LEADLAG_FINDINGS.md), research dated 3 July 2026, 17 surviving altcoins on Binance.US | Contemporaneous correlation +0.648. Next-bar correlation −0.007. Following large BTC moves earned **−8.3 bp/trade** in development and **−13.9 bp** in the held-out observations. | Includes 12 bp round trip. The [implementation](https://github.com/TDZNBEER/crypto-backtest-lab/blob/main/run_leadlag.py) uses a full-sample threshold and pools trades by coin, so the holdout is not properly chronological. Low evidential weight. |
| Taker flow | [Kim and Hansen](https://arxiv.org/html/2607.09426v1), January 2021–October 2024, six large Binance perpetuals | Imbalance during the first ten seconds of each quarter hour predicted returns at 4–12 hours. Their estimated eight-hour interquartile effects were **5.9, 9.8 and 3.1 bp** for lagged flow, public information and residual flow respectively. | These are regression effects, not trading profits. Full-sample estimates. Ordinary flow was much less predictive. A separate ten-second strategy earned only 0.5 bp gross. |
| Hour of day | [Backtestd](https://backtestd.com/en/concepts/best-time-of-day-bitcoin-tested/), Binance spot, August 2017–July 2025, 19 selected coins | BTC's 22:00–23:00 UTC return averaged **4.7 bp** in the earlier period and **4.9 bp** in the later period. | Best hour identified retrospectively. Their four-hour evening strategy lost 80% after costs in the later period. |
| Machine learning | [IliassSjm, HEC Paris project](https://github.com/IliassSjm/crypto-perps-alpha), 411 cumulative perpetual instruments, February–July 2024 validation | Two-hour target. Ensemble gross Sharpe fell from 6.90 to 0.67 after an hour's execution delay. | Best reported variant broke even around **1.2 bp per side**. Delisting accounting insufficiently documented. |
| Machine learning | [Azka Fayez Junior](https://www.researchgate.net/publication/410958748_Failure_of_Cross-Sectional_Alpha_Screening_on_Cryptocurrency_Perpetual_Futures_A_Quantitative_Post-Mortem_Using_OHLCV_and_Funding_Rate_Signals), July 2022–April 2026, ten Binance perpetuals | Eight-hour boosted ranker IC +0.0243, t = 3.55. | Net Sharpe −2.91. Abstract only. Fixed large-coin universe. |

## Funding, positioning and open interest

The most relevant single public investigation is [OctopusTakopi's funding study](https://github.com/OctopusTakopi/funding-rate-alpha). Its main Binance panel covers April 2020–29 June 2026, with 671 eligible contracts across time, including delisted ones.

There are important qualifications. The [panel construction](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/scripts/build_panel.py#L95) stops a day before each contract's final available observation. The analysis also clips some extreme future returns. These choices can remove precisely the losses that matter most.

| Finding | Reported measurement | Interpretation |
|---|---|---|
| Funding predicting price | Long highest funding, short lowest, one-hour hold starting at 00:00 UTC. **+4.50 bp in 2024, +8.81 in 2025, +16.71 in 2026 through June.** Earlier years approximately zero. [Results](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/results/predictability.txt) | The recent effect is continuation. The pooled 2024–26 gross result of 8.6 bp becomes **−7.4 to −15.4 bp** at your market-order costs. Execution at the settlement boundary and clipped returns favour the study. |
| Settlement harvesting | Across 1.73 million settlements, enter one hour before and leave one hour after, choosing direction from the previous payment. At an 8 bp minimum previous rate, funding contributed +21.90 bp, price −24.74 bp. [Results](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/results/settlement_capture.txt) | **−10.84 bp per settlement basket** including their 8 bp trading bill. Your costs imply −18.84 to −26.84 bp. |
| Open interest | January 2021–June 2026, 313 symbols. Rising 24-hour dollar open interest predicted weaker returns, IC −0.0216. Within high-funding coins, the apparent 28.2 bp difference between rising and falling OI shrank to **7.02 bp/day**, t = 0.35, comparing the same dates. [Results](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/results/oi_interaction.txt) | Most of the independent relationship disappeared after controlling for recent returns. Dollar OI mechanically incorporates price. |
| Long/short positioning | September 2020–June 2026, 409 contracts with observations. Daily decile portfolio earned +1.15 bp price, +4.51 funding, −1.51 costs, **+4.15 bp/day net**, Sharpe 0.82. [Results](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/results/positioning.txt) | Slow turnover helped. Repricing its reported 18.9% daily replacement at your rates leaves approximately **+1.1 to +2.6 bp/day**, before correcting the other biases. |
| Ordinary taker ratio | Same positioning sample. Next-day IC −0.0039, t = −1.77. [Results](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/results/positioning.txt) | Weak evidence for standalone prediction. |
| Settlement clock | Funding's next-hour IC at 00:00, 08:00 and 16:00 UTC was respectively +0.0189, +0.0050 and −0.0004. [Hourly analysis](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/results/mechanism.txt) | The three settlement hours behave differently. A universal settlement effect is doubtful. |

**A material discrepancy in the positioning study:** Its narrative describes top-trader accounts. The [parser](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/scripts/parse_metrics.py#L79) and [fallback](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/scripts/positioning.py#L72) point to the summed top-trader ratio, which measures positions according to the [archive field definitions](https://huggingface.co/datasets/Mindbyte-89/btcusdt_perp_metrics_5m_09_2020_to_04_2026). Its [portfolio code](https://github.com/OctopusTakopi/funding-rate-alpha/blob/main/scripts/factors.py#L155) shorts the highest ratios. I would not attribute the reported profit to following top accounts. I found no comparably convincing net result for the global account-count ratio.

Your premium result also has independent support. [Dima's 2023–2025 investigation](https://en.rattibha.com/thread/2103529064480804907), including retired contracts, found cheap-minus-expensive funding spreads of 10.7 and 19.4 bp over one and three days before costs. The three-day spread turned negative in 2025. His simple daily portfolio's Sharpe fell from 0.55 gross to −0.47 net.

## The exception worth investigating

[OctopusTakopi's separate 24-hour study](https://github.com/OctopusTakopi/24h-rollout-effect) covers 788 Binance perpetuals, including delisted contracts, from January 2020 through 22 July 2026.

Consider a coin that rose 15% during an hour yesterday. When that hour leaves the rolling 24-hour window, the exchange's displayed daily return falls mechanically. Traders reacting to the displayed number could create predictable selling.

The study shorts when yesterday's departing candle was the greatest positive hourly return among the previous 24. It buys on the corresponding negative extreme.

| Measurement | Reported result |
|---|---:|
| All signals, July 2022–July 2026 | 991,147 trades |
| Mean gross return, one-hour hold | +3.66 bp |
| After 10 bp fees | −6.34 bp |
| Mean gross return, 24-hour hold | −7.3 bp |
| Mean gross in 2021 / 2024 / 2025 / partial 2026 | +10.7 / +3.9 / +4.2 / +2.1 bp |
| Selected liquid, large-move rule, 2025 | +23.8 bp after 4 bp fees |
| Same rule, partial 2026 | +24.2 bp after 4 bp fees |

The selected rule required a departing move of at least 10% and mean hourly quote volume of $10 million over the previous day. That is **$240 million daily**. I verified both the [volume calculation](https://github.com/OctopusTakopi/24h-rollout-effect/blob/main/scripts/build_trades.py#L46) and [selection procedure](https://github.com/OctopusTakopi/24h-rollout-effect/blob/main/scripts/walkforward.py).

My calculation gives **11.8 and 12.2 bp** after your liquid-market costs, before funding and execution delay.

There are serious reservations. The selection statistic changed after an earlier version failed. The study assumed next-candle opening prices with maker fees. Funding was measured only for a separate 2026 subset. Its extreme shorts included losses approaching 50%.

Still, this has a specific mechanism, an exact forecast horizon and a measurable placebo. That makes it a better candidate than another unrestricted search across hundreds of indicators.

# 2. Can passive execution rescue small edges?

Yes, passive execution can be tested approximately. Aggregated trades are substantially better evidence than minute candles. Neither reveals your historical queue position or whether the exchange would have accepted a post-only order.

### Conservative simulation rule

For a signal computed at UTC hour \(t\):

1. Fix the limit at five basis points below the last completed close for a buy, above for a sell. Round away from the market using the historical tick size.
2. Allow one minute for submission. Reject the order if price touched or crossed the limit during that minute.
3. Rest from \(t+1\) through \(t+4\) minutes, excluding the endpoint.
4. For a buy, require seller-initiated trades at least one tick below the limit. For a sell, require buyer-initiated trades one tick above. Require cumulative qualifying quantity at least as large as the order.
5. Fill at the limit, never at the better through-price. Charge 2 bp. Cancel remaining orders at expiry. No chasing.
6. Exit with a market order at \(t+62\) minutes. Include funding actually incurred. Count missed opportunities as zero in portfolio returns.

The [Binance archive specification](https://github.com/binance/binance-public-data) documents the aggressor flag and trade quantities.

With minute bars alone, require a low strictly through a buy limit or a high strictly through a sell limit by one tick. Call this a sensitivity estimate. It cannot establish aggressor direction, quantity through the price or queue priority.

A strict fill rule can still introduce favourable selection. Report the returns of missed signals alongside filled signals.

### How expensive is adverse selection?

[Albers, Cucuringu, Howison and Shestopaloff](https://arxiv.org/html/2502.18625v1) submitted 232,897 real minimum-sized Binance BTC perpetual maker orders during 12–19 February 2024. They obtained 127,051 fills.

In one favourable book configuration, the average one-second return after filling was −0.058 bp near the front of the queue and −0.775 bp near the back. Another configuration gave −0.296 and −1.157 bp. Their overall short-term estimate was approximately −0.8 bp before rebates.

An independent [FastMM order-book replay](https://ziy.bio/FastMM/how-to/backtesting/binance-public-data/) using 27 March 2024 BTC perpetual data reported 12,529 simulated fills, averaging −0.66 bp at one second and −0.85 bp at ten seconds.

These are BTC measurements. I would expect worse selection during violent small-coin moves. Its size requires measurement.

| Execution | Minimum round-trip bill | Remaining from 5–10 bp gross |
|---|---:|---:|
| Two liquid market orders | 16 bp | −11 to −6 |
| Passive entry, liquid market exit | 10 bp | −5 to 0 |
| Passive entry, smaller-coin market exit | 14 bp | −9 to −4 |
| Both passive, both filled | 4 bp | +1 to +6 |

The last row can work in principle. It needs profitable conditional returns, reliable fills on both sides and inexpensive emergency exits.

Do not subtract average adverse selection again when the actual simulated entry-to-exit return already captures it.

# 3. One design ready to lock

## Hypothesis

The largest departing hourly candles cause a predictable one-hour displacement. Recent price behaviour, flow, premium and liquidity identify the events where that displacement exceeds trading costs.

**Horizon and interval:** One hour, evaluated hourly. The age-specific evidence and disappearance of the effect at longer holds determine this choice.

### Universe and timing

- Every historical Binance USDT cryptocurrency perpetual, including delisted contracts. Exclude stablecoin bases and non-crypto instruments.
- At least 30 days since listing. Require 24 consecutive completed hourly candles, positive volume in each, and $24 million trailing daily quote volume.
- Use historical trading restrictions. No new positions during a known reduce-only period.
- Decision at each exact UTC hour \(t\). Enter at the first traded price of minute \(t+2\). Exit at the corresponding minute one hour later.
- Charge 8 bp per side when trailing daily quote volume exceeds $100 million, otherwise 12. Determine the tier at entry and use it for both sides. Charge actual traded notionals.

### Events and inputs

Index completed candles backwards. Candle 1 is the most recent, candle 24 began exactly 24 hours ago.

Let \(r_j=C_j/O_j-1\), \(V_j\) be quote volume, \(B_j\) taker-buy quote volume, \(N_j\) trade count and \(P_j\) premium close.

Define:

\[
 R_k=C_1/O_k-1,\quad Q=\sum_{j=1}^{24}V_j,\quad
 I_k=2\frac{\sum_{j=1}^{k} B_j}{\sum_{j=1}^{k}V_j}-1.
\]

Require \(a=|r_{24}|\geq0.05\). If \(r_{24}\) is the largest positive return, set \(s=-1\). If it is the most negative return, set \(s=+1\). Otherwise there is no candidate.

Let \(f\) be the last funding rate published strictly before \(t\), and \(h\) the UTC decision hour. Set \(G=1\) when \(h+1\) is divisible by eight, otherwise zero.

| Inputs | Exact formulas |
|---|---|
| 1–5. Departing move | \(s,\ a,\ \max(a-0.10,0),\ sa,\ a-\max_{1\leq j<24}(-sr_j)\) |
| 6–10. Recent prices | \(sR_1,\ sR_4,\ sR_{23},\ sR^{BTC}_1,\ \sqrt{\sum_{j=1}^{23}r_j^2}\) |
| 11–13. Aggressive trading | \(sI_1,\ sI_4,\ s(2B_{24}/V_{24}-1)\) |
| 14–16. Liquidity | \(\log Q,\ \log(24V_1/Q),\ \log[(1+N_1)/(1+N_{24})]\) |
| 17–20. Positioning | \(sP_1,\ s(P_1-P_4),\ sf,\ sfG\) |
| 21–22. Clock | \(s\sin(2\pi h/24),\ s\cos(2\pi h/24)\) |

Use zero for missing premium or historical funding inputs. Require valid price and volume inputs. Leave open-interest and position-ratio downloads out of the official model. Their uneven historical coverage and weak incremental evidence do not justify the additional complexity.

### Target and training

Predict the signed return in basis points, including funding but before execution costs.

\[
 y=10^4s\left[\frac{X}{E}-1-\sum_{E_{\rm time}<u\le X_{\rm time}}
 f_u\frac{M_u}{E}\right]
\]

Here \(E,X\) are entry and exit prices. \(M_u\) is the settlement mark price. Use the corresponding hourly close preceding settlement when the historical mark is unavailable, and flag those substitutions.

- Train on every eligible event, including candidates the portfolio would reject.
- Expanding training history from September 2019. Refit on the first UTC day of each month using only outcomes completed before that month.
- Standardize each input using training means and standard deviations. Replace constant standardized columns with zero. Clip standardized inputs to ±5.
- Fit one ridge regression minimizing mean squared error plus \(0.1\sum\beta_j^2\), excluding the intercept from the penalty.
- No target clipping. No feature selection, tree comparison or parameter tuning. Remain in cash until 500 training events exist.

This fits comfortably on the stated computer. Generate candidate events from hourly data first. Only the event windows require minute-level execution data.

### Portfolio and benchmark

For each candidate, calculate:

\[
 \text{estimated surplus}=\hat y-2c-4
\]

where \(c\) is the one-way market cost. The additional 4 bp is a fixed forecasting-error allowance.

Trade only positive surpluses. Take the five highest per hour, breaking ties alphabetically. Allocate 2% of current equity to each. Leave unused capital idle. Maximum new gross exposure is 10%. No leverage, stops, discretionary exits or overlapping positions in one coin.

Assume the account is large enough for these orders to meet minimum sizes. Check historical order restrictions before treating results as executable.

The **benchmark** trades both directions without regression whenever the departing move reaches 10% and daily volume reaches $240 million. Same execution, sizing and limits. Rank excess candidates by absolute departing return.

Use exchange settlement for forced closures, including fees. An unresolved missing exit invalidates the affected test until reconciled. Never erase the trade.

### Official statistical decision

Period A is January 2021–December 2023. Period B is January 2024–31 August 2026. Close each period flat. Include every calendar day, including cash days.

Primary measure is daily net portfolio return. Annualize Sharpe with \(\sqrt{365}\). Test both the portfolio against cash and its paired daily difference against the benchmark.

Use 99,999 circular moving-block bootstrap samples, 14 calendar days per block, separately within each period. Centre returns under the null of zero mean. Preserve the two periods' lengths when combining them.

Require all of the following:

- Positive net mean in A.
- One-sided combined \(p<0.05/22\) against cash and against the benchmark.
- One-sided B \(p<0.01\) against both.

Report gross price profit, funding, fees, slippage, turnover, drawdown, trade count and profit by year, direction and liquidity tier.

The published research already examined much of B. Consequently this is a locked historical replication with a new model. Its significance deserves less confidence than a genuinely untouched future test.

# 4. Honest expectations

These are my assumptions and calculations, not backtest results.

| Quantity | Central assumption for 2024–August 2026 |
|---|---:|
| Accepted trades per day | 4 |
| Total trades over 974 days | 3,896 |
| Mean gross price return per trade | +19 bp |
| Funding per trade | −3 bp |
| Market execution, assuming 70% liquid trades | −18.4 bp |
| Net per trade | −2.4 bp |
| Gross price return on account per day | +1.52 bp |
| Including funding, before trading costs | +1.28 bp |
| **Net per calendar day** | **−0.19 bp** |
| Assumed daily account volatility | 22 bp |
| **Annual Sharpe** | **−0.17** |

I discount the published selected gross result for execution delay, selection bias and the broader eligibility rule. Trade frequency and volatility are particularly uncertain.

At these exposure and volatility assumptions, a Sharpe of 1.5 requires approximately **43 bp gross per trade**. That is considerably more than the strongest comparable published result.

**My probability of passing is 1%.** This is subjective. Thousands of trades help estimate the average trade. They do not create thousands of independent market regimes.

A better use of the week would be to measure attainable execution on this specific event family. Download aggregated trades around qualifying events, replay delayed market and passive entries, and measure conditional returns, missed opportunities and adverse selection. Preserve the official test specification.

If the large-event edge disappears after realistic execution, I would spend no further research week searching these same bars for generic predictive models.

# 5. The three most likely ways this fools us

| Failure | Mandatory check |
|---|---|
| **1. Trading a price we could never obtain.** The first minute contains the profit, or simulated makers receive favourable fills unavailable in practice. | Reconstruct one event end to end before scaling. Compare candle-open, two-minute delayed and five-minute delayed results. Replay a sample with aggregated trades. Keep the two-minute result official. |
| **2. Hidden survival and catastrophic short losses.** Missing terminal candles, changing contract units and disappearing instruments remove the worst outcomes. | Reconcile every eligible contract's final 48 hours. Audit forced settlements and symbol migrations. Publish the worst 20 trades, untrimmed results and maximum intratrade adverse moves. |
| **3. Mistaking shared market shocks or researcher selection for independent evidence.** A handful of extraordinary dates creates thousands of correlated observations. | Bootstrap whole calendar blocks. Compare the same rule at candle ages 20–23 as diagnostic placebos. Report results excluding each best month individually, and exposure to BTC. Never promote a placebo or alternative specification after seeing B. |

The decisive question is whether the unusually large, predictable change in a widely watched statistic produces enough subsequent buying or selling to pay for execution. That is narrow enough to test honestly, and strong enough to justify one final investigation.