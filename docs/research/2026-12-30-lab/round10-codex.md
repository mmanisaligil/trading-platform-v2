**I would spend no new counted test yet.** The strongest independent candidate is stock–bond rebalancing, but its statistical power is poor.  
**Treasury auctions survive as a mechanism.** The modern ten-year auction effect is probably worth only 5 bp per auction after costs.  
**Long Treasury funds offer more dollars per trade.** They largely duplicate the existing month-end position.  
**Corporate bonds offer a genuinely different premium.** The older evidence suggests only 6 bp net per month in a retail fund.  
**The binding constraint is the second period.** Nine years of monthly trades require approximately 0.82 annualized Sharpe for even odds of passing that gate.

## 1. The shortlist

All returns below are basis points per bet. My estimates for 2016–2024 are forecasts informed by published evidence, **not fresh backtests**. Correlations are judgments about monthly strategy profits, including inactive days.

| Candidate | Published measurement, before costs unless stated | My net estimate | Bets/year | Correlation with existing trade |
|---|---|---:|---:|---:|
| Ten-year Treasury auction, short before and long after | 23.8 bp in 1980–2008, five days each side. Much weaker subsequently. | +5 | 12 | −0.1 to +0.1 |
| Monthly stock–bond rebalancing, buy the laggard | Published combined futures strategy earned 9.92% annually in 1997–2023. Calendar component discussed below. | +18 outright, +10 versus equal weights | 12 | +0.2 to +0.5 |
| Quarter-end version | Stronger predictive coefficient in quarter-ending months, 1997–2023. | +20 outright, +12 incremental | 4 | +0.1 to +0.3 |
| TLT, final three sessions | Approximately 39 bp gross monthly, 1999–2019, including simulated early history. | +30 | 12 | +0.85 to +0.95 |
| Investment-grade corporate bonds, last session through third of next month | Approximately 10 bp gross, 1989–2005. Newer research finds distinct credit-spread compression. | +6 | 12 | +0.2 to +0.5 |
| S&P 500 additions, announcement to inclusion | Median excess return fell from 832 bp in 1995–1999 to −4 bp in 2011–June 2021. | −10 or worse | About 18 | Near zero |

I assume liquid ETF execution at the specified costs. Short positions require available borrow. Estimates for auctions are optimistic because they exclude borrowing expenses.

## 2. Treasury auctions

**Yes, there is a clean calendar outside the final three sessions. No, I would not count it.**

Primary dealers face a genuine obligation. The [New York Fed's 2010 operating policy](https://www.newyorkfed.org/markets/pridealers_policies_100111.html) requires competitive participation in every auction for at least their proportional share. They have discretion over bidding prices and actual allocations. Holding unwanted inventory consumes capital. Selling existing securities before issuance and distributing new supply afterward produces the concession.

The distinction matters because a dealer need not win its entire bid. Other buyers can increasingly absorb supply.

[​Lou, Yan and Zhang, 2013, Table III](https://personal.lse.ac.uk/LOUD/Shocks.pdf#page=34) report the following differences between returns after and before auctions, January 1980–June 2008.

| Days on each side | Two-year | Five-year | Ten-year |
|---|---:|---:|---:|
| 1 | 3.68 | 1.98 | 8.61 |
| 3 | 6.15 | 16.86 | 26.37 |
| 5 | 8.89 | 22.54 | 23.84 |
| 10 | 9.20 | 22.77 | 32.45 |

These are gross returns. The five-day ten-year result had a t-statistic of just 1.78 across 132 auctions.

**The decisive follow-up** is [Fleming, Liu and Nguyen, New York Fed Staff Report 1188](https://www.newyorkfed.org/research/staff_reports/sr1188). Its data end in July 2024. The authors explicitly revisit the original daily result.

| Ten-year auction | 1991–2006 | 2007–2014 | 2015–2024 |
|---|---:|---:|---:|
| Five-day pre/post yield pressure, bp | 1.545 | 4.446 | 1.174 |
| Intraday pre/post price pressure, bp | 12.158 | 15.833 | 5.373 |

Sources are [Appendix Table A2](https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr1188.pdf#page=62) and [Table 3](https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr1188.pdf#page=47). The modern daily estimate is statistically insignificant.

**My calculation.** With duration eight, 1.174 bp of yield pressure implies 9.4 bp of price return. Two IEF round trips consume 4 bp. That leaves **5.4 bp**, or 0.65% annually before borrow. The intraday version leaves approximately 1.4 bp.

The ten-year auction occurs around midmonth. [Regular first reopenings began in 2003](https://home.treasury.gov/news/press-releases/js581), and [second reopenings began in January 2009](https://home.treasury.gov/news/press-releases/hp1237). Two- and five-year auctions have much greater overlap with the existing trade.

**Data check.** [TreasuryDirect's archive](https://treasurydirect.gov/auctions/auction-previous-announcements-results/) provides announcements and results from July 1998 for nominal securities. I verified the [May 6, 2015 announcement](https://home.treasury.gov/news/press-releases/jl10045), the [May 13 result](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2015/R_20150513_1.pdf), and the corresponding [daily ten-year yields](https://fred.stlouisfed.org/data/DGS10). May 6, 13 and 20 yielded 2.25%, 2.27% and 2.26%. All three dates avoid month-end. The result itself is unnecessary for the trade.

## 3. Stock–bond rebalancing

**The most interesting independent research question.**

A pension or balanced fund with a fixed equity allocation sells stocks after relative equity gains and buys them after relative losses. Calendar mandates impose a deadline. Managers retain discretion over execution days and can use futures. The timing constraint is consequently weaker than a Treasury auction.

[Harvey, Mazzoleni and Melone](https://www.nber.org/papers/w33554) study this directly. The accessible [working-paper text, Tables 2–4 and 7](https://www.scribd.com/document/900311659/Unintended-Consequences-of-Rebalancing-2025) contains three important distinctions.

* In September 1997–March 2023, a one-standard-deviation calendar imbalance predicted about 17 bp of adverse next-day equity return and 2.4 bp of favorable bond return during the relevant window.
* Their complete strategy earned 9.92% annually with 9.20% volatility and a gross Sharpe of 1.08. Their estimated Sharpe after futures trading costs remained near one. It combines daily allocation thresholds, month-end positioning and a reversal trade.
* Their longer investigation used US equity returns and reconstructed Treasury returns from June 1961. The calendar interaction coefficient was −0.0284 before September 1997, with standard error 0.0596. Subsequently it was −0.2569, with standard error 0.0670.

That last finding undermines the value of adding decades of older observations. The institutions generating the effect changed considerably.

### What can actually be replicated?

Calculate the month-to-date S&P return \(s\) and approximate ten-year bond return \(b\). The drift of the equity weight from 60% is

\[
d=\frac{0.6(1+s)}{0.6(1+s)+0.4(1+b)}-0.6.
\]

Buy IEF when \(d>0\). Otherwise buy SPY. This captures the calendar signal's direction without a futures account or leverage.

**My calculation.** Using the paper's long-history late-period regression, a calendar-weight standard deviation near 0.64 percentage points, and a normally distributed signal gives an indicative three-day incremental return of

\[
3(0.2569-0.0573)(0.0064)(0.798)/2
=15.3\text{ bp}.
\]

The division by two reflects buying the laggard versus an equal-weight portfolio. This calculation assumes persistent direction and comparable daily predictability. Allowing for delayed inputs and proxy error, I would budget **10 bp incremental**, plus an assumed 10 bp unconditional three-day portfolio return, less 2 bp execution.

I found no separately reported net return for this exact calendar-only, two-input ETF rule. The 9.92% result cannot be assigned to it. There is also no permissible post-publication market sample for the 2025 paper.

Quarter-end concentrates the pressure, but the calendar coefficient in Table 2 increases only modestly from the second to third month of each quarter. Giving up two-thirds of the observations is unattractive.

## 4. Extensions of the bond trade

### Long government bonds

[Hartley and Schwarz, Table 7](https://www.kristaschwarz.com/EOM.pdf#page=33) find approximately 25, 12 and 8 bp on the final three individual sessions for thirty-year on-the-run bonds during 1990–2018, controlling for nearby auctions. Their evidence also implicates insurers' purchases.

[Allocate Smartly's October 2019 study](https://allocatesmartly.com/predictable-end-of-month-treasury-etf-returns/) reports 13 bp per day for TLT on those sessions versus 1 bp otherwise. It substitutes an index before the fund's 2002 launch and excludes transaction costs. My arithmetic gives approximately 37 bp per month after 2 bp. I would budget 30.

The [free thirty-year yield table](https://fred.stlouisfed.org/data/DGS30) answered anonymously. It begins February 1977 and has a February 2002–February 2006 interruption.

**Verdict:** More duration amplifies profit and noise together. Require superiority to a volatility-matched ten-year position. I would expect little residual gain.

### Other countries

[Jalonen, Vähämaa and Äijö](https://www.sciencedirect.com/science/article/abs/pii/S0275531909000178) find modest positive final-day effects in German and US government bonds over 2001–2006.

A later [study of benchmark duration extensions](https://ssrn.com/abstract=7601879) reports 1.19 duration-scaled bp on final trading days versus 0.07 otherwise. A [research summary](https://www.quantseeker.com/p/weekly-research-recap-02f) identifies US and German futures over 2003–2024. The effect clustered around index pricing and partly reversed afterward. These are gross, duration-normalized measurements.

That is useful evidence for the mechanism. Different monetary policies provide diversification, though common benchmark rules and global rate shocks remain.

The [Bundesbank series catalogue](https://www.bundesbank.de/en/statistics/money-and-capital-markets/interest-rates-and-yields/daily-yields-of-current-federal-securities-772220) opened anonymously. Its actual historical data endpoint did not return observations through my available tools. I cannot certify a qualifying German dataset or translate the finding into a retail ETF return.

### Investment-grade corporate bonds

Index conventions accumulate coupon and principal cash until monthly reinvestment. Funds tracking those benchmarks have an incentive to spend that cash together.

An unusually useful early result comes from [McConnell and Xu, Table 6](https://doczz.net/doc/8825223/equity-returns-at-the-turn-of-the-month---purdue-e-pubs). During 1989–2005, the investment-grade corporate index earned 2.5 bp daily over the last session and first three of the next month, versus −0.5 bp otherwise. The difference had a t-statistic of 2.16.

That implies approximately **10 bp gross and 6 bp after a 4 bp LQD round trip**. High yield showed much weaker evidence.

[Sialm, Shin and Zhu](https://seanshin.com/research) subsequently document spread compression using 2011–2024 investment-grade data. Their [original abstract](https://ssrn.com/abstract=5763762) estimates approximately four yield bp. At seven years of spread duration that represents roughly 28 price bp, before costs. The window, bond-level measurement and interest-rate exposure differ from the older test.

[Daily Moody's Baa yields](https://fred.stlouisfed.org/data/DBAA) answered anonymously back to 1986. [Historical Fed releases](https://www.federalreserve.gov/releases/h15/20120103/) establish publication dates. These offer a rough spread proxy, with different maturity and credit composition from LQD. I could not certify a complete pre-2016 daily LQD total-return file.

**Verdict:** The credit component offers potentially independent evidence. A long LQD trade still includes Treasury duration. The older result is too small, and the stronger bond-level result needs an investable replication.

## 5. Another forced buyer that failed

S&P 500 trackers must acquire newly admitted shares by the effective close to minimize tracking error. This is an excellent mechanism with a disappointing history.

[S&P Dow Jones Indices' study](https://www.spglobal.com/spdji/en/research/article/what-happened-to-the-index-effect-a-look-at-three-decades-of-sp-500-adds-and-drops/) finds median announcement-to-effective-date excess returns of 8.32%, 3.64% and −0.04% in 1995–1999, 2000–2010 and 2011–June 2021 respectively.

I verified an [archived December 2010 announcement](https://www.prnewswire.com/news-releases/standard--poors-announces-changes-to-us-indices-111631204.html) with publication time and effective date. Individual releases are public. A complete historical event list with delisted-stock prices remains unverified.

The announcement return may also be inaccessible. With 10 bp stock costs, reject.

## 6. Exact specifications considered

These are the two definitions I would preserve in the research record. **Neither earns authorization for a counted test.** Their windows come from the original auction work and the existing three-session convention.

| Decision | Auction | Stock–bond rebalancing |
|---|---|---|
| Instrument | IEF, fixed equal notional on both legs | SPY or IEF, fully invested, long only |
| Calendar | Nominal ten-year auctions including reopenings. Use latest Treasury schedule public by noon ET five exchange sessions beforehand. Freeze the date then. | Published NYSE calendar, including scheduled shortened sessions. Let E be the final session. |
| Signal | Calendar only. Skip if any holding session falls in either month's final three sessions. | At 8 p.m. ET on E−4, use the latest publicly released ten-year observation and S&P close on that same date. Compare with the last common observation of the preceding month. |
| Bond approximation | Eight times yield decline, plus accrued annual yield times calendar days/365. Reverse sign for short. | Same approximation, with yields in decimals. Use the 60/40 formula above. |
| Execution | Short at A−5 close, reverse at auction-day close, exit A+5 close. | Buy at E−3 close, exit E close. Zero imbalance selects SPY. |
| Cost | 4 bp total, before borrow | 2 bp total |
| Simpler benchmark | Long IEF only from A to A+5, charged 2 bp | Half SPY and half IEF over identical dates, charged 2 bp |
| First period | 2004–2015 | 1976–2015 |
| Second period | 2016–2024 | 2016–2024 |
| Resampling | Circular blocks of 12 calendar months | Circular blocks of 12 calendar months |

Use historical index and yield proxies in period one and actual ETF total returns in period two. Test both net profits and paired benchmark differences. Resample centered monthly observations together, retaining inactive months.

Treasury publishes [advance schedules](https://treasurydirect.gov/auctions/how-auctions-work/). Use dated [historical H.15 releases](https://fraser.stlouisfed.org/title/h15-selected-interest-rates-86?browse=1970s) for signal availability. The [Fed's release history](https://www.federalreserve.gov/feeds/h15.html) documents the change to daily 4:15 p.m. publication in 2016. A yield observation date alone does not establish availability before an ETF close. Skip unverified signals.

## 7. Power and published searching

I assume one-sided tests. For volatility \(\sigma\) and independent observations \(N\), the true mean giving approximately 50% power at one gate is \(z\sigma/\sqrt N\). The three critical values are 1.645, 2.450 and 2.948.

These are optimistic planning calculations. Serial dependence, surviving filters and uncertain historical publication dates reduce effective sample sizes.

| Rule | Assumed bet SD, bp | Independent bets first / second | First hurdle, bp | Second hurdle, bp | Combined hurdle, bp | Expected net, bp |
|---|---:|---:|---:|---:|---:|---:|
| Auction | 154 | 124 / 108 | 22.7 | 36.3 | 29.8 | 5 |
| Monthly laggard | 160 | 480 / 108 | 12.0 | 37.7 | 19.5 | 18 |
| Monthly laggard minus benchmark | 114 | 480 / 108 | 8.6 | 26.9 | 13.9 | 10 |
| Quarterly incremental | 114 | 160 / 36 | 14.8 | 46.6 | 24.0 | 12 |
| Long Treasury | 160 | 396 / 108 | 13.2 | 37.7 | 21.0 | 30 |
| Corporate proxy | 80 | 360 / 108 | 6.9 | 18.9 | 10.9 | 6 |

Auction volatility is inferred from the original five-day estimate, adjusted t-statistic and observation count. Stock–bond volatility is approximated from Harvey's reported annual futures volatilities. Long Treasury and corporate volatilities are planning assumptions. Auction counts are pre-filter ceilings.

Accounting for the shared first-period observations, my normal-model calculation gives **30.9 bp** for even odds of jointly passing the auction's first and combined gates. The comparable monthly incremental figure is **13.9 bp**. Including the second gate raises these to approximately 38.9 and 26.9 bp respectively, before requiring a second benchmark test.

| Research family | Published history already examined | Entire untouched years through 2024 |
|---|---|---:|
| Treasury auctions | Original 1980–2008, subsequent 1991–July 2024 | 0 |
| Stock–bond rebalancing | June 1961–March 2023 in Harvey's longer investigation | At most 1. Only 2024 lies wholly outside that paper. None certified outside all published searches. |

**Research limitation.** I verified public HTML data and release examples without credentials. The sandbox blocked Anydoc installation. For PDF-only tables I relied on indexed search extracts, and for Harvey and McConnell–Xu I also inspected accessible HTML reproductions. I did not run the platform's backtests or use sealed-period returns.

## Decision

Keep the existing Treasury result as the reference. Treat TLT and foreign government bonds as corroboration. Keep corporate reinvestment and calendar rebalancing on the research list.

**Save test 32.** The evidence for forced trading is substantially better than the evidence for an additional, independent retail profit large enough to survive all three statistical gates.