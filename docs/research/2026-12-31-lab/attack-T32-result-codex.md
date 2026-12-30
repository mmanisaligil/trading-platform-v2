**Verdict: T32 stays failed.** The calculation holds up. The explanation is much weaker, and the difference between earning at the closing price and earning at a price you could actually trade is enormous.

## 1. Independent reconstruction

I wrote a separate Python calculation from the description, including the 26 funds, calendar, bond pricing and turnover. I imported no lab code and used no observations after 2024.

| Result | 1997–2010 | 2011–2024 |
|---|---:|---:|
| Trading days | 3,322 | 3,495 |
| Gross bp/day | 3.531 | 2.297 |
| Net bp/day | 3.154 | 1.957 |
| Daily scatter, bp | 62.20 | 48.18 |
| Chance probability | 0.0150% | 0.6366% |

All 28 yearly figures agree at the recorded precision. The pooled probability also agrees, at 0.00368%.

**Three data concerns emerged.**

- On October 13 and November 11, 2008, stocks traded while Treasury yields were absent. The first included an 11.58% stock rally. T32 combines these moves with the following session. Carrying the previous yield across bond holidays as a diagnostic reduces September 2008–March 2009 gains from 48.2% to 39.4%, summed without compounding.
- On February 26, 2009, the seven-year yield jumped 30 bp while five- and ten-year yields rose just 1 and 3 bp. This looks like a discontinuity. Reconstructing seven-year yields throughout from those neighbouring maturities still gives 3.13 and 1.87 bp/day.
- December 22, 2000 repeats the previous S&P close despite a 3.09% rise in the French market series. Substituting that market return reduces the first period to 3.11 bp/day.

August 2011 and March 2020 have complete coverage. Independent stock and bond comparisons support the large moves. The gains survive these data checks.

## 2. Forced buying or reversal?

I matched each period's average absolute position and charged 2 bp per change in position. Scaling divides the preceding move by its trailing 21-day scatter.

| Net bp/day | First | Second |
|---|---:|---:|
| T32 | 3.15 | 1.96 |
| Reverse yesterday's direction | 1.27 | 0.13 |
| Reverse five-day direction | 0.55 | 1.43 |
| Reverse yesterday's move proportionally | 4.65 | 4.89 |
| Reverse five-day move proportionally | 4.14 | 2.77 |
| Yesterday, scaled | 1.71 | 1.47 |
| Five days, scaled | 1.96 | 1.78 |

The unscaled proportional rules take much greater risk. Scaled five-day reversal has almost identical scatter to T32 in the second period.

I fitted T32's positions to eight ordinary reversal comparisons using the first period alone. The unexplained position subsequently earned **0.12 bp/day**, with a 95% block-bootstrap interval of **−1.09 to +1.36**.

The last-five-days component earned 10.8 bp per month in the second period. Moving the calendar by −10, −5, +5 and +10 sessions gave −5.0, +0.7, −8.0 and −0.7 bp. The real calendar's advantage over their average was 14.1 bp, with a 95% interval of −5.2 to +34.1.

There is some evidence for calendar timing. Forced institutional rebalancing remains unproven.

## 3. What $10,000 could earn

The repository's adjusted SPY and IEF histories begin in 2016. Earlier years require proxies.

I assumed commission-free trading, 1 bp per fund traded, 1% annual short borrowing, 6% on additional borrowing, no cash interest and reinvestment.

| Execution | Annual compound return | Worst fall |
|---|---:|---:|
| Same close, 2011–24, including proxies | +4.44% | 15.4% |
| Following close, same years | −3.08% | 50.0% |
| Following open, actual funds, 2016–24 | +0.16% | 16.5% |

The last calculation finished at **$10,144, about $16 profit per year**. At 3% short borrowing it lost $38 annually.

The same-close calculation finishes at $18,376. But `rebalance.js:101` timestamps the information at 16:20, after the fund close. Even the yield publication time is questionable. I would not promise anyone that return.

## 4. Portfolio value

Defining a panic as VIX reaching 40 after 21 quieter sessions, T32 earned money over the following 21 sessions in **11 of 12 episodes**, including five of six since 2011.

But during the 36 months when stocks actually fell at least 5%, it earned money in only **14**. With next-open execution, the February 19–March 23, 2020 crash lost 10.4%, against a same-close gain of 28.4%.

Across 58 overlapping months, next-open T32 helped in five of the six losing months of an equally weighted T27/T29 portfolio. Encouraging, but six observations are thin evidence.

**I would keep it on the research record and allocate no money.** Its strongest apparent insurance depends on execution prices the investor cannot reliably obtain.