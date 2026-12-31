# Study 0, stocks: E1, E2 and E3 without costs

2026-12-31. Rules, years and trades are those of the registered test ([STOCKS-P2-SPEC](../../STOCKS-P2-SPEC.md), 2016-01-04 to 2024-12-31), which all three failed. This page changes no verdict and no rule.
The tables come from `cargo run -r -p map-stocks -- 0` (in `rust/`), the words are written by hand. Codex [attacked the first version](0-stocks-codex.md), and what held up is corrected here.

## Answer

- **In bp of the position, none of the three clearly earns anything, even for free.** Before costs a trade earns 5.7 ± 3.6 bp (E1), 0.2 ± 3.1 (E2) and 11.4 ± 5.9 (E3); the errors are one standard error, counted by day. Random entries with the same stops earn about 0.
- **E3 is the only one with something in it, and it comes from two years.** Counted in planned risks (R), which gives trades with a close stop more weight, it earns 0.075 ± 0.026, clearly more than random entries. But 2020 and 2024 bring 99% of its bp. The other 1,316
  trades earn 0.2 ± 6.9 bp.
- **Held to the close instead of stop and targets:** E1 5.0 ± 4.6 bp, E2 12.0 ± 5.9, E3 11.2 ± 9.1. So stop and targets change nothing measurable for E1 and E3 on average, and **take 11.9 ± 4.6 bp away from E2.** For E3 that average hides a lot: they make 665 trades
  better and 646 worse, by 47 bp each way, spread over all trades.
- **Break-even.** On average a round trip could cost 5.7 bp (E1), 0.2 (E2) or 11.4 (E3). The test paid 15.9, 14.6 and 15.2.

## The published figures come out again

All 13,280 trades are the published ones: same ticker, day, moment, side and exit, and the same return in every digit saved. The random entries of the registered test come out as well, with its own 500 draws. `tests/published.rs` checks the figures.

One thing had to be explained first. At first there were 16 E1 and 9 E2 trades too many, all in DRAM in 2016 and 2017. That ticker was a small company then and is a fund today. The published run dropped the old bars because it saw the gap of
nine years; this program can't see past 2024. It now drops a ticker whose bars end more than 30 days before 2025. All 60 trade today, so such a ticker always has that gap.

|  | Trades | Days | Net R | Gross R | Gross, bp | Costs, bp | Random net R | p against random |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| E1 published | 7758 | 2022 | -0.0725 | +0.0154 | +5.70 | 15.90 | -0.0864 | 0.0818 |
| E1 here | 7758 | 2022 | -0.0725 | +0.0154 | +5.70 | 15.90 | -0.0864 | 0.0818 |
| E2 published | 3626 | 1624 | -0.1238 | +0.0033 | +0.17 | 14.61 | -0.1264 | 0.4391 |
| E2 here | 3626 | 1624 | -0.1238 | +0.0033 | +0.17 | 14.61 | -0.1264 | 0.4391 |
| E3 published | 1896 | 1072 | -0.0241 | +0.0752 | +11.37 | 15.20 | -0.0987 | 0.0040 |
| E3 here | 1896 | 1072 | -0.0241 | +0.0752 | +11.37 | 15.20 | -0.0987 | 0.0040 |

## Entry and exit against random entries, without costs

|  |  | Rule, ± by day | Random entries | Rule minus random, ± by day | Error by month | Scatter of the random repeats | Random repeats at least as good |
|---|---|--:|--:|--:|--:|--:|--:|
| E1 | Whole trade, bp | +5.7 ± 3.6 | +0.0 | +5.7 ± 3.6 | 3.1 | 2.9 | 0.0245 |
| E1 | Held to the close, bp | +5.0 ± 4.6 | -0.1 | +5.1 ± 4.7 | 4.2 | 3.4 | 0.0665 |
| E1 | What stop and targets change, bp | +0.7 ± 2.1 | +0.1 | +0.6 ± 2.2 | 1.7 | 1.5 | 0.3542 |
| E1 | Whole trade, R | +0.015 ± 0.012 | +0.001 | +0.015 ± 0.012 | 0.011 | 0.010 | 0.0712 |
| E2 | Whole trade, bp | +0.2 ± 3.1 | -0.7 | +0.9 ± 3.1 | 3.3 | 2.8 | 0.3787 |
| E2 | Held to the close, bp | +12.0 ± 5.9 | -0.6 | +12.7 ± 6.0 | 4.7 | 4.3 | 0.0012 |
| E2 | What stop and targets change, bp | -11.9 ± 4.6 | -0.0 | -11.8 ± 4.6 | 3.4 | 3.1 | 0.9999 |
| E2 | Whole trade, R | +0.003 ± 0.018 | -0.004 | +0.007 ± 0.018 | 0.020 | 0.015 | 0.3227 |
| E3 | Whole trade, bp | +11.4 ± 5.9 | +0.0 | +11.3 ± 6.0 | 6.7 | 5.1 | 0.0158 |
| E3 | Held to the close, bp | +11.2 ± 9.1 | +0.0 | +11.2 ± 9.2 | 10.6 | 6.5 | 0.0470 |
| E3 | What stop and targets change, bp | +0.2 ± 5.2 | +0.0 | +0.2 ± 5.3 | 5.9 | 3.3 | 0.4911 |
| E3 | Whole trade, R | +0.075 ± 0.026 | +0.001 | +0.074 ± 0.027 | 0.028 | 0.022 | 0.0003 |

10000 random repeats. Their scatter is one standard deviation of their averages.

## Year by year, whole trade, bp before costs

| Year | E1 trades | E1 | E1 minus random | E2 trades | E2 | E2 minus random | E3 trades | E3 | E3 minus random |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 2016 | 522 | -2.1 ± 5.7 | -2.7 ± 5.7 | 180 | -9.0 ± 9.8 | -7.2 ± 9.9 | 120 | +8.9 ± 14.2 | +9.0 ± 14.5 |
| 2017 | 582 | +5.2 ± 6.2 | +5.5 ± 6.2 | 217 | -0.1 ± 8.0 | +0.8 ± 7.9 | 132 | +30.1 ± 15.3 | +31.0 ± 15.5 |
| 2018 | 675 | -3.0 ± 9.2 | -2.1 ± 9.0 | 287 | -3.6 ± 8.4 | -4.4 ± 8.4 | 156 | +16.8 ± 14.9 | +17.3 ± 15.0 |
| 2019 | 711 | +15.6 ± 7.0 | +15.8 ± 7.0 | 307 | +6.1 ± 9.1 | +6.6 ± 9.1 | 192 | +18.7 ± 12.1 | +20.3 ± 11.9 |
| 2020 | 883 | +2.6 ± 7.8 | +4.2 ± 7.9 | 470 | +9.7 ± 10.0 | +10.4 ± 10.2 | 236 | +46.1 ± 13.6 | +45.3 ± 13.7 |
| 2021 | 992 | +3.9 ± 7.8 | +3.4 ± 7.9 | 487 | -12.4 ± 10.0 | -11.4 ± 10.3 | 216 | -21.1 ± 18.1 | -20.2 ± 18.4 |
| 2022 | 1174 | +10.0 ± 16.4 | +8.7 ± 17.0 | 489 | -11.6 ± 8.6 | -10.3 ± 8.7 | 282 | -0.4 ± 20.6 | -1.3 ± 21.2 |
| 2023 | 1031 | +9.3 ± 9.0 | +8.2 ± 8.9 | 585 | +6.5 ± 7.3 | +7.2 ± 7.2 | 218 | -29.1 ± 16.7 | -29.8 ± 16.4 |
| 2024 | 1188 | +4.8 ± 8.9 | +5.7 ± 8.9 | 604 | +7.8 ± 7.9 | +8.1 ± 8.0 | 344 | +30.4 ± 16.2 | +29.7 ± 16.4 |

## Long and short, bp before costs

|  | Side | Trades | Whole trade | Minus random | Held to the close | Minus random |
|---|---|--:|--:|--:|--:|--:|
| E1 | long | 3879 | +11.4 ± 6.1 | +10.7 ± 6.2 | +14.4 ± 8.1 | +12.7 ± 8.3 |
| E1 | short | 3879 | -0.0 ± 4.9 | +0.7 ± 5.0 | -4.4 ± 6.5 | -2.5 ± 6.6 |
| E2 | long | 1906 | +8.4 ± 4.6 | +9.0 ± 4.6 | +25.0 ± 9.1 | +23.0 ± 9.1 |
| E2 | short | 1720 | -9.0 ± 4.4 | -8.1 ± 4.5 | -2.3 ± 8.3 | +1.2 ± 8.4 |
| E3 | long | 1037 | +16.1 ± 7.9 | +16.3 ± 7.9 | +19.6 ± 11.9 | +18.3 ± 12.0 |
| E3 | short | 859 | +5.7 ± 9.2 | +5.3 ± 9.4 | +1.0 ± 14.2 | +2.6 ± 14.5 |

## The cost at which nothing is left

|  | Breaks even at, bp a round trip | 95% range by day | 95% range by month | Without its best day | Paid in the test | Years with a net gain |
|---|--:|--:|--:|--:|--:|--:|
| E1 | 5.7 | -1.3 to +12.7 | -0.4 to +11.8 | 4.1 | 15.9 | 0 of 9 |
| E2 | 0.2 | -5.9 to +6.2 | -6.4 to +6.8 | -0.4 | 14.6 | 0 of 9 |
| E3 | 11.4 | -0.2 to +23.0 | -1.7 to +24.5 | 10.2 | 15.2 | 5 of 9 |

"Without costs" means that no fee, slippage or funding is taken off. The rule that a stop may not be closer than 0.64% stays, because it belongs to the rules and decides which trades there are. "Held to the close" enters at the same price and leaves at the open of the
last bar, so it is another exit and not the entry's skill alone. A net gain in a year is counted in bp here; in R, E3 has 4 such years instead of 5, as published. "Random entries" is the average over every session within 60 days where the trade could have been placed.

## What surprised me

- **The errors in the roadmap are too small.** It says 5.7 ± 2.0, 0.2 ± 2.3 and 11.4 ± 4. Counted by day they are 3.6, 3.1 and 5.9, and even with every trade on its own 2.7, 2.9 and 4.9.
- **The random repeats scatter less than the real trades do.** For E1 their averages scatter by 2.9 bp, while the real average has an error of 3.6; for E3 it is 5.1 against 5.9. So "2% of the repeats are as good as E1" sounds stronger than 1.6 errors. The likely reason is that
  random days are ordinary days and the rules pick wild ones; that wasn't tested.
- **One day makes 29% of E1's gain:** 2022-02-24, when Russia invaded Ukraine, with 29 trades. Without it 4.1 bp are left.
- **Longs do better than shorts, in all three.** Measured against random entries of the same side, by 9.9 ± 8.7 bp (E1), 17.1 ± 6.6 (E2) and 11.1 ± 12.4 (E3). Only E2's difference is more than noise.

## What the numbers can't say

- **That E2 held to the close is a rule.** It is one of twelve comparisons on this page, found after looking, on known years. Its 12.0 bp also lie below the costs, which are higher that way (16.6 bp by Codex's count, because every exit is at the market).
- **How the choice of the 60 tickers matters.** They are popular today, which probably flatters longs. The comparison with random entries takes out the average rise of the same stocks around the same time, and no more.
- **What the simulator gets wrong.** It keeps the faults of the published one: it ignores the moved stop inside the bar of the first target, can't know the order of prices inside a bar, and twice closes at an old price. The least favourable order inside a bar would cost 0.002 R (E1), 0.015 R (E2)
  and 0.011 R (E3), by the earlier [failure analysis](../2026-12-29/stocks-failure-analysis.md). For E2 that is more than all it has.
- **Whether days are independent.** Errors by month are about the same (see the table), so longer memory doesn't seem to matter much.
- **What comes after 2024.** Those years are sealed and weren't read.
