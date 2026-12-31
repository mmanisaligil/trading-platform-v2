# Study 0, crypto and the locked tests: what is left if nothing costs anything?

2026-12-31. Known rules on known years, so this changes no verdict and no rule. The stock rules E1 to E3 have their own page, `0-stocks.md`. All figures are bp a trade (a hundredth of a percent) unless stated; "±" is one standard error.

## In short

- **The chart rules S1 to S10 have nothing even without costs.** None is clearly above zero. The best, S2, earned 43.7 ± 22.6, less than two errors, and lost in 2020 and 2021. None clearly beats simply holding the same coin on the same side for the same time.
- **The locked tests do have something.** In the first period 17 of 33 were more than two errors above zero before costs; by chance it would be about one. Several overlap (T19, T20 and T24; T22 and T23), so it isn't 17 separate patterns.
- **What works has a reason:** money that must move on a date (T18b, T27, T30, T32), payments between longs and shorts (T7, T15, T33), forced selling (T29), a number that everybody looks at (T19, T20, T24). Nothing from chart shapes is among them.
- **It fades.** Of nine that got a second period, only T20, T27, T29 and T32 stayed more than two errors above zero before costs (T19 just at two). The crypto ones kept between nothing and 58% of their gain.

So "converting patterns into money" is the right question for the second group and the wrong one for the first.

## S1 to S10

| Rule | Trades | Before costs | Same coin, side and length | Difference | Cost charged | By year |
|---|---:|---:|---:|---:|---:|---|
| S1 (4h) | 2676 | 11.7 ± 15.2 | 43.9 ± 7.1 | **-32.2 ± 12.2** | 8.0 | 2020: 41, 2021: 103, 2022: -30, 2023: -10, 2024: -6, 2025: -15, 2026: 26 |
| S2 (4h) | 365 | 43.7 ± 22.6 | 10.2 ± 4.0 | **33.5 ± 22.9** | 10.8 | 2020: -4, 2021: -93, 2022: 41, 2023: 35, 2024: 164, 2025: 70, 2026: 42 |
| S3 (4h) | 782 | -11.8 ± 13.0 | 2.5 ± 3.9 | **-14.2 ± 12.5** | 10.8 | 2020: -3, 2021: -20, 2022: 27, 2023: -10, 2024: -54, 2025: -19, 2026: -10 |
| S4 (1h) | 5656 | -7.1 ± 4.4 | -1.8 ± 0.7 | **-5.3 ± 4.4** | 10.9 | 2021: -8, 2022: -16, 2023: -1, 2024: -23, 2025: 5, 2026: 4 |
| S5 (4h) | 345 | -16.8 ± 32.9 | -100.4 ± 33.3 | **83.6 ± 49.5** | 11.2 | 2021: -57, 2022: 515, 2023: -15, 2024: 30, 2025: 40, 2026: -302 |
| S6 (4h) | 4214 | 22.2 ± 12.8 | 20.9 ± 4.5 | **1.2 ± 12.1** | 11.1 | 2021: 27, 2022: 59, 2023: 15, 2024: 12, 2025: 15, 2026: 9 |
| S7 (4h) | 456 | -17.4 ± 59.3 | -52.8 ± 14.5 | **35.4 ± 58.4** | 11.5 | 2021: -229, 2022: -151, 2023: 82, 2024: 204, 2025: 36, 2026: -53 |
| S10 (4h) | 2555 | 19.3 ± 14.6 | 25.4 ± 4.1 | **-6.1 ± 13.4** | 11.3 | 2021: 23, 2022: 52, 2023: -1, 2024: 27, 2025: -8, 2026: 20 |

- S8 (strong against weak coins) and S9 (funding) are portfolios and their files hold no trades. As recorded after costs: S8 weekly +15.9% a year at a Sharpe ratio of 0.25; S9 +11.1% a year, of which the costs and faults are described in its findings.
- "Same coin, side and length" is the average over every start in the same quarter. It isn't quite fair where the exit decides how long a trade lasts: a trade that is stopped early is short because it lost. So a difference is a hint, not a test.
- S1 did worse than simply holding, by 32 ± 12. That is mostly the bull market of 2020 and 2021, in which its stops threw it out.
- A trade that took half its profit early is off by 1 to 2 bp, because the file doesn't say what each half paid. Made by [0-crypto.mjs](0-crypto.mjs) from the runs of September 2026, on which everything had been tuned; a fresh sample would look worse.

## The locked tests before costs

| Test | What | Dates | First period | Second period | Cost |
|---|---|---:|---:|---:|---:|
| T2 | First reaction to Fed, inflation and jobs releases lasts until the close | 182 | -2.6 ± 5.2 |  | 12 |
| T3 | 2-year yield change over a month predicts next week's Nasdaq | 1694 | 10.1 ± 7.3 |  | 10 |
| T4 | Bitcoin and Ether follow a large US stock move overnight | 331 | 8.1 ± 17.8 |  | 13 |
| T5 | Crypto's first reaction to Fed, inflation and jobs releases lasts 24 hours | 125 | -18.4 ± 38.0 |  | 13 |
| T6 | Weekly Ether trend is better when the 2-year yield and the dollar are falling | 46 | 321.8 ± 172.2 |  | 13 |
| T1a | Own shock of 2 deviations, same-day return after it, fixed rule | 1387 | 4.7 ± 2.6 |  | 16 |
| T1b | Own shock, logistic regression, ten strongest forecasts | 1008 | 11.7 ± 7.0 |  | 16 |
| T1c | Own shock, boosted trees, must beat the regression | 1008 | 13.4 ± 5.1 |  | 16 |
| T7 | All coins, weekly: low premium long, high premium short | 187 | 93.9 ± 23.2 | -37.2 ± 32.3 | 11 |
| T8 | Volatile large coins, weekly: eight-week losers long, winners short | 161 | 20.9 ± 34.6 |  | 8 |
| T9 | All coins, daily: reversal of moves on unusually low volume | 1325 | 0.0 ± 3.0 |  | 18.1 |
| T10 | All coins, weekly: calm coins long, wild coins short | 188 | -24.1 ± 28.5 |  | 6.1 |
| T11 | All coins, weekly: model on 14 facts | 127 | 30.5 ± 19.0 |  | 12.1 |
| T12 | Thirty largest coins, weekly: each follows its own 28-day trend, must beat holding them | 188 | 122.5 ± 54.6 |  | 5.4 |
| T15 | Coin bought and its contract sold wherever funding pays, weekly, must beat Treasury bills | 207 | 17.5 ± 6.8 | 2.3 ± 4.2 | 2.5 |
| T17b | Short VIX futures while the nearest is cheaper than the next, must beat the same market exposure | 1935 | 4.8 ± 2.2 |  | 0.8 |
| T18b | S&P 500 around the turn of the month, must beat average days | 432 | 39.6 ± 10.1 | 22.4 ± 15.5 | 3 |
| T14 | Stocks ranked for five sessions by a model on 21 inputs, 50 long and 50 short | 139 | 10.2 ± 19.7 |  | 8.2 |
| T16 | Drift for 20 sessions after a jump of 3 deviations on 3 times the usual volume | 1428 | -2.0 ± 2.2 |  | 1.1 |
| T19 | One hour against a move of 10% as it leaves the 24-hour change, busy coins | 1292 | 58.8 ± 8.3 | 19.9 ± 9.9 | 16 |
| T20 | The same from 5% on, a ridge model picks events that should earn more than the cost | 5552 | 29.0 ± 3.7 | 11.3 ± 3.7 | 17.4 |
| T21 | Coins listed 14 to 365 days ago short, older coins long, weekly | 152 | -5.3 ± 23.6 |  | 1.9 |
| T22 | S&P 500 fund follows moves out of the usual range for the time of day, flat at the close | 5563 | 1.5 ± 0.6 |  | 0.7 |
| T23 | Six funds follow moves out of their usual range for the time of day, flat at the close | 13501 | 0.3 ± 0.1 |  | 0.3 |
| T24 | One hour against a move of 10% as it leaves the 24-hour change, coins among the ten largest gainers or losers | 1118 | 68.6 ± 8.7 | 4.3 ± 8.1 | 16.8 |
| T13 | Stocks ranked at 10:00 by a model on 19 inputs, held from 10:05 to the close, 20 long and 20 short | 874 | 3.2 ± 1.5 |  | 10 |
| T25 | Drift for 60 sessions after the best and worst fifth of reactions to results | 1447 | -0.1 ± 0.5 |  | 0.5 |
| T26 | Two or more insiders buy within ten days, held for 20 sessions | 1429 | 1.4 ± 1.5 |  | 0.3 |
| T27 | Ten-year Treasuries over the last three trading days of the month, must beat average days | 480 | 15.0 ± 4.3 | 24.1 ± 6.5 | 2 |
| T29 | Resting buy orders 10% below the price on the 50 busiest coins, sold five hours later | 1387 | 13.0 ± 2.8 | 7.5 ± 2.7 | 0.5 |
| T30 | Dollars sold against yen just before the Tokyo fixing of 09:55 on payment days, bought back at 10:20 | 357 | 1.8 ± 0.6 |  | 1.1 |
| T32 | Stocks against Treasuries, ahead of funds that go back to 60/40 | 3322 | 3.5 ± 1.1 | 2.3 ± 1.1 | 0.4 |
| T33 | Coins bought in the last hour before a large funding payment to longs, sold a minute before it | 861 | 38.8 ± 10.7 |  | 21.2 |

- T1c was later corrected to 11.1 by a repair of the data. T29 and T32 are bp of the whole account a day.
- T2, T3, T18b, T27 and T32 go back many years more than the crypto tests.
