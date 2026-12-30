# T27 — Adversarial review

**The month-end Treasury effect survives. Its statistical clearance is fragile, and its usefulness to a small account is questionable.** I would not put money into it yet.

I independently reconstructed all 588 trades, verified the locked code hash and reproduced every recorded annual result. All calculations stop at December 2024.

## 1. Arithmetic

`lab/stocks/bonds.js` is substantially correct.

The bond calculation discounts 20 semiannual payments. It includes accrued interest through the fractional discount period, captures convexity and counts weekends correctly. Friday to Monday earns three calendar days of interest.

There are three approximations.

- It creates a fresh ten-year par bond every day and adds daily returns. A real trader holds the same security. Actual coupon periods also vary in length.
- DTB3 is quoted as a discount on face value. The return on money invested is slightly higher. For a 91-day bill with decimal discount rate \(d\), the daily return is approximately \(d/(360-91d)\). [Treasury pricing conventions](https://treasurydirect.gov/marketable-securities/understanding-pricing/)
- The comparison uses three average trading days from the preceding 1,250 sessions. Those span 4.39 calendar days on average. T27 spans 3.96.

I repriced one unchanged bond across each holding period and corrected the bill calculation.

| Monthly excess, bp | 1976–2015 | 2016–24 | Combined |
|---|---:|---:|---:|
| Recorded net | 13.00 | 22.11 | 14.67 |
| Corrected net | 12.91 | 22.07 | 14.60 |
| Recorded advantage over ordinary days | 9.80 | 20.93 | 11.85 |
| Advantage matching weekday and calendar length | 9.77 | 20.20 | 11.68 |

The arithmetic does not explain the profit. With yields held unchanged, interest minus bills and costs would have lost **0.45 bp a month** overall.

## 2. A genuine look-ahead error

`bonds.js` constructs its entry calendar from the completed yield history. It knows which future observations will be missing. The leak test in `clock.js` changes numeric values while preserving dates and the previously constructed calendar. It cannot detect this fault.

Two examples matter.

| Month | Selected entry | Entry using the expected calendar | Recorded net | Corrected net |
|---|---|---|---:|---:|
| September 1985 | Sep 24 | Sep 25 | +15.4 bp | −22.4 bp |
| October 2012 | Oct 25 | Oct 26 | +128.5 bp | +55.1 bp |

Hurricane Gloria disrupted trading on September 27. Hurricane Sandy caused the October 30 bond closure, announced on October 29. Neither closure was known at the selected entry. [Gloria](https://www.latimes.com/archives/la-xpm-1985-09-28-fi-17558-story.html) · [Sandy announcement](https://s201.q4cdn.com/767283836/files/doc_news/2012/10/a03fe3b5-859d-421b-96cb-b4aa8166d101.pdf)

Correcting both reduces the pooled return to **14.48 bp**. Earlier May 1978 and 1979 also contain unusual holiday gaps. Their advance schedules remain unverified.

All 108 later entry and exit pairs agree with the exchange calendar and all four funds. No selected Treasury observation lacked a corresponding bill quote.

## 3. Does the effect exist in something you can buy?

DGS10 is a fitted par yield based on indicative bid quotations around 3:30 p.m. It cannot guarantee a fill. Treasury changed its interpolation method on December 6, 2021. [Treasury methodology](https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics/treasury-yield-curve-methodology)

New ten-year notes normally arrive midmonth. Other maturities arrive near month-end and can affect the fitted curve. [Auction schedule](https://treasurydirect.gov/auctions/when-auctions-happen/)

I tested dividend-adjusted fund prices directly. Each result below deducts bills and **4 bp round trip**, an assumed retail execution cost.

| 2016–24, 108 months | Close to close, bp | 95% block interval | Open to open, bp | Correlation with T27 |
|---|---:|---:|---:|---:|
| IEF | +17.9 | +4.4 to +28.9 | +9.4 | 0.975 |
| TLT | +30.6 | +6.1 to +51.0 | +15.7 | 0.908 |
| SHY | +1.1 | −1.4 to +3.3 | −1.0 | 0.731 |
| SPY | +12.2 | −21.3 to +45.7 | +18.6 | −0.070 |

Open-to-open uses the same dates and requires an earlier decision. Moving both executions to the following open leaves IEF just **7.0 bp** across 107 trades.

IEF earned 19.1 bp before the curve change and 15.7 afterward. T27 earned 23.3 bp in new ten-year issue months and 21.5 in other months during the later period.

**My inference:** interpolation, coupon accounting and issue switches cannot plausibly explain most of the effect. Execution time matters considerably.

## 4. The statistical attack

The register contains 31 locks, including two withdrawals, and seven first-period survivors. The judge correctly counts them. It requires both profitability and superiority to ordinary days.

I independently implemented the circular studentized block bootstrap with one million draws and a different random generator. I also tested calendar-year averages separately.

| Period | Months | Net bp | 95% block interval | Registered p | My block p | My p versus ordinary days | Required p |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1976–2015 | 480 | 13.00 | 4.2–21.4 | .00325 | .00279 | .01305 | .05000 |
| 2016–24 | 108 | 22.11 | 7.0–37.3 | .00490 | .00482 | .00593 | .00714 |
| Combined | 588 | 14.67 | 7.0–21.9 | .000242 | .000224 | .00147 | .00161 |
| 2019–24 | 72 | 20.91 | 0.3–45.7 | — | .02382 | .02887 | — |
| 2020–24 | 60 | 19.03 | −4.8–50.3 | — | .05159 | .05711 | — |

All p-values are one-sided. Blocks are 12 months, shortened to nine and seven for the final two rows under the judge's rule.

**The headline p-value conceals the weaker test.** Matching ordinary days by weekday and calendar length gives pooled p = .00180. Increasing cost from 2 to 3 bp gives p = .00297. Both miss the required .00161.

The result survives several other attacks.

- Monthly lag-one correlation is 0.048 overall. Testing 49 annual averages gives p = .00011 for net profit.
- Removing the five best months leaves 11.64 bp monthly. Removing the best year leaves 13.59.
- Removing 1987, 1998, 2008, 2009, 2020 and 2022 leaves 13.26 bp across 516 months.
- All six years from 2019 through 2024 were positive. Only 38 of their 72 months won. An exact annual sign test gives p = .015625.

### The largest statistical objection

[Hartley and Schwarz](https://ssrn.com/abstract=3440417) studied a related zero-coupon Treasury strategy using 1990–2018. Those 348 months overlap both laboratory periods. The paper was public in November 2019.

| Sample | Months | T27 net bp/month |
|---|---:|---:|
| Before the paper's sample | 168 | +2.99 |
| Inside its sample | 348 | +19.02 |
| After its sample | 72 | +20.91 |
| All months outside its sample | 240 | +8.37 |

Outside the published sample, the annual-average test gives p = .074. The 31-test correction cannot account for searches conducted by other researchers before this rule was selected.

## 5. What a $3,000 account could earn

These are annualized arithmetic gains above bills, before tax. Drawdowns include daily closing marks, expressed against fixed starting capital. Sharpe is annualized monthly excess return divided by volatility.

| Implementation | Annual gain | Dollars/year | Worst month | Peak loss | Sharpe |
|---|---:|---:|---:|---:|---:|
| IEF, 4 bp | 2.15% | $64 | −1.27% | −2.83% | 0.99 |
| IEF, 4 bp plus $1 each side | 1.35% | $40 | −1.34% | −3.57% | 0.62 |
| TLT, 4 bp | 3.67% | $110 | −2.97% | −8.34% | 0.85 |
| IEF CFD, modeled | 1.02% | $31 | −1.36% | −3.87% | 0.47 |
| Short ten-year yield future, modeled | 6.56% | $197 | −4.50% | −12.50% | 0.61 |

Fund and CFD estimates cover 2016–24. The CFD assumes the paid IEF costs plus 2.5% annual financing above cash. The futures illustration covers 2022–24, using DGS10 changes, $10 per yield basis point and $5 round trip. Actual futures prices, rolls, margin and CFD quotations were unavailable. [CME specifications](https://www.cmegroup.com/articles/2024/micro-treasury-futures-vs-yield-futures.html)

**Idle cash can destroy the economics.** Without interest between trades, IEF's advantage over continuously holding bills falls to $12 annually. With $1 commissions each side, it becomes **−$12**.

The profit comes overwhelmingly from falling yields. IEF's correlation with yield changes was −0.979. Its estimated return after removing that exposure and costs was −2.65 bp monthly.

Timing nevertheless added value historically. A continuous 14.3% IEF allocation, matching average time invested, lost 0.19% annually against bills. T27 earned 2.15%, with more than twice the volatility. Existing bondholders already capture the month-end move. Increasing exposure introduces additional duration risk.

## 6. Is it fading?

### T27 monthly net return by year

Each cell contains the average of 12 trades, in bp.

| Decade | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1970s | — | — | — | — | — | — | 6.7 | −18.4 | −17.8 | −23.3 |
| 1980s | 6.5 | 15.3 | 18.6 | −30.0 | −27.5 | 29.4 | 37.3 | −28.3 | 47.7 | 25.6 |
| 1990s | 33.3 | 42.0 | 4.5 | −3.3 | −22.1 | 39.8 | −13.6 | 23.3 | 64.3 | −37.2 |
| 2000s | 12.3 | 66.3 | 39.3 | −8.4 | −2.6 | 16.1 | 5.2 | 25.6 | 53.9 | −10.1 |
| 2010s | 51.1 | 20.3 | 39.7 | −1.4 | 24.3 | 15.5 | 35.1 | 6.1 | 32.3 | 30.3 |
| 2020s | 38.0 | 8.9 | 31.1 | 3.2 | 14.1 | — | — | — | — | — |

### Daily excess around month-end

Basis points above bills, before transaction costs. Day zero is the final close. Each row measures the return ending on that day. Each period excludes observations crossing its ending boundary.

| Trading day | 1976–2015 | 2016–24 | IEF 2016–24 |
|---:|---:|---:|---:|
| −10 | 5.04 | −2.93 | −2.89 |
| −9 | 1.40 | −3.84 | −4.05 |
| −8 | 0.87 | −13.19 | −12.05 |
| −7 | 0.44 | −1.30 | 1.02 |
| −6 | −1.67 | 8.64 | 6.63 |
| −5 | −3.78 | −1.05 | −1.22 |
| −4 | −1.50 | −0.19 | 0.85 |
| −3, entry | −1.25 | −1.00 | −2.09 |
| **−2** | **−0.37** | **13.10** | **12.41** |
| **−1** | **5.47** | **0.78** | **1.63** |
| **0, exit** | **9.90** | **10.23** | **7.87** |
| +1 | −2.04 | −2.23 | −1.03 |
| +2 | 2.75 | 5.59 | 4.58 |
| +3 | −1.63 | −4.79 | −3.01 |
| +4 | 1.73 | −4.42 | −4.54 |
| +5 | −0.99 | −9.83 | −8.48 |
| Observations through day zero | 480 | 108 | 108 |
| Observations after day zero | 479 | 107 | 107 |

The final day remains remarkably similar. Some profit appears to have moved earlier. T27 earned 25.7 bp monthly in 2019–21 and 16.1 in 2022–24. IEF's corresponding decline was only 1.2 bp.

Crowding is plausible. These observations cannot establish it.

## Verdict — *stands with limits*

The two strongest reasons are:

1. **The effect survives in actual funds.** Independent arithmetic, dividend-adjusted prices and crisis exclusions all support a genuine historical pattern.
2. **The evidence for a profitable retail implementation is insufficient.** Published-sample overlap, calendar leakage, cost sensitivity and idle cash substantially weaken the case.

**The exact test I would demand before investing:** lock IEF alone for the first 120 consecutive sealed months. Use the exchange calendar available at 11 a.m. on the decision day, including announced early closes. Never backdate an entry after an unexpected closure. Use closing-auction prices, actual dividends, a minimum 4 bp round-trip cost plus commissions, and the account's actual idle-cash yield.

Evaluate once, after 120 months. Require at least 10 bp monthly above bills, annualized Sharpe above 0.7, maximum daily drawdown below 6%, and one-sided p below .025 against both bills and a continuous 14.3% IEF allocation. Use one million studentized 12-month block resamples.

No alternative windows, leverage, substitutions or interim selection. Failure of any condition ends the proposal.