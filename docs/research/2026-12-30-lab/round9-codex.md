**I would spend at most one new counted test on a trading effect.**  
That test is buying Bitcoin against a fixed-expiry future when the premium already covers costs and a substantial safety margin.  
I would also run two separate implementation tests, covering passive execution and interest on idle cash.  
Two calculations using more than 50 years of free rate history found one small premium and one failure.  
The main constraint is statistical power. Even the best new trading idea has roughly a 28% chance of clearing both gates under my assumptions.

# 1. Eleven candidates

All gains below are in basis points. One basis point is 0.01%.

**Evidence** means a published measurement, the supplied results, or a calculation I made from public data. **Forecasts, effective bet counts and chances are my estimates.** They are prospective estimates for 2022–2026 conditions. I have not run the platform's private backtests.

The chances refer to passing both statistical gates. For implementation changes, they refer to beating the existing implementation. That distinction matters.

| # | Idea and persistent payer | Evidence and period | Expected gain after costs | Independent bets/year | Chance |
|---|---|---|---:|---:|---:|
| **1** | **Fixed-expiry Bitcoin carry.** Leveraged buyers pay for upside without purchasing Bitcoin. Capital tied up on an exchange is scarce. | [BIS research](https://www.bis.org/publications/working-paper-1087-crypto-carry) reports average annual carry above 10% across major crypto markets. [The authors' later account](https://cepr.org/voxeu/columns/crypto-carry-market-segmentation-and-price-distortions-digital-asset-markets) reports 7–8% gross on OKEx, March 2019–July 2024. | +100 per qualifying trade beyond cash | 1.5 | **28%** |
| **2** | **Cost only. Give scheduled exits one minute to fill passively.** Impatient traders pay the spread and higher fees. | Binance's published [fee comparison](https://www.binance.com/en/learn/futuresreferralcode) shows 2 bp maker versus 5 bp taker. My execution simulation below estimates the improvement after missed fills. | +0.97 per attempted exit | 12 monthly blocks | **64%** |
| **3** | **Cost only. Recover interest on idle cash.** A broker paying zero retains the benefit of the cash balance. | [BIL prospectus](https://www.sec.gov/Archives/edgar/data/1064642/000119312522272404/d248919d497k.htm), 2017–2021 annualized return +94 after fund expenses, before trading. In 2021 alone it lost 10. | +141 per eligible half-year at a 3% bill yield | 1–2 | **75%** |
| **4** | **Cost only. Cancel opposite orders across strategies.** Independent strategy accounts unnecessarily pay intermediaries twice. | Your weekly stock model lost 8 to costs in 2016–2021. Arithmetic gives the saving exactly once order overlap is known. | +2/week if 25% of that turnover cancels | 52 accounting observations | Certain saving if matched. No alpha test |
| **5** | **Cost only. Use IAU instead of GLD for an existing long gold allocation.** Investors paying for GLD's greater liquidity subsidize the cheaper holding alternative. | Filed annual expenses were [40 bp for GLD](https://www.sec.gov/Archives/edgar/data/1222333/000119312515387033/d62404d10k.htm) in 2015 and [25 for IAU](https://www.sec.gov/Archives/edgar/data/1278680/000143774914005979/iau20140327_posasr.htm) in 2014. [A 2012 comparison](https://www.sec.gov/Archives/edgar/data/1222333/000119312512423302/d425029dfwp.htm) found a substantial GLD execution advantage. | +9/year assuming 6 extra trading cost | 1 | Expense saving likely. Nine annual blocks cannot pass the exact test |
| **6** | **Buy six-month bills instead of rolling three-month bills twice.** Cash managers value frequent access to principal. | My 1963–2015 calculation below gives +9.22 per half-year gross, including reinvestment. | +3 per half-year at commission-free auctions | 1 after dependence | ~2% |
| **7** | **Hold Treasury duration only while yields are falling.** Slow-moving institutions may adjust hedges gradually. | My 1964–2014 calculation gives −23/year gross relative to constant half exposure. | −25/year | 1 | <1% |
| **8** | **Buy closed-end funds after an activist publicly demands conversion to an open-ended fund.** Existing holders sell because the fight may take years. | [Bradley and colleagues](https://ideas.repec.org/a/eee/jfinec/v95y2010i1p1-19.html) found discounts approximately halved following attacks. [US sample 1988–2003](https://corpgov.law.harvard.edu/2009/03/13/activist-arbitrage/). Gross discount change, not a follower's return. | +80/event after 20 trading cost | 4 | ~2% |
| **9** | **Buy cash merger targets after the definitive agreement.** Sellers surrender part of the spread to escape deal failure. | [Mitchell and Pulvino](https://ideas.repec.org/a/bla/jfinan/v56y2001i6p2135-2175.html), 4,750 mergers, 1963–1998. Approximately 4% annual excess after costs and nonlinear risk adjustment across their broader strategy. | +25/deal beyond cash after 20 trading cost | 8 | <2% |
| **10** | **Buy SPAC common shares below trust value ahead of an announced redemption.** Funds needing liquidity sell before cash is released. | [SPAC Research](https://www.spacresearch.com/newsletter?date=2021-01-04) reported median implied yield near 7% on March 23, 2020, turning negative by July. Gross quoted yield. Search summary only. | +10/event after 20 trading cost and lost interest, assuming free redemption | 2 | <5% |
| **11** | **Buy ordinary companies after a first activist Schedule 13D with a specific operational demand.** Passive owners may undervalue costly intervention. | [Brav and colleagues](https://ideas.repec.org/a/bla/jfinan/v63y2008i4p1729-1775.html), 2001–2006. About 7% abnormal announcement return, including movement before a follower could trade. | +20/event after 10 trading cost | 15 | <1% |

For rows 8, 9 and 11, I used the published abstracts or authors' summaries. I would not transfer their headline returns into a retail backtest.

Rows 8–11 can use [free EDGAR filings](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data). Public indexes extend to 1994. Use actual dissemination dates. After-hours submissions can appear the following business day.

SPAC redemption also requires checking each proxy's instructions. [This example](https://www.sec.gov/Archives/edgar/data/1818605/000110465924113113/tm2425867d2_def14a.htm) required delivery two business days before the meeting. A $50 broker charge consumes 167 bp on a $3,000 investment.

# 2. What the long histories actually show

I opened the following four public HTML tables without an account and extracted the dated observations used below.

| Free source | Data used |
|---|---|
| [FRED TB3MS](https://fred.stlouisfed.org/data/TB3MS) | Three-month bill discount rates |
| [FRED TB6MS](https://fred.stlouisfed.org/data/TB6MS) | Six-month bill discount rates |
| [FRED GS1](https://fred.stlouisfed.org/data/GS1) | One-year Treasury yields |
| [FRED GS10](https://fred.stlouisfed.org/data/GS10) | Ten-year Treasury yields |

These calculations use monthly averages as economic proxies. The averages cannot be treated as executable prices known at the beginning of their month. A counted implementation would use the supplied original release dates and actual transaction prices.

## Six months versus two successive three-month bills

For January and July of every year from 1963 through 2015, I converted discount rates into maturity proceeds:

\[
G(d,y)=\frac{1}{1-yd/360}
\]

Here \(y\) is the annual discount rate expressed as a decimal.

I compared \(G(182,y_6)\) with the product of two successive 91-day gross returns.

| My calculation | Result |
|---|---:|
| Non-overlapping half-years | 106 |
| Mean advantage | +9.22 bp |
| Standard deviation | 22.23 bp |
| Mean advantage in the last 26 years | +7.95 bp |
| t-statistic using annual sums | 3.71 |
| t-statistic using complete three-year sums | 2.99 |

The premium looks real historically. Dependence matters greatly.

Actual auction prices and publication dates are available through [Treasury Fiscal Data](https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/), whose catalogue starts in 1979. TreasuryDirect supports [small bill purchases](https://treasurydirect.gov/marketable-securities/treasury-bills/) and [charges no account fee](https://www.treasurydirect.gov/savings-bonds/manage-bonds/treasurydirect/).

At my modern forecast, $3,000 earns about **$1.80 extra annually**. I would leave this out of the counted queue.

## Treasury trend

Using 51 annual observations, I held ten-year exposure when the preceding November's yield was below the November yield one year earlier. Otherwise I held one-year exposure.

I approximated the annual excess bond return using the initial yield difference minus eight times the change in the ten-year yield. I compared the strategy with maintaining half exposure throughout.

The signal selected 25 of 51 years. Its mean advantage was **−23 bp annually**, with 528 bp standard deviation.

This rough calculation omits convexity and several details of actual bond portfolios. It gives no reason to invest further.

# 3. Three rules ready to lock

These definitions are prospective. The parameters below come from contract mechanics, round-number operational limits and explicit assumptions. I have not optimized them against second-period returns.

## A. Bitcoin fixed-expiry carry

**Purpose.** Obtain a premium fixed substantially in advance. The previously tested perpetual strategy depended on future funding payments remaining favorable.

[Binance launched its quarterly contracts in June 2020](https://www.binance.com/en/blog/all/421499824684900652). Its [original specification](https://www.binance.com/de/blog/futures/421499824684900660) sets the Bitcoin contract face value at $100.

| Item | Locked rule |
|---|---|
| Universe | Binance BTCUSDT spot and the individual BTCUSD coin-margined quarterly futures. Exclude perpetuals and stitched continuous series. |
| Decision clock | 12:00 UTC on days 1–28 of January, April, July and October. Use the completed 11:59 minute. |
| Contract | The future expiring that calendar quarter. Require 50–95 calendar days remaining. |
| Cash hurdle | Latest three-month Treasury yield publicly available by 00:00 UTC two calendar days earlier. Floor at zero. Call it \(r\). |
| Signal | With spot \(S\), future \(F\), and days remaining \(d\), require \(1-S/F \ge rd/365+0.014\). |
| Frequency | Take the first qualifying observation in each calendar half-year. Maximum one trade per half-year. |
| Entry | Buy spot at the 12:02 minute open. Short ten contracts at the 12:05 open. |
| Size | Buy \(1.005\times1000/F\) BTC using the signal price, rounded upward to 0.00001 BTC. Post the purchased BTC as collateral. No borrowing. Reserve the rest of a $3,000 account. |
| Exit | Close the future at 06:00 UTC on its scheduled expiry Friday. Sell the remaining BTC at 06:03. Value unsellable dust at zero. |
| Costs | 8 bp per futures execution. Spot 12 bp per execution, comprising [10 bp standard commission](https://www.binance.com/en/support/faq/detail/115000429332) and 2 bp slippage. Approximately 40 bp combined. |
| Benchmark | Earn the entry-date cash hurdle on $1,000 for the same days. Remaining account cash is identical in both portfolios. |
| Periods | July 2020–December 2023, then January 2024–August 2026. Only completed positions count. |
| Resampling | Calendar half-years, keeping all execution legs and fees together. Empty halves contribute zero. |

Use the exchange's [inverse contract P&L formula](https://www.binance.com/en/support/faq/detail/360039304272). For short face value \(D\), the BTC gain before fees is \(D(1/F_{\rm exit}-1/F_{\rm entry})\).

Replay collateral and maintenance requirements throughout. A liquidation counts as a loss. Missing data needed to establish solvency invalidates the test.

Closing early avoids relying on conflicting descriptions of the delivery averaging window in the [quick guide](https://www.binance.com/en/support/faq/detail/d33f37e2c7fe4da3b35ffc904e8fbab5) and [settlement instructions](https://www.binance.com/en/support/faq/detail/a3401595e1734084959c61491bc0dbe3). The actual remaining basis at exit belongs in P&L.

**Principal risks:** exchange failure, stablecoin impairment, transfer delays and residual exposure between fills. I assume USDT equals one dollar for the historical calculation. That assumption leaves important tail risk unmeasured.

## B. Passive execution before a compulsory market exit

**Purpose.** Measure whether the same exposure can be closed more cheaply. This is a paired execution experiment.

| Item | Locked rule |
|---|---|
| Universe | Binance BTCUSDT perpetual. |
| Clock and position | Every UTC calendar day, buy 0.005 BTC at the 12:00 minute open. Both implementations make this identical purchase. |
| Control | Sell at the 13:00 minute open with a market order. |
| Candidate | At 13:00 submit a post-only sell limit at the 12:58 close multiplied by 1.0002, rounded upward to the next whole dollar. |
| Fill | Count a maker fill at the limit only if the 13:00 open is below the limit and the minute high exceeds it by at least 1 bp. |
| Failure | Otherwise cancel and sell at the 13:01 open. Include unfavorable missed fills without exception. |
| Costs | 8 bp per market execution, 3 bp per maker execution including an additional 1 bp allowance. Include actual funding in both records. |
| Score | Difference in net exit proceeds divided by the control's uncharged exit value. Average daily differences within each month. |
| Periods | January 2020–December 2023, then January 2024–August 2026. |
| Resampling | Whole calendar months, paired across implementations. |

[Binance's order documentation](https://www.binance.com/en/support/faq/detail/360033779452) confirms that a post-only order that would execute immediately is canceled.

I simulated 400,000 two-minute price paths with independent Gaussian minute changes of 12 bp standard deviation, a 2.25 bp effective limit distance and a continuous Brownian path within the execution minute.

| Simulation result | Value |
|---|---:|
| Maker fill fraction | 24.4% |
| Saving per attempted exit | 0.97 bp |
| Daily standard deviation | 11.70 bp |

The assumed volatility is illustrative. Minute candles cannot establish queue position, latency or actual acceptance. A successful historical result requires a forward fill audit before deployment.

This experiment creates artificial orders solely to measure execution. Do not trade that artificial strategy with money. Apply the finding only to genuine scheduled exits.

## C. Earn interest on a genuinely idle reserve

**Purpose.** Recover a predictable account expense when the broker pays zero interest.

| Item | Locked rule |
|---|---|
| Universe | BIL, the US 1–3 month Treasury bill ETF. |
| Decision | For each January and July, read the latest DGS3MO observation dated on or before the preceding December 15 or June 15, respectively, released before the first trading session. |
| Entry condition | Annual yield at least 0.50%. Otherwise remain in cash. |
| Entry | Buy 20 whole shares at the first trading day's 11:00 New York minute open. |
| Exit | Sell at 11:00 on the last trading day of the same calendar half-year. No intermediate trades. |
| Income | Credit actual cash distributions on payment dates. No reinvestment. Use unadjusted prices and corporate actions. |
| Costs | 1 bp each way. Fund expenses are already reflected in performance. |
| Benchmark | Identical dollars held in a zero-interest broker balance. |
| Periods | 2016–2021 and 2022–2024. |
| Resampling | Entire calendar half-years. Keep distributions and both trades in the same block. |

I checked the first-period trigger dates against the [free DGS3MO table](https://fred.stlouisfed.org/data/DGS3MO). Seven of twelve half-years qualify using the published historical table. Confirm the original vintages in the platform.

The approximate half-year gain at a 3% yield is 150 bp, less 7 bp fund expenses and 2 bp trading cost.

This requires genuinely idle capital. If the broker already pays competitive interest, discard the idea.

# 4. Power and the decision to count a test

I assume directional, one-sided tests. The first period must clear 5%. The combined sample must clear 0.16%.

For small samples, enumerate every possible sign reversal of whole paired blocks. The statistic is the sum of net advantages. Include the observed assignment when calculating the p-value.

For the monthly execution experiment, use 99,999 random block-sign assignments plus the observed assignment, with a fixed seed of 1.

The power calculation assumes independent Gaussian block advantages with a common mean and standard deviation. I calculated the small-sample thresholds by simulation of the exact sign-reversal test. For the larger monthly sample I used a paired Student t approximation. The joint calculation retains the first period inside the combined sample.

**All volatility figures below are planning assumptions.** They need validation on permitted data.

| Rule | Independent blocks, first + second | Assumed block SD | Gain for 50% chance at first gate | Gain for 50% chance at combined gate | Gain for 50% chance at both gates | Forecast |
|---|---:|---:|---:|---:|---:|---:|
| A. Dated Bitcoin carry | 6 + 4 active halves | 60 bp | 49 bp | 90 bp | **90 bp** | 100 bp |
| B. Passive exits | 48 + 32 months | 2.5 bp per monthly mean | 0.60 bp | 0.85 bp | **0.86 bp** | 0.97 bp |
| C. Idle cash | 7 + 5 active halves | 50 bp | 36 bp | 55 bp | **55 bp** | 69 bp first-period yield proxy, 141 bp forward scenario |

### Why the Bitcoin probability is only 28%

The smallest possible one-sided sign-reversal p-value with \(n\) nonzero blocks is \(2^{-n}\).

Nine observations can never clear 0.16%. Ten observations require every observation to be positive.

With ten active halves, expected gain of 100 bp and volatility of 60 bp, simulated joint power is approximately **61%**.

There are only twelve complete potential half-years across the specified Bitcoin history. Assuming an independent 75% chance of finding an eligible trade in each half, the probability of obtaining at least ten observations is 39%. Averaging the exact test's power across feasible counts gives approximately **28% overall**.

At a 50% opportunity frequency, overall power falls to approximately 1%.

For execution, halving the forecast saving to 0.5 bp reduces estimated power from 64% to about 11%.

For cash, I separately simulated the weaker first-period yield environment and a second period with mean 141 bp and volatility 100 bp. Estimated joint power was 75%. Persistent rate regimes make that estimate optimistic.

# 5. The plain alternative

**My recommendation is to count Bitcoin carry only if the first period contains at least five qualifying independent halves and the collateral history can be reconstructed reliably.** Fewer than five make the first gate mathematically impossible under the specified judge.

Run execution and cash management as operational improvements. Keep their results separate from the search for predictive returns.

Implement order cancellation wherever simultaneous opposing instructions already exist. Do not resurrect a losing strategy simply to create orders that can be canceled.

If the Bitcoin opportunity proves too infrequent, I would spend **zero further counted tests** from this list.

The strongest alternative for a few-thousand-dollar account is then cheap diversified exposure, interest on idle capital, careful execution, and continued observation of unusual corporate transactions. Preserve the sealed data for an idea with an identifiable payer, sufficient independent observations and a comfortable margin over trading costs.