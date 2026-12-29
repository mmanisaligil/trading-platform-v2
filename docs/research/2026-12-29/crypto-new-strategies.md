<!-- Codex gpt-6.3-astra, effort high, headless, 2026-12-29. Unedited output of an independent research job. Its claims are reviewed in MASTER-REPORT.md. Not a decision. -->

**1. No new strategy has enough evidence to justify risking this account today.**  
**2. The best research candidate is a slow, weekly Ethereum momentum strategy with cash as the alternative.**  
**3. Two genuinely different opportunities are forced selling after delisting announcements and scheduled token unlocks.**  
**4. Most fast cryptocurrency signals fail on execution costs, reaction time or unavailable historical data.**  
**5. I would keep the existing paper book untouched and register these three hypotheses separately.**

# Trading Platform — New cryptocurrency strategy research

*29 December 2026 · Independent research*

I reviewed the roadmap, statistical hardening findings, decision register and relevant strategy findings. I ran no return backtests, accessed no project price data and changed no files.

Throughout this report, **evidence** means published measurements, **calculation** means arithmetic performed here, and **judgment** means my assumptions or forecasts. Published studies extending into late 2026 are independent research, not tests on the project's sealed forward sample.

## 1. The economic hurdle

One basis point (bp) is 0.01% of position value.

**Calculation.** Two taker fills cost 10 bp before slippage. I assume additional execution costs of 2 bp per fill on majors, 10 bp on ordinary altcoins and 50 bp during distressed announcements. These are planning assumptions, not measured cryptocurrency spreads.

| Execution | Round trip | Cost on $30 |
|---|---:|---:|
| Maker both ways, before slippage | 4 bp | $0.012 |
| Major, taker | 14 bp | $0.042 |
| Altcoin, taker | 30 bp | $0.090 |
| Distressed altcoin, taker | 110 bp | $0.330 |

At funding of 0.01% every eight hours, a long pays another 21 bp weekly or 90 bp monthly. Shorts can also pay funding.

**Account constraint.** [Binance's April 2026 announcement](https://www.binance.com/en-TR/support/announcement/detail/10999fd17dc045de801c0c78ab29e6fc) reduced Bitcoin's perpetual minimum to $50. [Its November 2023 announcement](https://www.binance.com/en/support/announcement/detail/e4384cba297a4bd2a154be644d5d76f9) set Ethereum's at $20. These are contract rules, not return studies. Recheck current filters before execution. A $30 Bitcoin perpetual ticket fails the published minimum.

## 2. Ranked shortlist

**Judgment.** Gross and net figures below are conservative research assumptions per completed trade, not published strategy returns. No source establishes the exact proposed trade's expected return.

| Rank | Candidate and mechanism | Evidence quality | Expected gross → net | Trades/month and holding time | Free inputs | $50 manual fit and principal failure |
|---|---|---|---|---|---|---|
| **1** | Ethereum (ETH) monthly direction, checked weekly. Slow investors chase established trends. | Moderate. Independent spot replication, substantial selection risk. | 200 − 14 execution − 105 funding = **81 bp** | 0.4–0.6. Approximately 35 days | Binance closes and funding | Good. One weekly decision. Sideways markets and persistent positive funding destroy returns. |
| **2** | Short after Binance announces complete spot delisting. Holders face shrinking distribution and forced exits. | Low to moderate. Large observed effect, sparse independent announcements. | 300 − 110 execution − 30 funding = **160 bp** | 0.1–0.3. 24 hours | Binance notices, contracts, quotes and funding | Poor to fair. Sudden squeezes, already-discounted perpetuals and disappearing liquidity. |
| **3** | Short before a large scheduled token unlock. Early holders hedge or prepare to sell. | Moderate event evidence, weak implementation evidence. | 75 − 30 execution − 21 funding = **24 bp** | 0.2–1.0. Seven days | Public vesting calendar and Binance data. Historical calendar snapshots uncertain. | Fair. Crowded shorts can pay away the entire advantage. |

I assume the stock account's $30 ticket is a ceiling for cryptocurrency research, since no separate cryptocurrency sizing decision was supplied. These are independent books, not simultaneous allocations.

### Why these three

**1. Slow time-series momentum**

[Grayscale's Bitcoin research](https://research.grayscale.com/reports/the-trend-is-your-friend-managing-bitcoins-volatility-with-momentum-signals), January 2012–July 2023, reported a Sharpe ratio of 1.9 for a 50-day moving-average strategy against 1.3 for holding. Trading fees were excluded.

More useful is [Janorium's independent replication](https://janorium.com/articles/crypto-time-series-momentum-backtest), January 2020–October 2026. It charged 12 bp each way on spot. ETH's weekly 28-day signal achieved a median Sharpe of 1.23 across decision weekdays against 0.96 holding. Across eight coins, five beat holding on this comparison. The seven-day signal failed on all eight median comparisons.

The study reports 35–45 round trips over nearly seven years for the longer rule. It does not establish gross profit per trade on ETH perpetuals.

**Calculation.** At my funding assumption, 35 days requires 119 bp gross to break even. The research case depends heavily on funding.

This is a standalone long-or-cash allocation decision. It requires no pullback, breakout, channel, trend-strength confirmation or cross-sectional ranking.

**2. Delisting pressure**

[CoinSight's announcement study](https://getcoinsight.com/en/research/exchange-announcement-study), August 2022–December 2026, reports a median Binance delisting return of −16.3% over 24 hours from three minutes after publication. Its main table covers 99 coins but only 26 announcements. Prices were primarily spot. Fees, funding and slippage were excluded.

[Binance's June 2025 notice](https://www.binance.com/en/support/announcement/detail/173b2a63c03141009029407ecfebd14a) and [December 2025 notice](https://www.binance.com/en/support/announcement/detail/f958d031b39f46b1ab3947b1d53fa736) both explicitly allowed futures trading to continue. These are operational examples.

**Calculation.** The published median corresponds to 1,630 bp gross for a hypothetical short. Subtracting 140 bp leaves 1,490 bp mechanically. That is **not** a realistic expected return. A human arrives later, perpetuals may anticipate the decline, and a median hides disastrous short squeezes. I budget only 300 bp gross.

**3. Unlock pressure**

[Animoca Brands Research](https://www.smartkarma.com/insights/the-impact-of-token-unlock-events-on-cryptocurrency-prices-an-empirical-analysis), January 2022–September 2024, examined 35,000 events across 89 tokens. It reported approximately 30 bp of price decline per percentage point of supply unlocked in the preceding week, and another 30 bp afterward. Execution costs were not reported in the accessible summary.

[Grayscale](https://research.grayscale.com/reports/supply-matters-a-closer-look-at-crypto-sector-supply-dynamics), January 2021–December 2023, found declining prices around approximately 400 unlocks of 5–10% of supply. No trading costs.

**Calculation.** Applying Animoca's relationship linearly to 5% implies 150 bp gross before release. Halving that estimate for uncertainty leaves 75 bp. Funding of just 2.15 bp per settlement would consume the remaining 45 bp after execution.

[The Tie's August 2026 review](https://www.thetie.io/insights/venture-cliffs-token-unlocks-2026) found only 27 events meeting its substantial-volume and liquidity filters in its 2026 calendar. It measured supply, not trading profits. Frequency is a serious constraint.

## 3. Registration-ready experiments

### Common protocol

- Start prospectively on 4 January 2027. Separate books. No changes to `paper-v1`. Never use the sealed project sample for these tests.
- Use Binance USDT-margined perpetuals, where USDT means Tether. One position per book. All times are Coordinated Universal Time (UTC).
- Simulate $30 notional on ETH and $10 on event shorts, with equivalent isolated collateral. Round quantity down to the exchange step. Skip invalid minimum orders.
- Record contemporaneous bid and ask. Fill at the first available quote at the specified execution time, charging 5 bp per side plus the assumed additional execution cost above **or** observed half-spread plus 1 bp, whichever is greater. Apply actual funding at every crossed settlement.
- Reject entries with missing required inputs. Retain subsequent losses, forced settlements and liquidation losses. Never discard an adverse outcome because the contract disappears.

**Benchmark.** Hold fractional spot Bitcoin (BTC), rebalanced Mondays at 09:00 UTC. Weight equals the lesser of 100% and 40% divided by annualized standard deviation of the preceding 90 completed daily logarithmic returns, using √365. Remaining cash earns zero. Charge 7 bp per dollar traded one way. This is a paper opportunity-cost benchmark, independent of perpetual minimums.

### Exact rules and inexpensive falsification

| | Single registered rule | Control | Cheapest kill test |
|---|---|---|---|
| **1. ETH** | Every Monday 09:00, compare Sunday's completed daily close against the close exactly 28 days earlier. Hold long if strictly greater, otherwise cash. Execute changes at 09:05. Preserve existing quantity between changes. No stop or discretionary exit. | Continuously held ETH at identical starting notional, plus the BTC benchmark. | Before any return test, calculate historical funding-only costs for unconditional 35-day holds ending before the seal. Abandon if median funding exceeds 186 bp. |
| **2. Delistings** | Review official Binance notices hourly from 06:00 through 18:00. Accept notices published within the preceding hour announcing removal of **all** spot pairs. Require an existing tradable perpetual and no announced futures settlement within 48 hours. Select the eligible symbol with greatest preceding seven-day quote volume. Short five minutes after review. Exit exactly 24 hours later. One trade per notice. | At the same timestamp short the non-announced perpetual closest in preceding seven-day quote volume, breaking ties alphabetically. Same execution model and duration. | Count eligible notices and executable contracts without returns. Reject if fewer than four independent eligible notices annually or median quoted round-trip execution exceeds 270 bp. |
| **3. Unlocks** | At 09:00 daily, use the calendar snapshot saved that morning. Select single-day cliff releases dated seven calendar days ahead, representing 5–10% of current circulating supply. Require trailing 30-day mean perpetual quote volume ≥$30 million. Select largest unlock percentage, then alphabetical symbol. Short 09:05, cover 09:05 seven days later. Ignore subsequent calendar changes. | Same-time short of nearest-volume eligible contract without a scheduled unlock within 14 days, alphabetical ties. | Archive 90 days of calendars. Reject if fewer than three eligible events, or median projected seven-day short funding exceeds 45 bp using the preceding seven days' settlements. |

[Binance's public unlock calendar](https://www.binance.com/en/markets/token_unlock) and [February 2025 methodology notice](https://www.binance.com/en-TR/support/announcement/detail/916b4a4a5e8a4e1bb8af0afff68fedcd) establish a public information source. They do not establish historical point-in-time availability. Missing release amounts or circulating supply make an event ineligible.

### Pass marks and statistical power

Require positive net expectancy, positive paired advantage over the specified control and positive portfolio Sharpe improvement over volatility-targeted BTC. Require positive net expectancy under doubled non-fee execution costs. Reject any book suffering liquidation.

Use 100,000 paired calendar-block bootstrap draws, four-week blocks, including idle weeks. Require one-sided 98.33% lower confidence bounds above zero for net expectancy and both comparative improvements. This accounts for three new hypotheses using Bonferroni correction. Do not select alternative parameters afterward.

**Calculation.** For 80% power, one-sided significance of 0.05/3, the approximate independent-trade requirement is:

\[
n=\left\lceil(2.128+0.842)^2(\sigma/\mu)^2\right\rceil
\]

| Candidate | Assumed trade standard deviation | Assumed net mean | Minimum independent trades | Subjective probability of positive net profit next year |
|---|---:|---:|---:|---:|
| ETH | 20% | 0.81% | 5,378 | **53%** — slow trend evidence, offset by funding and market direction |
| Delisting | 18% | 1.60% | 1,117 | **35%** — genuine forced sellers, few eligible events and severe upside tails |
| Unlock | 12% | 0.24% | 22,053 | **42%** — plausible supply pressure, almost entirely consumed by costs |

These are planning assumptions and optimistic minimums for absolute profitability alone. Correlated trades and benchmark comparisons require additional evidence. A year without eligible trades counts as zero profit, not success.

**None can realistically establish its assumed small edge in one year.** The probabilities are personal forecasts, not statistical confidence levels.

## 4. Popular ideas rejected

| Idea | Published evidence, period and cost arithmetic | Verdict |
|---|---|---|
| Daily and one-week momentum | [Kraken session study](https://www.mdpi.com/1911-8074/19/9/692), 2016–2025, including a 2021–2025 holdout. Estimated one-way break-even costs of 2.1 bp BTC and 5.6 bp ETH before additional frictions. | Both below my 7 bp one-way major cost. |
| Cross-sectional momentum | [Liquidity study](https://www.sciencedirect.com/science/article/pii/S1057521921002349), 2015–2021, over 3,600 coins. Liquid coins continued, illiquid coins reversed. No transferable net trade return. Project S8 achieved only 0.19 out-of-sample Sharpe after its modeled costs. | Two fully replaced legs cost at least 28 bp per dollar of long-side capital. Small universe and short squeezes remain decisive. |
| Funding and basis carry | [Coinbase](https://www.coinbase.com/en-de/institutional/research-insights/research/trading-insights/crypto-market-positioning-december-2026), November 2026, gross BTC funding fell to 3.6% annualized. [Glassnode](https://research.glassnode.com/strategy-watch-11-2026/), November 2026, observed the basis premium retreat. Neither reports retail net execution. | At 3.6%, 30 days earns 29.6 bp against the project's realistic 50 bp hedge round trip. S9 already failed recently. |
| Liquidation bounce | [QuantumFlow](https://quantumflow.tech/learn/liquidation-cascades/), February 2023–October 2026, gross 24-hour return 25.2 bp after large liquidation hours versus 12.3 bp normally. Matching drop size weakened the result. | Incremental 12.9 bp fails 14 bp execution before funding. Forced sellers exist, but catching them late is expensive. |
| Open interest and positioning | [Seven-cascade working paper](https://arxiv.org/abs/2607.27070), 2022–2025. Leverage indicators were inconsistent across events. No trading-cost test or gross trade edge. | No demonstrated 14 bp advantage. Also overlaps S5's original hypothesis. |
| Hour and weekday | [Calendar study](https://www.sciencedirect.com/science/article/pii/S1544612319311316), 2013–2019, found no classical weekday return effect. The Kraken study above tested hourly boundaries with costs. | Lower weekend risk does not pay for entering and exiting. |
| Volatility targeting as independent alpha | [Open Family Office](https://open-familyoffice.com/research/crypto-vol-managed/index.html), 2016–December 2026, quarterly BTC/ETH allocation after Coinbase fees and spreads. Sharpe 1.11 versus 1.10 for exposure-matched equal weights. | Useful risk control. No convincing independent return advantage per rebalance. |
| BTC leading altcoins | [Price-transmission study](https://link.springer.com/article/10.1007/s10690-026-09589-z), selected 2024–2025 periods, one-minute data and 2 bp trading fees. Stronger in small coins. | Our assumed altcoin cost is 15 bp per side. Manual delay removes the mechanism. |
| Buying new listings | [The Tie](https://www.thetie.io/insights/what-does-an-exchange-listing-actually-deliver-in-2026), January 2023–June 2026, 1,844 listings. Gross BTC-adjusted returns largely flattened or reversed after listing. | Informed buyers arrive earlier. No established post-listing gain above 30 bp. |
| Options-implied direction | [Deribit](https://insights.deribit.com/industry/bitcoin-options-finding-edge-in-four-years-of-volatility-regimes/), 2019–2022, found large changes in option skew across regimes. Descriptive, no directional trade costs. | Hedging demand can move skew without forecasting direction. No demonstrated 14 bp edge. |
| Stablecoin exchange inflows | [Chi and collaborators](https://ideas.repec.org/p/arx/papers/2411.06327.html), 2017–2023, found Tether inflows predicted BTC and ETH returns over one to six hours. No comparable net perpetual return reported. | Potential buying pressure, but no verified free historical wallet-label feed or executable advantage above 14 bp. |

## 5. Decision

**Register ETH first.** Its inputs are already available, its decision frequency fits a human schedule, and its economic mechanism differs from the existing entry setups.

Collect eligibility counts for the two event strategies before spending statistical evidence on them. If either fails its inexpensive feasibility screen, retire it.

The most important result remains the project's own statistical warning. A plausible economic story and a positive historical average are insufficient after repeated searches. If these candidates cannot outperform volatility-managed Bitcoin after realistic costs, holding cash remains a legitimate outcome.
