# Lab findings: what we tested, and what happened

Started 2026-12-29. Every test ever locked in the new research core (`lab/`), passed or failed. The machine-readable list is
`lab/tests.jsonl`; `node lab/cli.js list` prints it. Research behind the rounds: `docs/research/2026-12-29-lab/`, `2026-12-30-lab/` and
`2026-12-31-lab/`.

**bp** is 0.01%. **Net** is after costs. The **error** is one standard error of the average.

**Where it stands (35 locks, 23 rounds of research): one rule passed every mark, and it has earned next to nothing since 2025.** That is T29,
resting buy orders far below the price of coins (round 16). The effect was real and large until 2024; since then it can't be told from zero, and on
one day in October 2025 the account would have stood 52% down for some minutes. So there is still no method for real money.

T32, stocks against Treasuries ahead of funds that rebalance (round 19), missed its second mark by a hair, but its gain sits in crashes and little of it can be traded. T33, coins in the
last hour before a large funding payment (round 20), failed its first period. Contracts did move towards their coins before the payment again, but costs and the moves of the coins themselves eat the gain.

Before it, the nearest was T27, Treasuries over the last three trading days of the month (round 9). It passed both periods as locked. The attack then
found a fault in its calendar, and with the fault corrected it passes each period but only ties with the mark for both together. It would earn little. Six
other rules passed the first period (T7,
T15, T18b, T19, T20, T24) and all six failed the second. There the picture is always the same: an effect was there, it shrank, and what
is left is about as large as the cost of trading it.

## How a test works

1. The rule is written down and its files are hashed ("locked"). From then on it counts, whatever happens.
2. The code checks that no decision changes when only later data changes.
3. **First period.** The average after costs must beat zero at the 5% level (2.5% for a rule that may choose its direction).
4. **Second period,** only for survivors, and only when every locked rule has had its first period.
5. **Both together** must pass 5% divided by the number of tests so far. If a simpler rule exists, it must be beaten too.
6. Sealed data (stocks from 2025, crypto from 2026-09-04) is opened once, by the user's decision.

**Repaired on 2026-12-30, after round 10.** The check in step 2 now also takes days out of the future and moves them, so a rule that knows of
market closures in advance is caught (it finds the fault in T27). Every rule has to say where its dates come from. When a result lies near its
mark, the judge draws up to 1.6 million resamples, and what is still too close to call is a tie, which is not a pass. The rules locked
before (T1 to T27) keep the hash of the old code. They can't be run again under it, and their results stand as recorded.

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

T18b has the same calendar fault as T27 (round 9): it counts its days back over the finished price history. It failed anyway, so nothing changes.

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

## Round 9 (2026-12-30): SEC filings, and Treasuries at the end of the month

Research: `docs/research/2026-12-30-lab/`.

| Test | Period | Before costs | Net | Error | Verdict |
|---|---|---|---|---|---|
| T25 Best and worst fifth of reactions to earnings, held 60 sessions, places 201 to 2,000 by volume | 2016–21 | −0.06 bp a day | −0.52 | 0.5 | fail: no drift at all |
| T26 Two or more insiders buy within ten days, held 20 sessions | 2016–21 | +1.41 bp a day | +1.11 | 1.5 | fail, p 0.31 |
| T27 Ten-year Treasuries over the last three trading days of the month | 1976–2015 | +15.0 bp a month | +13.0 | 4 | passed the first period (9.8 better than average days, p 0.01) |
| **T27, second period** | 2016–24 | +24.1 | **+22.1** | 7 | **passed**: p 0.005 against 0.007; 20.9 better than average days |
| **T27, both together** | 1976–2024 | +16.7 | **+14.7** | 4 | **passed as locked**: p 0.0002 against 0.0016; 11.9 better than average days, p 0.0013. Corrected below: a tie |

**The attack found a fault in T27.** The code took its trading days from the finished list of yields, so in at least two months it
"knew" that the market would close unexpectedly: the hurricanes of September 1985 and October 2012. It bought a day earlier than anyone could
have planned. Three more months have closures that are not ordinary holidays, May 1978, May 1979 and April 1994. Whether they were announced
in time is unchecked. The leak check can't see this, because it changes values and never dates. No entry in the second period is affected.

| T27 with those two entries corrected | Net | p | Better than average days | p | Mark |
|---|---|---|---|---|---|
| First period, 1976–2015 | +12.8 | 0.003 | +9.6 | 0.014 | 0.05 |
| Second period, 2016–24 | +22.1 | 0.005 | +20.9 | 0.006 | 0.0071 |
| Both together | +14.5 | 0.0002 | +11.7 | **0.00163** | **0.00161** |

The last line is a tie: three runs of 1.5 million resamples gave 0.00158, 0.00163 and 0.00168. The two months dropped altogether
give 0.0017, all five odd months dropped 0.0012, mostly because April 1994 was a loss of 141 bp. At 3 bp of cost instead of 2 it is 0.0032,
a clear miss. The pass as locked was thin too: the judge draws only about 25,000 resamples here, and 1.5 million give 0.00146 instead of
0.00125. The calculation is `docs/research/2026-12-30-lab/t27-calendar.mjs`. The gain after costs is solid; that it beats average days by enough, after 31
tests, is not. This was worked out after the result, so it is a check and not a new test.

**Verdicts of the attackers.** [Codex](research/2026-12-30-lab/attack-T27-codex.md): "stands with limits", and it would not put money into
it yet. [Grok](research/2026-12-30-lab/attack-T27-grok.md): no outside disproof, 55% chance of a positive gain after costs over five years, and
0 to 8 bp a month.

**T27 checked further, nothing from 2025 on touched.** Gains in bp a month, on the days as locked.

- **Real prices agree.** The fund IEF, bought and sold at its closing prices, gave +19.9 ± 5.2 after costs in 2016 to 2024, and TLT, with
  bonds of 20 years and more, +32.8 ± 9.6.
- **It hasn't shrunk.** By era, before costs: −1.2 ± 3.5 in 1962 to 1975, −2.0 ± 9.4 in 1976 to 1985, then 19.7, 18.0, 24.4 and 24.1. It is missing in
  the years before bond index funds mattered, which fits the explanation.
- **The days are special.** From 1990 on, the same three-day window was moved by −13 to +5 days. The locked place is the best of 19 (21.3 ± 3.8); one
  day earlier gives 9.3.
- **The closing price matters.** Bought and sold at the next opening instead, IEF keeps only 9.0 ± 6.1.
- **After the published data,** 2019 to 2024, 72 months: +20.9 ± 9.3 from yields, +19.7 ± 7.3 with IEF. Without the five best months it is 9.5.
- **Selection:** the idea came from a paper that covers 1990 to 2018, which is 348 of our 588 months. Our count of 31 tests can't include
  what its authors tried. Outside its years the gain is 8.4 (Codex; p 0.07): 3.0 before 1990 and 20.9 after 2018.
- **It is small.** IEF would have earned about 2.4% a year on the money used, beyond Treasury bills, with a worst month of −1.3% and a worst
  drop of 2.6%. On $3,000 that is about $70 a year, $64 at 4 bp of cost, and $40 with a $1 fee each way (Codex). If the money earns no
  interest between trades, about $12 is left over simply holding Treasury bills, and with the fees nothing.
- **It holds for three nights,** against the user's present rule of intraday trades only.

**The SEC data was checked before the lock,** with counts and trading volume only.

- Acceptance times are UTC (Sprouts: 20:03:43Z was 16:03:43 in New York). Volume doubles on the session the clock assigns, in every
  year, and is ordinary the day before. So the filings don't trail the news.
- Tickers without a company are funds, foreign companies and banks that report to a bank regulator (First Republic). About 330 of the 2,000
  busiest stocks have none. Most of those are foreign, or a renamed company that is already there under the ticker of that day. Dead
  companies are included.
- Companies and prices are tied together day by day (`lab/stocks/company.js`), because tickers change and are used again.
- Amendments are dropped, and so is a second results notice within 30 days.

**Buybacks with priority for small holders** can't be proven: 19 usable offers fall in the second period, and the judge needs 20 dates. The
[record](research/2026-12-30-lab/SMALL-HOLDER-OFFERS.md) lists all 63: +2.2% an offer on average, 15 losers, one loss of 47% (MGM, March
2020), about $265 a year on $2,500 at a broker that charges nothing for taking part.

## Round 10 (2026-12-30): trades with a forced buyer (research only, nothing tested)

T27 suggested looking for trades where somebody must buy on a known day and decades of history exist. Codex and Grok searched
separately ([brief](research/2026-12-30-lab/round10-brief.md), [Codex](research/2026-12-30-lab/round10-codex.md),
[Grok](research/2026-12-30-lab/round10-grok.md)). Both say that no idea is worth a counted test. "Needed" is the true gain that gives an even
chance to pass; all figures are their estimates.

| Idea | Expected after costs | Needed | Why not |
|---|---|---|---|
| Ten-year Treasury auctions, mid-month | 0 to 5 bp an auction | 18 to 31 | The New York Fed measured the effect again: small and not significant from 2015 to 2024 |
| Buying whichever fell behind, stocks or bonds, at month-end | about 10 bp a month more than holding both | 14, or 27 with the second period's own mark | Its authors looked back to 1961 and found nothing before 1997, so older data can't help |
| The month-end bond trade with longer bonds or in other countries | about 30 bp a month with TLT | 21, or 38 with the second period's own mark | The same bet as T27 again |
| Company bonds over the turn of the month | about 6 bp a month | 11, or 19 with the second period's own mark | Too small |
| Shares that join the S&P 500 | below zero | | Gone since 2011 |

The second period is the bottleneck: nine years of monthly trades need a Sharpe ratio of about 0.8 for an even chance. The search
stopped here, because neither researcher nor the session running it could name an idea worth a lock.

## Rounds 11 to 13 (night of 2026-12-30): many small independent bets (researched and measured, nothing locked)

From round 11 on, a rule is locked only when outside evidence says what it should earn after costs and the chance to pass at that size is at
least one in three. Counting trades, measuring scatter and measuring spreads come first; averages are not looked at. Codex and Grok get
different jobs, and each attacks what the other or Claude proposed. Reports and briefs: `docs/research/2026-12-31-lab/`.

| Idea | What was measured | Expected after costs | Chance to pass | Decision |
|---|---|---|---|---|
| One portfolio of five weak effects (gold trend, low volatility, day before the Fed, month-end Treasuries, auctions) | Sharpe 0.36, of it 0.17 beyond just holding the same funds | about 1% a year | under 1% | not locked |
| Selling a straddle on Bitcoin every week | 200 bp scatter a week | about 15 bp a week | under one in three | not locked |
| Reverse splits that round a fraction up to a whole share | 1,549 splits read in SEC filings: 370 say only "rounded up", 534 only "cash", 343 name both | about $5 an event, and most brokers don't pass it on | not a test | record only |
| **T28** Small stocks that open 30% or more higher, sold short from 09:36 to 15:55 | 2,243 trades on 1,282 days; one day scatters by 23 to 26%; costs about 2.3% to 3% a trade | about 1%, from public counts of 3.5 to 4.1% before costs measured from the opening price | about 3%; 35% would need 2.5% a trade | **prepared, attacked, not locked** |
| Closed-end funds that fell behind their ten closest peers, held for weeks | 447 funds; peers explain 58% of a fund's week, the rest is almost independent between funds; spread 0.16% | about 1 bp a week with the hedge, error 3 | about 3% | not locked |
| Closed-end funds the morning after a drop of 3% against peers | 2,669 drops, more than half in 2020; spread at 09:31 about 1.1% | about zero: the published rebound of 1.3% (1994 to 2003) is as large as the cost | very small | not locked |

What the three rounds say together: with many independent bets the test itself is sharp enough. The effects that a small account could reach
are eaten by spreads, borrowing and commissions, and that can be seen before any lock is spent.

**Not in the numbers of T28:** nobody publishes which shares could be borrowed. Codex expects 10 to 30% of the trades to be possible at an
ordinary broker, Grok 25 to 40%, and both expect the best ones to be missing. Only a daily record at a real broker can answer that.

**Seen by accident:** a data check printed how the S&P 500's return goes with its own return a day earlier for 2016 to 2024 (about −0.13). So those years
are no longer unseen for a rule that trades against yesterday's index move.

**New data** (all git-ignored, for private research only): long histories from Kenneth French's library, Cboe and FRED (FRED through its interface; French
and Cboe files may not be passed on), hourly option trades from Deribit's public history server, reverse-split filings from sec.gov, minute
bars of 13,493 overnight jumps and closed-end fund prices from Alpaca, funding and hourly candles from Bybit's public interface (no
account; offered for research, commercial use forbidden). Rows from the sealed periods are never stored.

## A fault in our own stock data, found by the third review (2026-12-29)

The list of "all stocks, dead ones included" came from Alpaca's asset list, and that list leaves out many companies that were
bought or went bankrupt: Twitter, Activision, Celgene, Silicon Valley Bank, First Republic, Bed Bath & Beyond. Their prices
are still served. `lab/stocks/find-tickers.js` therefore asks for every possible ticker. The search found
7,853 more tickers, about 3,800 of them with real trading. In January 2017, 216 of the 1,000 busiest stocks had been missing.
T1a, T1b and T1c ran on the incomplete list. Run again on the full one, for information only, they fail as before: +4.1, +11.9
and +11.1 bp a day before costs, −11.9, −4.1 and −4.9 after.

A second fault turned up on the way: some renamed companies were counted twice (Chesapeake as CHK and EXE), because the two
histories carry different price adjustments. Both are fixed in `lab/stocks/panel.js`.

## Rounds 14 to 16 (night of 2026-12-30 to 31): what else was measured and not locked

| Idea | What was measured | Why not |
|---|---|---|
| Earning the difference between Binance's and Bybit's funding | A gap lasts two hours in the middle case; four fills cost about 0.2% | needs 0.13% a week more than Treasury bills pay; nothing supports that |
| Shell companies (SPACs) bought below their cash in trust | Fewer than 5 to hold before 2020; error 2.5 bp a week | needs about 4 bp a week, the evidence supports about 0.3 |
| Event contracts (Kalshi, Polymarket), always betting against the long shot | Both sites can't be reached from this network | not worked around; Codex gave it 1 to 3% |
| Token unlocks, coins about to leave the exchange | Counts and published figures only | about zero on coins that have a perpetual; too few cases before 2024 |
| T28 again, with better costs | 2.24% a trade | needs about 2.5% after costs, evidence says about 1% |

## T29 (round 16): resting buy orders far below the price. Passed every mark, and has earned next to nothing since 2025

**The rule.** Every hour one buy order 10% below the last price, on each of the 50 busiest coins, for a fiftieth of the money each, no borrowing. What is filled is
sold five hours later. It buys from people whose positions are being closed by force. Written down before the lock in
[LOCKS.md](research/2026-12-31-lab/LOCKS.md).

| | 2020 to 2023 | 2024 to Aug 2026 | Both | of it: 2025 to Aug 2026 |
|---|---|---|---|---|
| Net a day, on the whole account | +12.6 ± 2.8 bp | +6.8 ± 2.7 bp | +10.2 ± 2.0 bp | **+2.6 ± 2.8 bp** |
| Chance of this by luck | 0.005% | 0.15% (mark 0.63%) | 0.004% (mark 0.16%) | 20% |
| Net a fill | 361 bp | 120 bp | | 37 bp |

By year, bp a day: 7.1, 31.2, 1.6, 9.3, 13.8, 2.8, 2.2. It is the first rule here to pass all three marks. It isn't fresh evidence: a Korean study published the same trade
over the same years, and we confirmed it with our own code, prices and costs.

**What survived**
- Separate code from the raw files: the same fills and averages. One-minute prices: all 5,182 fills are real. An order placed a minute late, or a sale ten minutes late, changes nothing.
- Double costs (12.1 and 6.1 bp a day), four times the costs (11.2 and 4.6), without the three best months (7.7 and 6.8), distances of 7 to 20%, holding 1 to 24 hours.
- Bybit's own prices: 2.6 ± 0.6, 9.0 ± 3.6 in 2024, then 1.8 ± 2.1.
- The waiting order is the point. Buying at the market when the hour of the fall ends made 124 bp a fill instead of 361, and has lost money since 2025.

**What did not**
- **Nothing is provable since 2025.** If the price must go 1% past the order before we count a fill, 2025 to 2026 loses.
- Since 2025, 84% of the fills are one or two coins falling alone, and those earn 19 bp. Hours in which five or more coins fell together earned 130 bp, but there are few.
- **Risk inside the day.** On 2025-10-10 the account would have stood 52% lower for some minutes, on 2021-05-19 40%. Day by day the deepest loss was 12%, so daily figures hide it.
- Without its five best days, 2025 to 2026 makes −0.5 bp a day.
- Cash at Binance earns nothing, while Treasury bills pay about 1.2 bp a day. That is half of what it earned since 2025.
- Practical limits reported by Grok, from Binance's rules: a small account split into 50 orders falls under the "dust" order size, and hourly refreshing can hit the unfilled-order limits.

**What it means.** A real effect that paid well until 2024 and has shrunk to about its hurdle. It is not a method for real money now. Checks: `t29-*.mjs`, attacks
`attack-T29-*.md`, all in `docs/research/2026-12-31-lab/`.

**Codex's own check of T29, added later the same night** ([report](research/2026-12-31-lab/attack-T29-result-codex.md)). It rebuilt every fill, found one that Binance would not have
allowed and no fault that matters, and calls the result until 2024 credible. Three more points against it. Since 2025, 94% of the profit came from funding payments and almost
none from the price coming back. With blocks of 90 days instead of 14, the second period's chance of luck is 0.71%, just past its mark of 0.63%. Without the weeks around the hours in
which ten or more coins fell, the second period makes 1.7 bp a day, which proves nothing. It gives the rule a 40% chance to beat Treasury bills over the next two years, Grok 30%.

## T30 (round 17): dollars sold at the Tokyo fixing on payment days. Real, and too small

At 09:55 in Tokyo the banks set the rate for their customers' dollar orders. On payment days importers must buy there, so the price is pushed up before and falls back after. The rule sells dollars
at 09:54:55 and buys them back at 10:20, on tick data with the quoted spread and 0.7 bp commission. All times were chosen on 2003 to 2014, which no test touches.

| | Trades | Before costs | Net | Chance of luck | Verdict |
|---|---|---|---|---|---|
| Training 2003 to 2014 | 846 | +2.8 ± 0.35 bp | | | |
| First period 2015 to 2019 | 357 | +1.8 bp (p 0.0001) | **+0.6 ± 0.6 bp** | 13% (mark 5%) | **fail** |

By year after costs: −1.3, 3.3, 1.5, −1.1, 0.8. The fall after the fixing is there in every era, but two thirds of it goes to spread and commission. The second period (2020 to 2024) stays unopened.
Published studies claim more for those years; that is no reason to look. Everything written before the lock, and four attacks: [LOCKS.md](research/2026-12-31-lab/LOCKS.md).

On the way, two faults of the free tick files were found and handled: they follow New York's clock until 2018 and Europe's summer time from 2019, not a fixed UTC − 5 as their site says, and bid
and ask are swapped until May 2009.

## Round 18 (night of 2026-12-30 to 31): the night part against the day part of a stock's return (measured on 2016 to 2018, not locked)

**Idea.** Some stocks rise mostly overnight and give it back during the day, for months. Buy at the opening auction those with weak nights and strong
days, sell short the opposite ones, close everything in the closing auction. Real auction prices for every US stock were fetched for this
(`data/equity/auction/`), because the open in daily bars is the auction price in only 34 to 93% of cases.

**Measured on 2016 to 2018, before costs:** 6.0 ± 1.1 bp a day, positive in 27 of 30 months. Codex rebuilt all 63,300 picks with its own code and got
the same ones. It was still not locked, for four reasons:

- Shorts give 5.0 of the 6.0 bp, and a third of them may have been hard to borrow. Without those, 4.4 bp is left.
- After costs a passing rule needs 3.3 to 3.9 bp in the later periods. Published checks after 2013 show a much weaker effect. Codex puts the chance of passing at 3 to 4%, and at 30%
  if nothing had faded.
- Buying in the opening auction needs order types that a plain Alpaca account doesn't have. At Interactive Brokers the minimum fee per order costs a
  $25,000 account about 28 bp a day.
- Leaving early doesn't save it. **Our own first table was wrong here:** auction prices are as traded and the five-minute bars are adjusted for later
  splits, and mixing them showed 6.8 bp within five minutes. On the same footing it is 1.9 bp. The best exit, 09:55, earns 6.7, 5.1 and 3.2 bp in 2016, 2017 and 2018, falling, with
  half a spread still to pay.

**Overnight gaps**, also measured on 2016 to 2018: single gap-downs went on falling and clustered ones bounced, but the average trade was only 14 bp and the published
evidence speaks against both. Dropped.

## T32 (round 19): stocks against Treasuries, ahead of funds that go back to 60/40. A near miss, and no money in it now

**Idea.** Funds that hold 60% stocks and 40% bonds must sell stocks and buy bonds after stocks have risen, at the latest at the end of the month. The rule stands
ahead of them. It copies a study by Harvey, Mazzoleni and Melone (2025), whose years cover nearly all of ours, so a pass would only have confirmed it.

| Period | Net a day | Error | p | Mark | Verdict |
|---|---|---|---|---|---|
| 1997 to 2010 | +3.15 bp | 1.07 | 0.015% | 5% | passed; 2008 alone made 60% |
| 2011 to 2024 | +1.96 | 1.08 | 0.64% | 0.56% | **fail, by a hair** |
| both together | +2.54 | 0.76 | 0.004% | 0.15% | below its mark, but the second period decides |

**What the attack showed.** Codex rebuilt it with its own code and got the same numbers, and no data fault changes them. The gain sits in crashes: without March 2020
the second period's Sharpe ratio (gain per year over scatter per year) falls from 0.64 to 0.39, and without its ten best months it is negative. A plain bet on a bounce after yesterday's move explains all but
0.12 bp a day of it. One day late it loses. Traded with real funds at the next open, 2016 to 2024, it made about 0.16% a year. Kept on record, no money.

**Also in round 19:** government bonds of other countries at the end of the month (a sister of T27). The yields exist from 1987 on, but most of any gain would be the same as the American one. Codex put
one chance in three at 8.9 bp a month of independent gain; a pass would earn about 1% a year. Not locked.

## Round 20: other places where someone must trade at a fixed time (measured on training years, not locked)

- **Limit orders in the closing auction of stocks** (2016 to 2018). The auction moves the price by 1.8 bp in the middle case and by less than 19 bp in 99 of 100. Too little to
  live on. Dropped.
- **Yesterday's losers bought and winners sold, from auction to auction** (2016 to 2018). At most 4 bp a day, even with a look into the future. Dropped.
- **Selling a coin the second after it paid out funding** (2020 to 2022). The price does fall by about the payment, but within 15 seconds, and Binance can still charge the payment
  to a position opened in those seconds. No free money. Dropped.

### T33 (round 20): coins bought in the last hour before a large funding payment. The effect is there, the trade is not good enough

When a coin contract trades far below its coin, shorts must pay longs at a fixed second. On 2020 to 2022 the contract climbs in the last hour before a large payment: 87 ± 24 bp before costs, 64 after.
The climb grows with the payment, and there is none in the hour before. But the ten best of 548 moments carry most of the gain (26 ± 15 without them), and more than half of the training gain would have to
survive to pass the second period. Our own rules kept about 40%. With the assumptions written out my chance of passing came to 25%, under the one in three asked for. I had left it unlocked for that reason. The main session lifted the limit for this one rule,
before anyone had seen a return from 2023 on, and it was locked unchanged as test 35.

| Period | Before costs | Net a moment | Error | p | Mark | Verdict |
|---|---|---|---|---|---|---|
| 2023 to 2024, 861 moments | +38.8 bp | +17.5 | 10.7 | 6.9% | 5% | **fail** |
| 2025 to August 2026 | | | | | | not opened |

- **What came back:** the contract closed its gap to the coin by 55 ± 8 bp in that hour, against 59 ± 10 in training. Part of it now
  comes earlier: in the hour before, the gap closed by 30 ± 6 bp, against 3 ± 12 in training (`t33-gap.mjs`).
- **What didn't:** in training the coin itself rose by 54 ± 25 bp in the same hour. In 2023 and 2024 it moved −8 ± 14. That half of the training gain was luck or the mood of those years.
- **It would hardly have paid.** Without the ten best moments 1.8 ± 10.1. At double cost −3.7. With at most a fifth of the money in one coin, 2.8 bp of the account a moment, 24% in all over two years.
- **Seen afterwards, so it proves nothing:** estimates of 2% and more made 156 ± 30 bp before costs, smaller ones between −4 and 22. In training those same payments made no more than the ones of 1 to 2%.
- **What may be said about the reason (Codex, after the result).** It rebuilt all 1,119 trades with its own code: the same, and no data fault. Compared with hours of the same coin and the same gap but without a payment, the gap closes
  21 ± 6 bp more before a payment in 2023 and 2024 (38 ± 6 in training). So the payment plays a part, but only about a quarter of the 55 bp can be tied to it; most comes from extreme gaps for which no comparison exists. An
  earlier version of this text said the reason was right. That was too strong. [Report](research/2026-12-31-lab/attack-T33-result-codex.md).
- **Finished on these years.** No variant, no other threshold, no other minute. Details in `docs/research/2026-12-31-lab/LOCKS.md`.

## Round 21: slow trend and carry across many markets (research only, nothing downloaded, nothing locked)

- **Trend following** (each market held up or down by its own past year) has the longest record of all: a Sharpe ratio of 0.76 after costs from 1880 to 2016. But it fell from 1.70 in the 1970s to 0.41 in 2010 to 2016, and what funds really
  earned was 0.05 in 2010 to 2018. Currency carry fell from 1.07 before 2010 to 0.11 after.
- **It can't pass here.** The second period needs a Sharpe ratio of about 0.5 even over 25 years; with the 25 markets we could get, 0.3 to 0.4 is the honest expectation. Clean, free daily prices for enough markets weren't found either.
- For the user it is worth knowing that this is the best documented slow method there is, that a small account can't hold 20 or more markets itself, and that funds do it for 0.75 to 0.90% a year. Whether to hold one is a decision
  about how to spread savings, not a finding of the lab. Grok's report: `docs/research/2026-12-31-lab/round21-grok.md`.

## Round 22: a search through our own archive, and for methods with a public record (nothing locked)

- **Codex wrote down twelve ideas first and then measured each once on 2020 to 2022** (hourly crypto archive and options): orders split over hours, rushes of small traders, stops at round prices, hedges with Bitcoin, Bybit
  leading Binance, option strikes and expiry, the London price hour and others. Eight had 500 moments or more. **None came near the bar.** The best of those, coins sold short when a burst of trading dries up, earned 7.4 ± 9.7 bp before 29 bp of cost, and
  turns negative without the coins that died later.
- **The bar was new:** an idea must still pass after losing 60% of its training gain, because our own rules kept about 40% on the way to a second period.
- **Grok looked for a public forward record** of at least a year since 2023, after costs, open to a small account and ahead of simply holding the market. **It found none that meets all of this.** A large study of 204 published stock effects puts the average at about 0.04%
  a month after spreads (Chen and Velikov, 2023). Its own best idea, closed-end funds at wide discounts, it gives a 20% chance.
- Reports: `docs/research/2026-12-31-lab/round22-codex.md` and `round22-grok.md`.

## Round 23: could the trades that die of costs be done more cheaply? (research and measuring, nothing locked)

Three crypto rules earned money before costs in years they weren't built on: T19 19.9 ± 9.9 bp and T20 11.3 ± 3.7 since 2024, T33 38.8 ± 10.7 in 2023 and 2024. On Binance they cost 16, 18 and 21 bp, 10 of it in fees.

- **Venues without fees don't help.** Lighter, the cheapest on large coins, has barred residents of Turkey since 16 December 2026. Variational charges no fee, but the cost sits in its spread. In coins that had just moved 10% or more
  a round trip of $1,000 cost about 43 bp there against 13 on Binance, fees included. **That figure comes mostly from small coins.** In the busiest ones, more than $240 million a day, which are all that T19 trades, it was about 12 against 11 (five coins): no
  cheaper, and not dearer either. Table, sources and later samples: `docs/research/2026-12-31-lab/round23-venues.md`.
- **Codex attacked the gains themselves** ([report](research/2026-12-31-lab/round23-codex.md)). They aren't an artefact of the bid and ask: one to five minutes later they are nearly the same, and Bybit's prices moved alike. But T19 and T20 earn
  their gain in three exceptional months, make about 15 trades a day around the clock, share 80% of T19's trades, and would need nearly nine years of new data for a verdict even at 6 bp of cost.
- **T33 is the only one Codex would follow on new data.** At 6 bp of cost its gain would show in 1.4 years, or 8 years if half of it is left. No venue was found where it costs 6 bp, and by the lab's marks it failed. Whether to follow a failed rule on
  new data is Melih's decision; it isn't on the list in `FORWARD.md`.
- Grok's part is missing: its weekly limit ran out during the round.

## Round 24: four new directions (measured on training years, nothing locked)

The bar is the one of round 22: with 60% of its training gain gone, a rule must still pay its costs and clear the second period's mark.

**1. US stocks that fall suddenly inside the session.** This is T29's reason in another market: whoever has a buy order waiting when someone must sell fast is paid for it. Measured on 2016 to 2018, on the 1,500 busiest stocks,
leaving out those that opened 5% or more away from the last close, because their news was already out.

- **The reason holds in stocks too.** Where the price fell 7% under its level of the last half hour, it stood about 90 bp higher ten minutes later (995 cases on 458 days). After news it kept falling.
- **The trade does not hold.** All figures are averages per day:

| How it is bought, sold about ten minutes later | Before the spread | At real quotes | Would have to keep |
|---|---|---|---|
| At market, the minute after the level is crossed | 81 | +37 ± 11 | about 70% |
| Order sent once the price is within 4% of the level | 74 | +56 ± 12 | about 55% |
| Order always resting under all 1,500 stocks | 95 | +78 ± 13 | about 48% |
| At market after a fall of 3% within one minute | 89 | not fetched; the spread would take about 45 | about 80% |

- Our limit is 40%. The spread is why: at the purchase it was 34 bp in the middle case and 50 on average. The third row would also tie up about 75 times the account in waiting orders, so nobody could trade it.
- **Where the gain sits:** in falls that come without warning. If the price sinks slowly towards the level, little comes back; if it gets there from 3% or more above within a minute, about 230 bp do. A person at a screen can't have an order there in time.
- No return from 2019 on was looked at. Scripts: `falls-training.mjs`, `falls-path.mjs`, `falls-quotes.mjs`, `falls-spreads.mjs`, `falls-near.mjs`, `falls-sudden.mjs`; data: `lab/stocks/fetch-falls.js`.

**2. Shares bought before the day results are due.** Codex measured four versions it had written down first ([report](research/2026-12-31-lab/round24-codex.md)). The best earned 0.4 ± 1.4 bp a day before costs of 1.7. The same stocks did better three weeks earlier.
Dropped.

**3. Things that must be worth the same, on Binance spot** (dollar coins against each other, coins against their wrapped or staked twins). Apart from one coin that has only the name in common with a dollar coin (FRAX in 2026), a low of 1% or more under the
usual price came about a hundred times in eight years, bunched in a few crises, and some of those were real failures (UST in 2022). Too few and too bunched to test, and the losses are of the kind that takes everything. Dropped.

**4. Korea.** Upbit says that all data from its interface belongs to it and may not be used without permission, and we found nothing that clearly allows this use. As agreed, nothing was downloaded. Bithumb's terms couldn't be found. Dropped.

Also weighed and not measured: coins bought and their dated futures sold until delivery. That gain is locked in at the purchase, but it has been roughly one point a year over Treasury bills lately, with four deliveries a year. It can't be tested here and isn't
what we are looking for.

## Round 25: a second search through our own archive, stocks, funds and currencies (nothing locked)

Codex wrote down twelve ideas and then measured each once, on 2016 to 2018 (currencies on 2003 to 2014), all closed the same day: shares after results when companies may buy back again, late results, donated shares, new large shareholders,
expiring lockups, dividends, borrowing limits on cheap stocks, late openings, day traders reducing at 15:45, bond funds and gold at their price hours, yen at the Tokyo morning. **None came near the 40% limit.**
The nearest, selling the small-company fund IWM from 15:45 to 15:58, earned 1.31 ± 0.57 bp a day before 2 bp of cost; it would have to keep 309% of its gain.
Report: `docs/research/2026-12-31-lab/round25-codex.md`.

## Round 26: two contracts on the same coin (measured on 2021 and 2022, nothing locked)

**Idea.** Binance had perpetuals on the same coin against USDT and, much thinner, against BUSD (since 2024 against USDC). They must be worth the same. An order resting a little away from the busy contract's price is filled when someone pushes the thin one off.

- **An order moved once a minute loses.** 0.5, 0.8 and 1.2% away, sold a minute later: −13.3 ± 0.2, −10.1 ± 0.6 and −5.5 ± 1.4 bp a day after 12 bp of cost. Nine fills in ten came because the busy contract had moved as well. Where it had not, a fill earned
  27 to 72 bp a day, but that is only known afterwards.
- **An order that follows within seconds earns nothing either.** Single trades of 600 contract-days drawn at random (seed 1), 27 versions: 1, 3 or 10 seconds behind the busy contract, 0.5 to 1.2% away, closed after 10, 60 or 300 seconds at real prices, 7 bp of fees.
  Averages a day run from −15.7 to +29.2 bp, none more than 1.6 standard errors above zero, and only one of the 27 stays above zero without its ten best days (+0.3 bp). The quicker the order follows, the fewer the fills (550 at 1 second and 0.8%, 1,505 at 10).
- **Not tested:** faster than one second. That is a contest between machines beside the exchange, not for us.
- No return from 2023 on was looked at. Scripts: `lab/crypto/fetch-twins.js`, `lab/crypto/fetch-twin-ticks.js`, `docs/research/2026-12-31-lab/twins-training.mjs`, `twins-days.mjs`, `twins-ticks.mjs`. The research session wrote the rule before any number; the main session ran the tick
  test, because the research session was held at a confirmation prompt from about 04:00. An early file, `data/vision/twin-ticks/GMTBUSD/2022-06-13.json`, was written before a fault in the reader was mended; it was not used and must be fetched again.

## Round 27: US stocks held for 5 to 20 sessions, overnight included (nothing locked)

Codex wrote down thirteen ideas and measured each once on 2016 to 2018, against forty stocks of about the same trading: tax sales when shares vest, insiders' monthly sales plans, expiring options, secondary offerings, conversions, option grants, reverse and forward splits,
index buying, shares paid in takeovers, restructurings, new debt, leveraged funds. **None came near the 40% limit.** Buying after managers receive options earned 39.7 ± 17.6 bp a trade before 20 bp of cost, but would have to keep 241% of it, and most came from
biotechnology. Locked tests with holding times of 5 to 60 sessions (T14, T16, T25, T26) had failed before. Report: `docs/research/2026-12-31-lab/round27-codex.md`.
