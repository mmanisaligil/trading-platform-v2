**The SPY noise-band breakout is the strongest candidate. I give it a 5% chance of passing both tests at 2 bp per round trip.**  
The authors’ monthly returns imply Sharpe ratios of 1.05 in 2016–2021 and 2.20 in 2022–2024, at their unusually low costs.  
My cost adjustment reduces the nine-year Sharpe from 1.39 to approximately 0.83.  
The simpler last-half-hour momentum rules have deteriorated badly. Dealer hedging remains a plausible explanation, but its direction is difficult to observe.  
My second choice is shorting TLT before long-bond auctions. I would keep 2025 onward sealed and spend at most two new tests.

# 1. Intraday momentum in index funds

## What the original studies found

| Study | Sample and rule | Reported performance | Costs |
|---|---|---|---|
| [Gao, Han, Li and Zhou, 2018](https://www.sciencedirect.com/science/article/pii/S0304405X18301351) | SPY, February 1993–December 2013. Trade the last 30 minutes in the direction of the return from yesterday's close to 10:00. | Annual return 6.67%, volatility 6.19%, Sharpe **1.08**. Always long during those minutes earned −1.11%, Sharpe −0.18. | Gross headline figures. Separate spread tests below. |
| [Baltussen, Da, Lammers and Martens, 2021](https://www.sciencedirect.com/science/article/abs/pii/S0304405X21001598) | 62 futures markets, December 1974–May 2020. Trade the last 30 minutes in the direction of the return from the previous close until 30 minutes before today's close. | Portfolio Sharpes of **1.73** equities, **1.62** bonds, **1.42** commodities and **0.87** currencies. | Gross. Authors report positive net Sharpe on S&P futures assuming one tick of cost. |
| [Zarattini, Aziz and Barbon, first released May 2024](https://concretumgroup.com/beat-the-market-an-effective-intraday-momentum-strategy-for-sp500-etf-spy/) | SPY, May 2007–April 2024. Follow unusually large moves beyond time-dependent bands. Exit using the bands and volume-weighted average price (VWAP). | Annualized compound return 19.6%, volatility 14.3%, Sharpe **1.33**, maximum drawdown 25%. | $0.0035 commission and $0.001 slippage per share per execution. |

### Gao — the opening signal

The overnight move matters. Measuring from 09:30 instead of yesterday's close changes the hypothesis.

The first return explained 1.6% of variation in the last return. Adding the 15:00–15:30 return raised this to 2.6%. Predictability was stronger during crises, volatile sessions, high-volume days and major news days.

The authors' [working-paper transaction-cost table](https://studylib.net/doc/29012270/ssrn-2440866) gives the following results. It buys at the ask or shorts at the bid at 15:30 and assumes a spread-free closing auction. These figures exclude commissions.

| Period | First signal alone | First and penultimate signals agree |
|---|---:|---:|
| July 2001–2013, after spread | 0.73 | 0.98 |
| 2005–2013, after spread | 1.00 | 1.00 |

The original gross edge was only **2.65 bp per trading day**, calculated as 6.67% divided by 252. At 2 bp round trip, very little survives even before allowing for decay.

**Independent evidence.** [Papers With Backtest](https://paperswithbacktest.com/strategies/market-intraday-momentum) publishes monthly SPY replication returns. It uses one-minute prices, charges 0.4 bp per side, exits in continuous trading and credits cash interest.

I recalculated Sharpe from its rounded monthly returns, subtracting the [monthly three-month Treasury yield](https://fred.stlouisfed.org/data/GS3M) divided by twelve as an approximate interest adjustment.

| Period | Sharpe including cash interest | Approximate trading Sharpe |
|---|---:|---:|
| 2016–2021 | −0.44 | **−0.63** |
| 2019–2024, after journal publication | 0.10 | **−0.34** |
| 2022–2024 | 0.68 | **−0.14** |

The replication's cash accounting and execution differ from the paper. Nevertheless, this is strong evidence against spending another test on the simple rule.

[Zhang and Hua, 2024](https://www.mdpi.com/2227-9091/12/11/180) also document diminishing predictability in SPY and QQQ. Their January 2022–September 2024 analysis finds some continuation from the penultimate half hour.

### Baltussen — who pays?

A dealer short gamma must buy as prices rise and sell as prices fall to maintain a hedge. Daily leveraged and inverse funds can create similar demand when restoring their target exposure.

The paper finds stronger momentum when estimated hedging demand is greater. The effect largely reverses over the following three days. That supports temporary price pressure.

Two important qualifications follow.

- The attractive [portfolio results](https://pure.eur.nl/ws/portalfiles/portal/58145484/1_s2.0_S0304405X21001598_main.pdf#page=12) combine multiple markets. Applying the equity portfolio's 1.73 Sharpe to SPY would be unjustified.
- Dealers can be long gamma. Their hedging then dampens moves. Neither VIX nor ordinary ETF volume identifies their position reliably.

An [independent ES futures study](https://ohlcv.io/posts/more-history-may-not-be-more-evidence/) reports gross Sharpe of 0.59 in 2010–2017 and 0.81 in 2018–2021 for the rest-of-day signal.

A separate [FirmTape investigation](https://firmtape.com/research/is-intraday-momentum-still-alive) provides recent annual regressions on the S&P 500 index.

| Year | Continuation coefficient | t-statistic |
|---|---:|---:|
| 2022, from April 14 | 0.009 | 0.4 |
| 2023 | 0.002 | 0.1 |
| 2024 | −0.016 | −0.7 |

This investigation starts its predictor at the open, excluding overnight returns. It is therefore a related test. I found no reliable exact 2022–2024 SPY Sharpe for the original specification.

My verdict is to retain the mechanism and reject the unconditional trade.

### Zarattini — the noise-band breakout

The [paper's comparison of implementations](https://www.scribd.com/document/779219989/An-Effective-Intraday-Momentum-Strategy-for-S-P500-ETF-SPY) is unusually informative.

| SPY implementation | Annualized return | Volatility | Sharpe |
|---|---:|---:|---:|
| Exit at opposite band, 1× | 6.2% | 10.9% | 0.61 |
| Exit at current band or VWAP, 1× | 9.7% | 7.7% | 1.24 |
| Same exit, volatility sizing | 19.6% | 14.3% | 1.33 |
| Buy and hold | 7.2% | 20.2% | 0.45 |

Most of the improvement came from changing the exit. That is also the part most exposed to historical selection.

The economic argument is that institutional orders and forced hedges take time to complete. A move exceeding the usual range at that particular hour may identify sustained demand. The paper uses previous-day five-day RSI as an indirect gamma indicator. I would give that explanation limited weight.

## The most useful result — performance by period

I transcribed the authors' [updated monthly performance table, Q24](https://concretumgroup.com/wp-content/uploads/2026/02/Beat-the-Market.pdf#page=42), cross-checked it against the [HTML reproduction](https://www.scribd.com/document/861126103/An-Effective-Intraday-Momentum-Strategy-ssrn-4824172), and reconciled compounded returns to the annual totals.

These are **my calculations from published returns**, using monthly arithmetic mean divided by sample standard deviation, multiplied by √12. Cash rate is zero. The paper's volatility sizing and costs remain embedded.

| Period | Months | Annualized arithmetic return | Annualized volatility | Sharpe |
|---|---:|---:|---:|---:|
| 2016–2017 | 24 | −9.8% | 11.4% | −0.86 |
| 2018–2021 | 48 | 28.3% | 15.2% | 1.87 |
| **2016–2021** | **72** | **15.6%** | **14.9%** | **1.05** |
| 2022 | 12 | 22.7% | 13.1% | 1.73 |
| 2023 | 12 | 32.5% | 9.1% | 3.56 |
| 2024 | 12 | 29.3% | 16.1% | 1.81 |
| **2022–2024** | **36** | **28.2%** | **12.8%** | **2.20** |
| May–December 2024 | 8 | 24.9% | 16.7% | 1.49 |
| June–December 2024 | 7 | 35.8% | 15.2% | 2.35 |
| **2016–2024** | **108** | **19.8%** | **14.3%** | **1.39** |

The first version is dated May 10, 2024. June–December contains seven complete post-publication months. May includes pre-publication trading.

**Only eight months of the nine-year test lie outside the paper's original sample.** The excellent second period offers encouraging replication evidence, but little independent protection against fitting.

### Independent replications and QQQ

- [José Enrique Delgado](https://papers.ssrn.com/sol3/Delivery.cfm/7323419.pdf?abstractid=7323419&mirid=1) reports Sharpe **1.317** on the original window using TradeStation data. Matching the authors' VWAP calculation and requiring VWAP confirmation at entry mattered. I could verify the abstract only.
- [Sheimy Paz Serpa](https://github.com/PazSheimy/spy-intraday-momentum-oos) reports **1.34** on the overlapping 2015–April 2024 sample using IQFeed and the paper's costs.
- [Giovanni Brusco](https://github.com/giovannibrusco/zarattini-2024-momentum-spy/blob/main/docs/CONCLUSIONS.md) reports annual Sharpes between **1.4 and 2.0** during 2020–2024, using Alpaca data, paper commissions and zero baseline slippage. His 2022 return was 25.8%.
- The authors [show QQQ among their extensions](https://concretumgroup.com/wp-content/uploads/2026/02/Beat-the-Market.pdf#page=34). The original 1.33 belongs to SPY. I found no verified standalone QQQ Sharpe for exactly 2022–2024.

[HelioQuant's independent QQQ adaptation](https://www.helioquantai.com/en/insights/qqq-intraday-noise-area-momentum) uses five-minute bars, next-bar execution and unleveraged sizing. Its published annual returns are particularly useful for judging costs.

| Round-trip cost | 2022 | 2023 | 2024 |
|---|---:|---:|---:|
| Zero | 20.2% | 17.8% | 13.1% |
| 2 bp | 14.2% | 12.8% | 8.3% |
| 4 bp | 8.6% | 8.1% | 3.8% |
| 6 bp | 3.2% | 3.5% | −0.6% |

Its selection followed comparisons with other strategies. Treat it as supporting evidence. I excluded later performance from all calculations and judgments.

# 2. How much cost can SPY tolerate?

The published commission and slippage imply $0.009 per share round trip. At $400 per share that is **0.225 bp**.

The authors' [Python implementation](https://concretumgroup.com/python-backtesting-beat-the-market-an-effective-intraday-momentum-strategy-for-the-sp500-etf-spy/) counts changes in exposure, including the final liquidation. I interpret the paper's 7,668 transactions over 17 years as approximately 226 round trips per year. A reversal counts as two executions.

For an illustrative calculation, assume average traded exposure of twice equity. Each additional basis point then costs approximately 4.51 percentage points of annual return.

| All-in round-trip cost | 2016–2021 Sharpe | 2022–2024 Sharpe | Combined Sharpe |
|---|---:|---:|---:|
| Published assumptions | 1.05 | 2.20 | 1.39 |
| 1 bp | 0.81 | 1.93 | 1.14 |
| 2 bp | 0.51 | 1.57 | 0.83 |
| 3 bp | 0.21 | 1.22 | 0.51 |

These are **sensitivity estimates**, holding volatility and turnover constant. Actual leverage, prices, trade frequency and costs vary substantially.

At that turnover, the maximum total cost compatible with a combined Sharpe of 1.2 is approximately **0.82 bp**. The actual test should calculate turnover directly.

The authors' own alternative market-impact model reduced Sharpe from 1.33 to 1.17 in [FAQ Q14](https://www.scribd.com/document/779219989/An-Effective-Intraday-Momentum-Strategy-for-S-P500-ETF-SPY).

# 3. The exact rule I would lock

**Instrument — SPY only.** QQQ is a correlated replication. Do not select the better fund after seeing the results.

### Data and bands

Use New York time and regular trading hours. Use split-adjusted prices with cash dividends recorded separately. Skip scheduled shortened sessions. Require fourteen previous complete sessions for the bands and fifteen previous daily closes for volatility.

Let \(O_d\) be today's opening price, \(P_{d,t}\) the last completed minute close at time \(t\), and \(C_{d-1}\) yesterday's regular-session close.

On an ex-dividend day subtract today's cash distribution \(D_d\) from yesterday's close. Otherwise \(D_d=0\).

\[
B_{d,t}=\frac1{14}\sum_{i=1}^{14}
\left|\frac{P_{d-i,t}}{O_{d-i}}-1\right|
\]

\[
U_{d,t}=\max(O_d,C_{d-1}-D_d)(1+B_{d,t})
\]

\[
L_{d,t}=\min(O_d,C_{d-1}-D_d)(1-B_{d,t})
\]

Use multiplier one. The band measures the average absolute move, without squaring or annualizing.

Calculate cumulative regular-session VWAP through the completed minute using minute volume times \((High+Low+Close)/3\).

### Entry, stop and exit

Evaluate at 10:00, 10:30 and every 30 minutes through 15:30 inclusive.

| Condition | Target position |
|---|---|
| \(P>\max(U,VWAP)\) | Long |
| \(P<\min(L,VWAP)\) | Short |
| Everything else, including equality | Flat |

Hold the target between checks. Allow unlimited re-entry and direct reversals. No pyramiding, profit target or continuous stop. The current band and VWAP provide the stop at each scheduled check.

For a start-labelled feed, the 10:00 decision uses data through the 09:59 bar. Execute at the **10:01 bar open**, allowing one complete minute for calculation and submission. Apply the same delay at every check.

Liquidate remaining positions at the 15:59 bar open using a scheduled order. No overnight exposure.

### Sizing

Calculate sample standard deviation \(s_d\) of the fourteen completed daily close-to-close simple returns ending yesterday.

The paper's exposure multiplier is

\[
w_d=\min(4,0.02/s_d).
\]

For a tiny account, I would lock the same relative sizing at one-quarter scale.

\[
N_d=\left\lfloor\frac{Equity_{d-1}}{O_d}
                     \frac{w_d}{4}\right\rfloor
\]

Use that share count throughout the session. Skip if volatility is zero, data are insufficient or \(N_d=0\).

This preserves the theoretical Sharpe under proportional costs and continuous sizing while limiting initial exposure to 1×. Whole-share rounding and minimum charges can change it.

### Costs and short selling

Charge 1 bp of actual traded value per side, including commissions and slippage. Also report 0.5 and 1.5 bp per side as predetermined sensitivity checks. Apply actual minimum charges if higher.

Assume ordinary intraday SPY borrowing is available. Require a margin account that permits the intended trading frequency. Block new shorts following a 10% intraday decline from the previous close for the remainder of that session and the next session. This is a conservative approximation to [SEC Rule 201](https://www.sec.gov/files/rules/final/2010/34-61595-secg.htm).

No dividends accrue on intraday holdings. Assume no interest on idle cash.

### Choices where the specification leaves room

| Issue | Locked reading |
|---|---|
| Band entry versus VWAP confirmation | Require both, following the authors' code. |
| Crossing versus remaining outside | Position determined by current state. |
| Monitoring the stop | Half-hourly only. |
| VWAP source | Minute typical price, cumulative volume. |
| Volatility indexing | Fourteen returns through yesterday. The published Python slice appears to omit yesterday, while the [MATLAB example](https://concretumgroup.com/backtesting-riding-intraday-trends-in-us-markets-using-matlab/) includes fifteen observations. |
| Same-price execution and closing print | Use delayed orders and a scheduled pre-close exit. |
| Leverage, rounding and minimum commission | Quarter-scale exposure, floor shares, actual broker minimum. |
| Missing data | No forward-filled signals. Flag incomplete sessions and investigate any missing execution prices before accepting results. |

**Benchmark:** replay identical absolute exposures and holding intervals, always long, with costs based on actual benchmark turnover. Also compare against holding SPY from 10:01 to 15:59 at the same daily size. Require positive incremental performance against both.

# 4. Three other candidates

## A. TLT before 30-year Treasury auctions

**Intraday.** Dealers accepting new Treasury supply need compensation for inventory risk and may hedge before the auction.

[Fleming, Liu and Nguyen, New York Fed](https://www.newyorkfed.org/research/staff_reports/sr1188) study June 1991–July 2024. Their [published Table 3](https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr1188.pdf?sc_lang=en#page=47) reports a mean **−11.61 bp price return** in the three hours before 30-year auctions. The subsequent recovery was only 1.63 bp. Combined price pressure was 11.78 bp in 2015–2024.

These are Treasury midpoint returns. TLT contains multiple maturities, so transfer is uncertain.

**Rule:** use the free [Treasury auction announcement archive](https://www.treasurydirect.gov/auctions/announcements-data-results/announcement-results-press-releases/). Include new nominal 30-year issues and reopenings with a 13:00 competitive deadline. Exclude TIPS. Short TLT at the 10:00 bar open and cover at 12:59. Use 100% equity, whole shares, no stop and 2 bp round trip. No simultaneous other positions.

**Benchmark:** the identical short on the same weekday seven calendar days earlier, excluding other 30-year auction days. Also report unconditional TLT returns during these hours.

**My expected 2022–2024 net Sharpe:** 0.25–0.60. Roughly one event a month makes the statistical hurdle difficult.

## B. Buy SPY overnight after closing selling pressure

**Overnight exception.** Liquidity providers absorb sales near the close and carry inventory risk until overseas buyers arrive.

[Boyarchenko, Larsen and Whelan](https://libertystreeteconomics.newyorkfed.org/2021/05/the-overnight-drift-in-us-equity-returns/) find substantial overnight drift in S&P futures during 1998–2019, particularly after strongly negative closing order imbalances. Their evidence uses signed volume, which is unavailable here.

**Rule:** at 15:55 calculate SPY's return since 15:00. Compare it with the preceding 252 complete sessions' equivalent returns. If strictly below the historical 33⅓ percentile and negative, buy at 15:56 bar open. Sell at the following regular session's 09:31 bar open. Use 100% equity, no stop, include earned distributions and charge 3 bp round trip. Hold across weekends.

This substitutes price pressure for signed order flow. That substitution is the largest uncertainty.

**Benchmark:** unconditional overnight SPY at the same times, plus a random selection of nights matched by weekday and trade count.

**My expected 2022–2024 net Sharpe:** 0.20–0.55.

## C. Slow trend across five asset classes

**Overnight and multi-month exception.** Slow institutional adjustment and hedging demand can sustain trends. Low turnover makes costs relatively unimportant.

[Moskowitz, Ooi and Pedersen](https://ideas.repec.org/a/eee/jfinec/v104y2012i2p228-250.html) document trend persistence across 58 futures markets during 1985–2009. [Faber's subsequent results](https://mebfaber.com/2017/12/13/episode-86-quantitative-approach-tactical-asset-allocation/) report roughly 0.59 Sharpe for diversified monthly timing during 2006–2016.

**Rule:** assign 20% each to SPY, EFA, IEF, VNQ and GSG. At each month-end compare each dividend-reinvested closing level with its ten-month simple moving average, including that close. Hold its 20% allocation when strictly above. Otherwise hold cash. Rebalance at the next regular session's 09:31 open. No shorts, leverage or stops. Charge 3 bp round trip on turnover and credit Treasury-bill interest to unused cash.

**Benchmark:** monthly rebalanced equal-weight holdings of the same five funds, plus a volatility-matched version.

My calculation from an [independent ETF replication's monthly table](https://paperswithbacktest.com/strategies/a-quantitative-approach-to-tactical-asset-allocation) gives approximately 0.84 excess Sharpe in 2016–2021 and −0.27 in 2022–2024. Its description inconsistently names BND and IEF, so the comparison is approximate.

**My expected 2022–2024 net excess Sharpe:** −0.3 to 0.2. Useful as a risk-management benchmark. Poor candidate for this hurdle.

# 5. Ranking and test budget

These are subjective probabilities of clearing both stated statistical requirements, conditional on the evidence above. They include implementation uncertainty and publication selection. They are not measured success frequencies.

| Rank | Rule | Expected net Sharpe 2022–2024 | Probability of passing both | Decision |
|---|---|---:|---:|---|
| 1 | SPY noise bands | 1.0–1.6 | **5%** | One locked test |
| 2 | TLT auction concession | 0.25–0.60 | **1%** | Test if calendar verified |
| 3 | SPY overnight pressure reversal | 0.20–0.55 | **0.7%** | Reserve |
| 4 | Five-fund monthly trend | −0.3–0.2 | **0.2%** | Benchmark only |
| — | Gao unconditional first-to-last | Below zero | <0.1% | Reject |
| — | Baltussen unconditional SPY | −0.5–0.2 | <0.5% | Reject |

At a one-sided 1% threshold, three independent years require roughly 1.34 annualized Sharpe even under favorable statistical assumptions. Serial dependence and unusual return distributions can raise the effective hurdle.

**Do not spend tests on these variants.**

- Selecting QQQ, SPY, IWM or a sector fund after comparing their returns. QQQ deserves a predeclared replication if SPY passes.
- Optimizing band width, lookback, check frequency, weekday, RSI or VIX filters. The authors have already examined many such choices.
- Dealer-gamma conditioning without options positions and appropriate trade-direction data.
- Same-index ETF pairs from minute closes. Apparent deviations can be asynchronous prints smaller than two executable spreads.
- Fading the opening gap at the opening price that determines the signal. An [independent replication](https://paperswithbacktest.com/strategies/intraday-time-series-reversal) already gives only about 0.06 Sharpe in 2022–2024 by my monthly calculation, despite that favorable execution assumption.

# 6. Three ways minute bars fool researchers

| Failure | Why it creates profit | Mandatory check |
|---|---|---|
| **1. Trading on information that has not arrived** | A start-labelled 10:00 bar contains trades through 10:00:59. Using its close to enter at its open captures a return already observed. Rolling bands can accidentally include today's move. | Replay one minute at a time. Truncate the dataset at each decision and confirm signals are identical. Enforce the execution delay. |
| **2. Treating recorded prices as executable prices** | Closing auctions, bid–ask bounce, bar highs and lows can produce impossible fills. Tiny commission minima can dominate the assumed spread. | Use scheduled pre-close liquidation, charge every change in exposure, reconcile shares and fees, and report the cost at which Sharpe falls below 1.2. |
| **3. Corrupting the session or return series** | Dividend gaps, daylight-saving changes, shortened sessions, missing bars and exclusion of inactive days distort signals and inflate annualized Sharpe. | Reconcile daily opens and closes with minute data, verify ex-dates and exchange calendars, and calculate daily portfolio returns including every zero-trade day. |

For final inference, use daily returns with a dependence-aware standard error and report the contribution of each calendar year. Removing 2018 or 2020 should be a diagnostic only.

**Bottom line:** the noise-band strategy is unusually well documented and reproducible. Its central weakness is the small remaining margin over trading costs. Establish actual turnover and execution costs before committing further research effort. The best reason to investigate Treasury auctions is that the party paying for immediacy is identifiable and the trade occurs infrequently.

*Source and calculation note.* I used public journal pages, author code, HTML reproductions, indexed paper tables and independent research reports. Anydoc installation was blocked by the environment, so I could not independently extract the original PDF files. All new Sharpe calculations above use published monthly returns or explicitly stated assumptions. I did not run a fresh minute-bar backtest or use performance after December 2024 in the estimates.