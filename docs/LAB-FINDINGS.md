# Lab findings: what we tested, and what happened

Started 2026-12-29. Every test ever locked in the new research core (`lab/`), passed or failed. The machine-readable list is
`lab/tests.jsonl`; `node lab/cli.js list` prints it. Research behind the rounds: `docs/research/2026-12-29-lab/`.

**bp** is 0.01%. **Net** is after costs. The **error** is one standard error of the average.

**Where it stands after the first night (28 locks, 8 rounds of research): nothing passed both periods.** Six rules passed the first
period (T7, T15, T18b, T19, T20, T24) and all six failed the second. The picture is always the same: an effect was there, it
shrank, and what is left is about as large as the cost of trading it.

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
| T13 Model on 19 inputs ranks 500 US stocks at 10:00 for the rest of the day, 20 long and 20 short | mid-2018–21 | −6.8 bp a day (+3.2 before costs, p 0.04) | 1.5 | fail: even at a quarter of the cost it would not pass |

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

## Round 6: when a big hour leaves the 24-hour change

Exchange screens rank coins by their change over 24 hours. When an hour with a huge rise is a day old, it drops out and the
shown gain shrinks although nobody has traded. Codex found a public study that claims people react to it.

| Test | Period | Before costs | Net | Error | Verdict |
|---|---|---|---|---|---|
| T19 One hour against a move of 10% as it leaves, busy coins only | 2020–23 | +58.8 bp an event | +42.8 | 8 | passed the first period |
| T19, second period | 2024–Aug 2026 | +19.9 | +3.9 | 10 | **fail** |
| T20 From 5% on, a ridge model picks the events | 2021–23 | +29.0 | +11.7 | 4 | passed the first period |
| T20, second period | 2024–Aug 2026 | +11.3 | −6.9 | 4 | **fail** |

**This is the clearest effect of the project, and it still doesn't pay.** Checks on the first period only:

- The same bet was entered at every age from 1 to 48 hours. Only hour 24 pays (58.7 ± 8.3 before costs). Hours 23 and 25 give 5.5
  and 6.1. Longs and shorts earn the same.
- It needs no speed: entering 2 minutes late gives 54.7, 10 minutes late 56.7.
- Limit orders don't help. They save about 13 bp of cost and lose about 15 bp of gain, because they fill when the price moves
  the wrong way. Sizing by risk doesn't help either.

T19 by year, net: 65, 52, 43, 28, 3, −16, 26 bp an event (2020 to 2026). It is still positive before costs (p 0.02 in the second
period), about a third of its old size and close to the cost of trading it. The study's authors chose their numbers on
2022–2026, so our second period was not untouched for this rule.

Grok and Codex each put the chance of a tradable model between one hour and three days at 1 to 2%, before we ran it.

## Round 7

| Test | Period | Net | Error | Verdict |
|---|---|---|---|---|
| T21 Coins listed 14 to 365 days ago short, older coins long, weekly | 2021–23 | −7.1 bp a week | 24 | fail |
| T22 S&P 500 fund follows moves out of the usual range for the time of day | 2016–21 | +0.80 bp a half hour (+1.47 before costs) | 0.6 | fail, p 0.10 |
| T23 The same rule on six funds side by side | 2016–21 | 0.00 (+0.28 before costs) | 0.15 | fail |
| T24 T19 only for coins among the ten largest gainers or losers of the day | 2020–23 | +51.8 bp an event | 9 | passed, but the rule was found there |
| T24, second period | 2024–Aug 2026 | −14.1 (+4.3 before costs) | 8 | **fail** |

**T22** repeats a published result (Zarattini, Aziz, Barbon 2024: Sharpe ratio 1.33 with tiny costs). Before costs the effect is
there (p 0.007). One minute of delay and half a basis point each way leave about half of it. The authors' own years include both of our
periods, and two later papers report that it lost its strength from 2025 on.

**T24 is the lesson of the night.** In the first period the T19 effect was 67 to 70 bp for coins on the top-ten list and 6 bp for the
rest. That fitted the explanation perfectly and was about five standard errors from zero. In the second period it was gone. A good
story and a strong first period prove little.

## Round 8: where being tiny helps (research only, nothing tested)

Codex and Grok looked separately for trades that large firms can't do. Neither expects a repeatable edge with our means.

- **Buyback and exchange offers that accept holders of fewer than 100 shares in full** are the one real privilege. Codex rebuilt two of
  them for a $2,000 account: about $297 (Cummins/Atmus, 2024) and $100 (Lennar/Millrose, 2025) after a $38 fee. Both are
  selected winners, and there are perhaps one to nine usable offers a year. That is a watchlist to follow by hand. It can't be proven by a
  test, and the list of past offers sits at the SEC, which we can't query yet.
- **Price gaps between two share classes of one company, and sudden selling on a coin's spot market,** could be tested. Codex
  puts the chance of passing below 1% each and the gain, if they worked, at $24 and $10 a year. Not worth a counted test.

## A fault in our own stock data, found by the third review (2026-12-29)

The list of "all stocks, dead ones included" came from Alpaca's asset list, and that list leaves out many companies that were
bought or went bankrupt: Twitter, Activision, Celgene, Silicon Valley Bank, First Republic, Bed Bath & Beyond. Their prices
are still served. `lab/stocks/find-tickers.js` therefore asks for every possible ticker. The search found
7,853 more tickers, about 3,800 of them with real trading. In January 2017, 216 of the 1,000 busiest stocks had been missing.
T1a, T1b and T1c ran on the incomplete list. Run again on the full one, for information only, they fail as before: +4.1, +11.9
and +11.1 bp a day before costs, −11.9, −4.1 and −4.9 after.

A second fault turned up on the way: some renamed companies were counted twice (Chesapeake as CHK and EXE), because the two
histories carry different price adjustments. Both are fixed in `lab/stocks/panel.js`.
