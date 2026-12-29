**Round 2 — I would shortlist four theories and initially spend one test.**  
The best chance of making money is medium-term reversal among volatile altcoins, at 45%.  
The best first experiment is next-day reversal after unusually quiet trading, because it offers more observations.  
None has convincing independent evidence of profitability at retail costs since 2024.  
The biggest obstacle is statistical power. Even a genuine small edge will probably fail the acceptance test.

## 1. Ranking

These are subjective probabilities that the specified account finishes profitable over the accessible period beginning January 2024. Passing the statistical requirement is substantially less likely.

| Rank | Theory | Probability profitable | Main attraction | Main weakness |
|---|---|---:|---|---|
| 1 | Eight-week reversal among volatile altcoins | **45%** | Recent published research with substantial gross returns | Few independent market cycles |
| 2 | Next-day reversal after unusually low volume | **40%** | Strong economic mechanism and daily observations | Original effect concentrated in smaller, older spot markets |
| 3 | Follow the positioning of large accounts | **35%** | Direct perpetual-futures evidence and low turnover | Thin margin after realistic costs |
| 4 | Follow persistent quarter-hour trading pressure | **25%** | Distinct information available in aggregated trades | Individual signals are too weak to trade |

I would reserve the other four potential tests. Adding marginal candidates makes the hurdle harder for subsequent discoveries.

## 2. Common rules for all four tests

These are proposed specifications. I have not run the platform's backtests.

### Universe and execution

- Use Binance USDT-margined cryptocurrency perpetuals trading on each decision date. Include subsequently delisted contracts. Exclude stablecoins, commodity and equity contracts, and pre-market contracts. Treat relistings as new contracts.
- Require 90 completed UTC days of history and average daily quote volume of at least $5 million over those days. Require complete signal inputs. Break ranking ties alphabetically.
- Start each evaluation period with $50. Use cross margin, no borrowing, and six position slots of 14% of account equity each. Maximum target gross exposure is 84%. Leave unused slots in cash.
- Size using the latest available mark price. Round quantity down to the permitted increment. Exclude candidates whose target order fails the prevailing minimum. If fewer than six eligible names remain for a six-name portfolio, stay flat.
- Net changes in holdings. Retain the current quantity when a same-direction adjustment is below the minimum order size. Always allow complete exits where exchange rules permit.
- Execute using the first traded price at or after the specified execution time, plus adverse execution costs. Charge **8 bp per side** when trailing average daily volume is at least $100 million, otherwise **12 bp per side**. These include the 5 bp taker fee. They are conservative assumptions, not measured historical spreads.
- Apply every actual funding settlement while holding the position, using signed position quantity × settlement mark × funding rate. Positive funding is an expense for longs. Use actual intervals, including changes to hourly funding. [Binance funding rules](https://www.binance.com/en/support/faq/detail/360033525031)
- Simulate liquidation and exchange-mandated settlement. Never remove a losing position because it disappears from the archive. Require a verified settlement value for such cases. [Example delisting notice](https://www.binance.com/en/support/announcement/detail/cfe97d52a8c840d3ba631835b637e9e7)

**An important $50-account limitation.** Binance introduced a [$5 minimum](https://www.binance.com/en/support/announcement/detail/1d762daf60dd417f9d8a05d44b06a25c), subsequently raised to [$20 for several altcoins](https://www.binance.com/en/support/announcement/detail/47fcf9ed148e485c8f467f9c867c0a35), among other changes. A Binance repository contributor [confirms that historical order-filter snapshots are not archived](https://github.com/binance/binance-public-data/issues/539).

For the research simulation, apply documented changes, otherwise assume $5 minimum and infer quantity increments from the greatest common divisor of the previous day's aggregated trade quantities. Flag inferred filters. A passing result still needs execution verification. Today's contract specifications cannot establish historical eligibility.

### Evaluation and statistical power

Use January 2022–December 2023 and January 2024–September 3, 2026. Choosing 2022 provides reasonably broad coverage of positioning data. End all positions before the crypto seal.

The single primary measure is **mean net log account return per holding period**, including idle periods. Combine both periods for inference using the existing multiple-testing requirement. Use Newey–West errors with 28 daily lags or eight weekly lags. Require positive net performance in the recent period separately.

I assume 30 accumulated tests for the planning calculation because the actual counter was not supplied. At two-sided significance of 0.05/30 and 80% power, the approximate minimum detectable mean is:

\[
\text{Minimum detectable mean}\approx
3.99\,\sigma/\sqrt{N_{\rm effective}}
\]

This follows the [standard sample-size calculation](https://itl.nist.gov/div898/handbook/prc/section2/prc222.htm). Use the actual test counter when evaluating.

| Theory | Raw opportunities, combined / recent | Estimated independent observations, combined / recent | Assumed account volatility per period | Detectable net mean, combined / recent |
|---|---:|---:|---:|---:|
| Eight-week reversal | 242 / 139 weeks | 121 / 70 | 450 bp weekly | 163 / 215 bp weekly |
| Quiet-volume reversal | 1,705 / 976 days | 853 / 488 | 150 bp daily | 20 / 27 bp daily |
| Large accounts | 1,705 / 976 days | 426 / 244 | 150 bp daily | 29 / 38 bp daily |
| Quarter-hour pressure | 1,705 / 976 days | 853 / 488 | 75 bp daily | 10 / 14 bp daily |

These are **planning estimates**, not observed volatility or measured effective sample sizes. I discount observations for serial dependence, especially persistent positions. Recalculate using actual account returns. Six correlated coins on one day do not provide six independent experiments.

For every cheap rejection check below, use the earlier period only. Count any return-based screen in the research ledger. Do not rescue rejected theories by changing parameters.

## 3. The four theories

### 1. Eight-week reversal among volatile altcoins — 45%

**Who loses and why.** Buyers extrapolate recent rallies. Token foundations and early holders can sell into that demand, often much faster than public companies can issue new equity. Disappointed buyers then unwind.

**Evidence.** Kiefer and Nowotny studied Binance spot tokens from January 2021 through March 2026. Their [original abstract](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6703498) reports 39.6% annualized return and Sharpe 0.96 for an eight-week reversal portfolio.

Their [revised abstract](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6703978) reports Sharpe ratios of 1.19–1.35 among volatile tokens and 1.38 excluding the largest tokens, with delisting accounting. The [authors' research summary](https://patrickkiefer.substack.com/p/the-cryptocurrency-reversal-cycle) reports 64.4% annualized and Sharpe 1.08 for the volatile subset after 25 bp round-trip costs.

I reviewed the abstracts and authors' summary. These results cover spot portfolios. They do not establish the funding costs of implementing the shorts on perpetuals.

**Overlap and durability.** Almost the entire recent evaluation period overlaps the study. The paper appeared in May 2026. There is insufficient independent post-publication evidence. The authors also investigated several formation horizons and universes.

**Locked rule.**

1. Every Monday at 00:00 UTC, select the 70 eligible contracts with greatest trailing 90-day quote volume that have matching Binance USDT spot markets and 14 completed weeks of spot history. Require all 70.
2. Calculate the standard deviation of the 13 weekly spot returns ending seven days before the decision. Retain the 35 most volatile.
3. Rank these by spot closing price seven days ago divided by spot closing price 63 days ago, minus one.
4. Buy the three lowest-ranked perpetuals and short the three highest. Execute Monday at 00:05 UTC. Rebalance the following Monday at 00:05.
5. Use the common weights, costs, funding and account rules. Score weekly net log returns.

**Cheap rejection.** Calculate the earlier period's weekly price returns plus actual funding, before transaction costs. Stop if the mean is nonpositive.

**Why only 45%.** The published effect is large enough to investigate. However, the small account produces a much more concentrated portfolio than the paper. A single short squeeze can erase months of gains. Even the reported Sharpe is unlikely to clear this platform's statistical hurdle.

---

### 2. Next-day reversal after unusually low volume — 40%

**Who loses and why.** An impatient seller moves a thin market down to obtain immediate execution. Buyers willing to hold inventory earn compensation when ordinary trading resumes. A quiet sell-off is less likely to contain important news than a heavily traded one.

**Evidence.** Bianchi, Babiak and Dickerson studied cryptocurrency pairs across centralized exchanges from March 2017 to March 2022. Their [published study](https://www.sciencedirect.com/science/article/abs/pii/S0378426622001418) reports equal-weighted daily loser-minus-winner returns of **1.26% in low-volume portfolios versus 0.54% in high-volume portfolios**.

The corresponding value-weighted figures were 0.65% and −0.19%. Their [working-paper text, sections 2.2 and 3](https://www.readkong.com/page/413-trading-volume-and-liquidity-provision-in-4383369) describes cost allowances of 30 bp on longs and 40 bp on shorts. Equal-weighted results remained encouraging, although value-weighted results weakened considerably. Its discussion also notes flattening performance after early 2021.

An [independent 3,600-coin study](https://www.sciencedirect.com/science/article/pii/S1057521921002349) found daily reversal largely absent among the largest 2% of coins.

**Overlap and durability.** The original evidence barely overlaps the proposed evaluation. That gives this experiment an unusually useful opportunity to establish persistence after publication. I found no convincing modern perpetual-futures replication of the specific volume-conditioned rule.

**Locked rule.**

1. At 00:00 UTC daily, require at least 60 eligible contracts. Calculate each contract's preceding 24-hour perpetual return.
2. Calculate abnormal volume using completed UTC days:

\[
V_i=\frac{\log(Q_{i,-1}/\operatorname{mean}(Q_{i,-31:-2}))}
{\operatorname{sd}(\log Q_{i,-31:-2})}
\]

Here \(Q\) is daily USDT quote volume. Exclude zero denominators.

3. Divide contracts into return thirds. Within the lowest-return third, buy the three names with lowest \(V_i\). Within the highest-return third, short the three names with lowest \(V_i\).
4. Enter at 00:05 UTC and rebalance exactly 24 hours later. Apply common account rules. Score daily net log returns.

**My calculation.** If the historical 126 bp spread transferred unchanged, 42% exposure per side would contribute approximately 53 bp to daily account returns. Replacing every position at 24 bp round-trip costs approximately 20 bp of equity. That leaves 33 bp before funding and compounding effects.

This is an illustrative calculation. It is not my forecast. Roughly three-quarters of the original spread would need to survive to meet the combined detection threshold under these assumptions.

**Cheap rejection.** Compare the earlier period's actual next-day spread after funding against its turnover-weighted execution bill. Stop if the spread cannot cover that bill.

**Why only 40%.** Much of the historical premium may have come from stale spot prices, fragmented exchanges and coins that would never pass the perpetual liquidity filter. The largest-coin failure is consistent with the previous nine-coin experience.

---

### 3. Follow large-account positioning — 35%

**Who loses and why.** Smaller traders may react to public price moves after better-capitalized participants have accumulated positions. The latter can tolerate temporary adverse moves and distribute positions slowly.

**Evidence.** The most directly relevant source I found is an open practitioner study, [Funding Rates as a Cross-Sectional Factor in Perpetual Futures, sections 2 and 11](https://github.com/OctopusTakopi/funding-rate-alpha). Its archive covers 2020 through mid-2026, including delisted contracts. Positioning data was available for 409 contracts, covering 65% of eligible contract-days.

It reports a daily rank correlation of +0.013 between top-account positioning and subsequent returns, with a t-statistic of 4.7. The relationship remained after controlling for previous returns and open-interest changes. Its daily decile portfolio earned **4.2 bp per day after 4 bp one-way costs**, Sharpe 0.82, with 19% turnover per side.

This is a public research report, without independent verification. It clips extreme individual returns and assumes execution at decision-time prices.

[Binance's definition](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data) selects the highest 20% of accounts by margin balance. It makes no claim that these accounts are consistently profitable.

**My calculation.** At unchanged turnover, raising one-way costs from 4 to 12 bp consumes another \(2×0.19×8=3.04\) bp daily per unit of gross exposure. That leaves roughly 1.16 bp before additional execution differences.

**Overlap and durability.** Substantial overlap with 2024–26. The report gives no convincing separate recent result for this particular portfolio. No independent post-publication evidence found.

**Locked rule.**

1. At 00:00 UTC daily, take the 23:45 UTC snapshot of the top-trader **account** long/short ratio. Exclude missing or nonpositive values. Require 60 eligible contracts.
2. Rank by the logarithm of this ratio. Buy the three highest and short the three lowest.
3. Execute at 00:05 UTC. Rebalance every 24 hours. Retain unchanged holdings under the common execution rules.
4. Score daily net log returns.

**Cheap rejection.** Measure turnover using rankings alone. If the average modeled daily trading bill exceeds 5.72 bp per unit of gross exposure, stop. That already consumes the source's implied pre-fee return under its reported turnover.

**Why only 35%.** The published edge is small. Large accounts include hedgers, and narrowing a diversified decile to three contracts per side increases concentration and potentially turnover.

---

### 4. Persistent quarter-hour trading pressure — 25%

**Who loses and why.** Execution algorithms synchronize orders at standard clock boundaries. Traders on the opposite side can underestimate how much of a larger order remains to be executed.

**Evidence.** Kim and Hansen's [The Quarter-Hour Effect](https://arxiv.org/abs/2607.09426), July 2026, examines Binance aggregated trades for BTC, ETH, XRP, SOL, DOGE and ADA from January 2021 through October 2024.

Their section 6 and appendix Table A.6 report estimated 12-hour predictive slopes of 5.10–11.34 bp per unit of normalized first-ten-second order imbalance. These are gross regression coefficients. Their separate ten-second directional trading forecast earned only about **0.5 bp gross per trade**.

The paper finds that the longer-horizon relationship survives excluding funding-settlement openings. It does not demonstrate profitability for the aggregation rule below.

**Overlap and durability.** Ten months of 2024 overlap. Most of the recent window falls outside the paper's sample. The publication is too recent to establish durability.

**Locked rule.**

1. At 00:00 and 12:00 UTC, select the six eligible contracts with highest trailing 90-day volume. Require each to exceed $100 million daily.
2. Examine the previous 16 completed quarter-hour boundaries, excluding the current boundary. For each, use aggregated trades from its first ten seconds.
3. Calculate \((B-S)/(B+S)\), where \(B\) and \(S\) are buyer- and seller-initiated base quantities. Require all 16 observations.
4. Buy a contract if at least 12 observations are positive. Short it if at least 12 are negative. Otherwise remain flat.
5. Execute five minutes after the decision. Reassess after 12 hours. Each active contract receives one 14% slot. Combine both sessions into the daily account return.

**My calculation.** Independent, equally likely signs would trigger approximately 7.7% of contract decisions, or about 900 position signals in the recent window. Actual clustering could differ substantially.

**Cheap rejection.** Process 2022 first. Stop if the average signed 12-hour price move following qualifying signals fails to cover even the 10 bp round-trip taker fees.

**Why only 25%.** The persistence filter is my hypothesis. The paper establishes predictability at individual boundaries, and aggregating those observations may simply repeat the same weak information. Aggregated-trade processing also makes this the most expensive experiment computationally.

## 4. Popular ideas I would skip

| Idea | Reason to skip |
|---|---|
| Ordinary cross-sectional crypto momentum | Han, Kang and Ryu find almost no cross-sectional momentum evidence under realistic margin and trading assumptions. Some apparently significant portfolios lose money through their realized price paths. [Published abstract](https://academic.oup.com/raps/advance-article-abstract/doi/10.1093/rapstu/raag011/8914819) |
| Wide-universe funding carry | The [open perpetual study, section 12](https://github.com/OctopusTakopi/funding-rate-alpha) reports 8.9 bp daily at 4 bp one-way costs for its standardized funding strategy. Excluding 2020–21 leaves 3.7 bp daily and t=1.63. It lost 38% in 2024. The sample overlaps ours. |
| Enter immediately before funding and leave afterward | The [same study, section 14](https://github.com/OctopusTakopi/funding-rate-alpha) tested 1.73 million settlements. Its executable prior-rate signals lost 9.6–23.7 bp per event after modeled fees. Price adjustments consumed the payment. |
| Open-interest change as a standalone crowding signal | Controlling for recent returns reduced the reported relationship from −0.024 to −0.005, t=−1.9. [Section 11](https://github.com/OctopusTakopi/funding-rate-alpha). It adds little independent information. |
| Short every new listing | [Empirica's seven-year listing review](https://empirica.io/blog/the-binance-effect-a-7-year-analysis-for-token-founders/) shows substantial longer-term relative weakness, but its 2024 first-month return was only −1.76%. Spot underperformance does not establish profitable perpetual shorts through funding and squeezes. |
| Automatically buy liquidation crashes | The [October 2025 cascade study, abstract](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6579278) documents exceptional execution dislocations and an intraminute spread reaching 6.79%. A spectacular rebound in one common crash provides very few independent events. |
| Simple weekend or weekday rules | [Revisiting seasonality in cryptocurrencies](https://ideas.repec.org/a/eee/finlet/v64y2024ics1544612324004598.html) finds that the Bitcoin Monday premium disappeared after 2015. Lower weekend activity is more reliable than directional returns. |
| Conventional large-stock earnings drift | [Rest in Peace Post-Earnings Announcement Drift, abstract](https://ideas.repec.org/p/osf/socarx/z7k3p.html) reports disappearance among large stocks since 2006. The available tradable stocks are particularly unfavorable for this version. |
| Mechanical leveraged-ETF closing flows | A [2006–14 US equity study](https://ideas.repec.org/a/eee/finmar/v41y2018icp36-56.html) finds that investor flows substantially offset theoretical rebalancing demand. The estimated late-day price impact becomes economically insignificant. |
| Stock-perpetual weekend gaps and overnight convergence | Binance's [traditional-market contract history](https://www.binance.com/en/learn/binance-futures-tradfi-perpetual-contracts) begins in January 2026. The stock seal excludes the entire relevant period. Earlier consolidated stock prices cannot reproduce weekend perpetual pricing or funding. |

## 5. The one test I would run first

**Next-day reversal following unusually low volume.**

It has a plausible source of profit, inexpensive inputs, a published effect large enough to absorb substantial decay, and a genuinely useful post-publication evaluation period. It also tests whether the nine-coin universe excluded the part of the market where liquidity provision is rewarded.

I would lock the rule above, run the earlier-period rejection check, and proceed once to the recent period if it survives.

If it fails, I would resist searching for a better volume window or reversal horizon. The most valuable outcome of round 2 may be discovering that the remaining predictable effects are too small or too statistically uncertain for this account and acceptance standard.