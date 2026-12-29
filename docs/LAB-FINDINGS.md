# Lab findings: what we tested, and what happened

Started 2026-12-29. Every test ever locked in the new research core (`lab/`), passed or failed. The machine-readable list is
`lab/tests.jsonl`; `node lab/cli.js list` prints it. Research behind the rounds: `docs/research/2026-12-29-lab/`.

**bp** is 0.01%. **Net** is after costs. The **error** is one standard error of the average.

## How a test works

1. The rule is written down and its files are hashed ("locked"). From then on it counts, whatever happens.
2. The code checks that no decision changes when only later data changes.
3. **First period.** The average after costs must beat zero at the 5% level (2.5% for a rule that may choose its direction).
4. **Second period,** only for survivors, and only when every locked rule has had its first period.
5. **Both together** must pass 5% divided by the number of tests so far. If a simpler rule exists, it must be beaten too.
6. Sealed data (stocks from 2025, crypto from 2026-09-04) is opened once, by the user's decision.

## Round 1

| Test | Period | Before costs | Net | Verdict |
|---|---|---|---|---|
| T1a A stock's own shock, fixed rule, next day open to close | 2016–21 | +4.7 bp a day | −11.3 | fail |
| T1b the same with logistic regression, ten strongest | 2018–21 | +11.7 | −4.3 | fail |
| T1c the same with boosted trees | 2018–21 | +13.4 (p 0.003) | −2.6 | fail |
| T2 First reaction to Fed, inflation, jobs news lasts to the close | 2016–21 | −2.6 | −14.6 | fail |
| T3 2-year yield change predicts next week's Nasdaq | 1976–2015 | +10.1 bp a week | +0.1 | fail |
| T4 Bitcoin and Ether follow large US stock moves | 2020–23 | +8.1 | −5.0 | fail |
| T5 Crypto's first reaction to macro news lasts a day | 2020–23 | −18.4 | −31.4 | fail |
| T6 Ether trend with falling yields and dollar | 2020–23 | +322 bp a week | +309 | fail: nearly all from 2020, no better than the trend alone (p 0.17) |

## Round 2: every coin that ever traded as a perpetual, dead ones included

| Test | Period | Net | Error | Verdict |
|---|---|---|---|---|
| T7 Low premium long, high premium short, weekly | 2020–23 | +82.9 bp a week | 23 | passed the first period |
| T7, second period | 2024–Aug 2026 | −47.4 | 32 | **fail** |
| T8 Eight-week losers long, winners short | 2020–23 | +12.9 | 35 | fail |
| T9 Reversal of moves on low volume, daily | 2020–23 | −18.1 bp a day | 3 | fail |
| T10 Calm coins long, wild coins short | 2020–23 | −30.2 | 28 | fail |
| T11 Model on 14 facts | 2021–23 | +18.5 | 19 | fail |

T7 was the best result of the night and still failed. It had already shrunk from 157 bp a week in 2020–21 to 15 in 2023. In
2026 it lost 216 bp a week. One coin it was short, RAVE, rose 2,371% in a week, about a third of that year's loss.

## Round 3

| Test | Period | Net | Error | Verdict |
|---|---|---|---|---|
| T12 Thirty largest coins, each follows its own 28-day trend, weekly | 2020–23 | +117.0 bp a week | 55 | fail: holding the same coins earned as much |
| T14 Model on 21 inputs ranks 1,000 US stocks for five sessions, 50 long and 50 short | 2019–21 | +2.0 bp a week (+10.2 before costs) | 20 | fail |

## Round 4

| Test | Period | Net | Error | Verdict |
|---|---|---|---|---|
| T15 Coin bought and its contract sold wherever funding pays, up to 20 coins, weekly | 2020–23 | +15.0 bp a week on all the money | 7 | passed the first period (beat Treasury bills by 11.4, p 0.04) |
| T15, second period | 2024–Aug 2026 | −1.5 | 4 | **fail**: 10 bp a week behind Treasury bills |

| T16 Drift for 20 sessions after a jump of 3 deviations on 3 times the usual volume, 2,000 US stocks | 2016–21 | −3.1 bp a day (−2.0 before costs) | 2.2 | fail: there is no drift |

By year T15 earned 14, 40, −1, 6, 12, −8 and −12 bp a week (2020 to 2026). The payment for lending money to crypto buyers was
real and has been competed away. T7 and T15 agree on that from two sides.

## Round 5: index effects with long histories

| Test | Period | Net | Error | Verdict |
|---|---|---|---|---|
| T17 and T18, first locks | | | | withdrawn before any result: two months of futures were missing. They still count |
| T17b Short VIX futures while there is no panic, a quarter of the money | 2006–15 | +4.0 bp a day | 2.2 | fail, narrowly: 2.5 bp better than the same bet on stocks, p 0.07 |
| T18b S&P 500 around the turn of the month | 1980–2015 | +36.6 bp a month | 10 | passed the first period (21.8 better than average days, p 0.02) |
| T18b, second period | 2016–24 | +19.4 | 15 | **fail**: 0.3 bp better than average days |

## A fault in our own stock data, found by the third review (2026-12-29)

The list of "all stocks, dead ones included" came from Alpaca's asset list, and that list leaves out many companies that were
bought or went bankrupt: Twitter, Activision, Celgene, Silicon Valley Bank, First Republic, Bed Bath & Beyond. Their prices
are still served. `lab/stocks/find-tickers.js` therefore asks for every possible ticker. The search found
7,853 more tickers, about 3,800 of them with real trading. In January 2017, 216 of the 1,000 busiest stocks had been missing.
T1a, T1b and T1c ran on the incomplete list. Run again on the full one, for information only, they fail as before: +4.1, +11.9
and +11.1 bp a day before costs, −11.9, −4.1 and −4.9 after.

A second fault turned up on the way: some renamed companies were counted twice (Chesapeake as CHK and EXE), because the two
histories carry different price adjustments. Both are fixed in `lab/stocks/panel.js`.
