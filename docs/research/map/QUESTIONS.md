# The register of the map, in words

**Second draft of 2026-12-31, not frozen.** Written before anyone looked at a result, and repaired after Codex had attacked it ([its review](codex-questions.md)): it counted events, and looked at nothing that came after them. `map/register.json` is made from this page. After freezing, a question can only be marked void, and it still counts.
The studies are those of [ROADMAP](../../ROADMAP.md), stage 2; years, folds and words are those of [MAP-DESIGN](../../MAP-DESIGN.md).

## Three families, each with its own bar

Easy findings must not lower the bar for hard ones. That prices lead each other by seconds, and that volatility can be forecast, is known; ten such findings in one list would let weak claims about money pass behind them. So the 10% share of false findings is divided:

| Family | What is in it | Share |
|---|---|---|
| **M**, money | Gain over an hour or more | 5% |
| **T**, timing | Gain over 15 minutes or less | 2.5% |
| **R**, risk | Forecasts of volatility, spread between coins, and chances | 2.5% |

Within a family the bar is Benjamini-Yekutieli over all its questions, void and unanswerable ones included.

## Words with a fixed meaning

| Word | Meaning |
|---|---|
| Decision | At a full hour UTC, from facts known then. Daily questions: at midnight UTC. Entered at the first price after it, and the outcome lasts a full span from there. E02 to E04 are decided at every full hour although they last a day, because at midnight alone they miss their least number of dates by a few. Below one hour: at the end of each span |
| Busy coins | The 50 contracts with the largest sum of USDT trading in the 30 days before, chosen anew every midnight, dead ones included, things that aren't coins left out. "20 coins" are the first 20 without Bitcoin and Ether |
| Usual | The plain average of the 30 days before, without the span that is measured |
| In units | Divided by the standard deviation of the same measurement over the 30 days before, again without the span that is measured. Moves are divided as they are. Levels that aren't near zero by themselves (funding, premium, volatility, long/short ratio) have their average of the same 30 days taken off first, and are cut at ±5, because funding that hardly moves would otherwise count hundreds of units |
| Rest | A coin's logarithmic hourly move minus an intercept and its shares of Bitcoin's and Ether's moves, by least squares over the 60 days before. The shares are fixed at the decision and used for the outcome too. **The gain of a rest** is the coin's simple return minus its shares of Bitcoin's and Ether's, without the intercept, because nobody can earn that. Bitcoin has no rest, Ether's is after Bitcoin alone |
| Demand | (2 × market buying − trading volume) ÷ usual trading volume, in USDT. Spot and futures apart. "In its top 30%" means against the 720 hours before, counted in the direction of the move |
| Open interest | Number of contracts, never dollars: otherwise the price itself is in it. Around outages of Binance it is partly summed or frozen: the coins and days listed for that in [DATA](DATA.md) count as missing, for events and equal moves alike. That list is made from open interest alone, without looking at prices |
| Large move | A rest of at least 2.5 units within an hour. After one, the same coin counts again only when the span is over |
| Equal moves | Five **earlier** large moves whose outcome was already over, in the same direction, without the condition that is asked about: the nearest in size, volatility before it and Bitcoin's move, each measured in units. The size may differ by half a unit or a quarter of itself, the other two by one unit; where a question needs a wider limit, its entry in the register says so. One move serves as an equal at 20 moments at most, within 90 days. Fewer than five: the event is left out |
| Crowded longs | Average of funding and premium, each in units. The long/short ratio isn't in it: except for Bitcoin it begins only in December 2021 and would silently take two years from every question that uses this fact. It isn't a full-year fact for C16, C17, I and Z either |
| Base | The base facts of the design page. **The fact that is asked about is never in it,** nor another form of it |
| Line, trees | Ridge regression; small boosted trees. Settings, position size and seeds are those of the judge (`JUDGE.md`), chosen inside the learning years |
| Missing | If one fact is missing, the moment is left out for **both** models. The share left out is on every page. **C16, C17, I and Z are therefore about the busy coins without Bitcoin and Ether,** which have no rest or shares of their own, and only about contracts at least 130 days old; of those coins' moments 44% are left in 2020, which is only learned from, and 78 to 91% in the scored years |
| Full-year facts | Known for at least 85% of the busy coins' moments in every year, contracts at least 130 days old. The list is made by that rule in the program (`facts::full_years`), 161 facts on 2026-12-31 |

"+" expects a gain in the direction named, "0" looks both ways. **Smallest number of dates:** 200 for spans up to a day, 100 for a week, unless stated. Coins at one moment are one date, and outcomes that overlap in time are one date.

A question with less than two years of data can come out as "promising, needs more months" at best. They are marked **short**.

## A. Who leads (gain, line)

Fact added: the leader's last move over the span, in units, as **one** fact. For A15 to A18 it is the futures' move minus the spot's; for A19 to A24 the average of Bitcoin and Ether. **The base for study A is the follower's own last move, its volatility and volume, and the hour of the day,** without any move of the leader.
The outcome is the follower's next move over the same span. Entry: 1 second after the decision for 10 seconds; 5 seconds after it for the longer spans where seconds exist (A01 to A18); else the open of the next minute. A second or minute without a trade in either market is left out, so an old price can't look like a follower.

| Id | Leader → follower | Span | Side | Family |
|---|---|---|---|---|
| A01 to A07 | Bitcoin → Ether | 10 s, 1 min, 15 min, 1 h, 4 h, 1 day, 1 week | + | T T T M M M M |
| A08 to A14 | Ether → Bitcoin | the same | + | T T T M M M M |
| A15 to A18 | Futures → spot, Bitcoin and Ether together | 10 s, 1 min, 15 min, 1 h | + | T T T M |
| A19 to A24 | Bitcoin and Ether → 20 coins | 1 min, 15 min, 1 h, 4 h, 1 day, 1 week | + | T T M M M M |
| A25 to A27 | QQQ → Bitcoin, regular US hours | 1 min, 15 min, 1 h | + | T T M |
| A28 to A30 | Coinbase → Binance, Bitcoin and Ether together, from 2021 | 1 min, 15 min, 1 h | + | T T M |

Described beside each, without a bar: the same with entry 5 and 30 seconds later where seconds exist, and one minute later elsewhere. We have trades, not quotes, so the bounce between bid and ask is estimated from it.

## B. The same under conditions (gain)

Conditions, graded: distance of Bitcoin from its 20-day high, Bitcoin's volume, change of Ether against Bitcoin over a week, Ether's spot demand over a day, crowded longs in Ether.

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| B01, B02 | Do the five conditions improve the line's forecast of Ether? | 4 h, 1 day | + | M |
| B03, B04 | Do trees with the same facts beat the line? | 4 h, 1 day | + | M |
| B05, B06 | The same on the 50 coins, with each coin's own conditions and trading liquidity: do trees beat the line? | 4 h, 1 day | + | M |

**Described, no bar:** the table of the user's review. A breakout is an hourly close of the Bitcoin contract above the 480 hourly highs before it. Steps: all; volume of that hour in its top 30%; Ether against Bitcoin lower than a week before; then either spot demand of 24 hours higher than the day before, or crowded longs above one unit. From 2021 to 2023 there are 68 such days, then about 44 and 31, so the last steps can only be shown, not proven. For each step: number of independent breakouts, chance that Ether rises, average gain with its error, worst fall.

## C. Who moved the price (gain)

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| C01 | After a large move with spot **and** futures demand in its direction (each in its own top 30% of the 30 days before): does it go on, compared with equal moves? | 4 h | + | M |
| C02 | After a large move with futures demand in its top 30% and spot demand in its lower half: does it come back, compared with equal moves? | 4 h | + | M |
| C03, C04 | All hours, line: do spot demand and futures demand add to the base? | 4 h, 1 day | + | M |
| C05, C06 | Does the change of open interest add to those? From December 2021, learning until June 2022 and then on all earlier months, scored by half-years | 4 h, 1 day | + | M, **short** |
| C07, C08 | Do the premium and its change add to the base? | 4 h, 1 day | + | M |
| C09 | Demand added up over 1, 3 and 7 days: does it add to the base? | 1 day | + | M |
| C10 | Bitcoin and Ether: does Coinbase's price against Binance's (US spot demand) add to the base? From 2021. It is dollars against USDT, so moves of USDT itself are in it; the page has to say how much | 4 h | + | M |
| C11 | Depth within 1% on both sides, and its change over an hour. 2023, learning January to June, scored July to December; at least 150 dates | 1 h | + | M, **short** |
| C12 | How much of the depth lost in the minute of the hour with the largest loss was back 10 minutes later, both ended before the decision. Same months and dates as C11 | 1 h | + | M, **short** |
| C13 | Order-flow imbalance from orders added, orders taken back and trades, each by itself, within the best five prices of Bitcoin and Ether. Taken back = what went away minus what was traded in the same time. Amounts are measured against the same day so far (its first hour isn't scored), because the stream has become coarser over the years. Free first days without 2020-01-01, whose stream is incomplete, learning on earlier years (from 10 days on, elsewhere at least 60 are needed: there are only 11 in 2020); at least 24 scored days | 1 min | + | T |
| C14 | Plain imbalance of the best five prices, the same days | 1 min | + | T |
| C15 | After a wave of forced sales (an hour's liquidated longs in USDT, against usual trading volume, in the top 5% of the free days so far): does the price come back, compared with equal falls? Ranked apart before and after 2021-04-27, because Binance reports at most one liquidation a second for each contract since then; the first four days of each part only serve as comparison, and 2020-01-01 is missing. At least 20 days | 1 h | + | M, **short** |
| C16, C17 | All facts of study C with full years, trees: do they add to the base? | 4 h, 1 day | + | M |

**Described, no bar:** candle A and candle B of the review rebuilt in full; how well forced sales can be estimated from open interest and one-sided trading on the free days. The estimate isn't used for any question.

## D. Changes of regime (risk)

"Does knowing the change add to today's state alone?" Every day is scored, not only the days in the state, so the facts are graded: base = today's state (each measurement as its place among the 90 days before) and the usual volatility forecast (volatility of a day, a week and a month);
added = the change of the same measurements over the last three days, and their product with today's state. Chances are scored by the Brier score, volatility by QLIKE.

| Id | The change it is about | What is forecast | Span | Learner |
|---|---|---|---|---|
| D01, D02 | Calm and thin: volatility and trading volume low, volume still falling | Volatility in the top fifth of the 90 days before | 1 day, 1 week | line |
| D03, D04 | Price rising while open interest falls | A fall of more than one unit. **Short** | 1 day, 1 week | line |
| D05, D06 | Price falling while open interest rises | A move of more than one unit, up or down. **Short** | 1 day, 1 week | line |
| D07, D08 | Wild, while trading volume and the size of moves per dollar traded improve | Volatility back in the middle three fifths | 1 day, 1 week | line |
| D09, D10 | Bitcoin strong while fewer coins rise | Spread between coins (standard deviation of their moves) in its top fifth | 1 day, 1 week | line |
| D11, D12 | S&P 500 strong while fewer of the 500 busiest stocks rise. 2016 to 2021 | A fall of the index of more than one unit | 1 day, 1 week | line |
| D13 | All of these changes together, 50 coins | Tomorrow's volatility | 1 day | line |
| D14 | All of these changes together | Tomorrow's spread between coins | 1 day | line |
| D15 | Added to D13's facts: probabilities of a hidden Markov model with three states and changing transition chances, from the past only | Tomorrow's volatility | 1 day | line |
| D16 | Added to D13's facts: the probability of a break point, updated by Bayes' rule each day | Tomorrow's volatility | 1 day | line |
| D17 | D13's facts | Tomorrow's volatility: do trees beat the line? A yes can also mean only that one coin is calmer than the rest | 1 day | both |

**Described, no bar:** how often a direction lasts after each change; the few days from 2018 to 2021 with a strong index and weak members (8 by the program's definition; 7 were counted here at first).

"All of these changes" in D13 to D17 are the changes for crypto that have full years: those of D01, D02 and D07 to D10. Open interest (D03 to D06) isn't among them, because it would silently take 2020 and 2021 away, and neither is the stock market of D11 and D12.
D01 to D08 are about each of the 50 busy coins by its own state, averaged at each moment; D09, D10 and D14 are about the market.
All in family R, side +. D03 to D06 start in December 2021, with folds as in C05; D04 and D06 need 60 dates, D02, D08, D10 and D12 100.

## E. What the market doesn't explain (gain)

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| E01, E02 | After a rest of −2.5 units within a day: does the rest recover? | 4 h, 1 day | + | M |
| E03 | The same with spot demand in its lowest 30%: does it recover **less** than the others? | 1 day | + | M |
| E04 | After a rest of +2.5 units within a day with rising open interest and spot demand in its top 30%: does it go on, compared with equal moves? From December 2021 | 1 day | + | M, **short** |
| E05 | Does the rest behave differently in hours in which at least five coins fall by 2.5 units together (their own moves, not their rests)? | 4 h | 0 | M |
| E06 | Ether after Bitcoin, Nasdaq and the dollar, regular US hours (QQQ and UUP by the minute, shares fixed at the decision): does the rest of an hour come back in the next? | 1 h | + | M |
| E07 | Stocks: rest after market, sector and size in the first half hour of the first session after results (time of filing at the SEC, sector and size as known the day before): does it go on until the close? Compared with equal first half hours of stocks without results. 2016 to 2021, SIP | to the close | + | M |

The gain of E01 to E05 is the gain of the **rest**, so a hedge is part of it. **Described, no bar:** E05 on the free days with real liquidations instead of falls together; E07 by spread and trading volume; and the same with real hedges, their costs and what is left of the market in it.

## F. Macro surprises

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| F01 | Inflation above the Cleveland Fed's last forecast: do Bitcoin and Ether together fall from 5 minutes after the release on (and rise after a figure below it)? 2020 to 2023, at least 40 releases, no learning | 4 h | + | M |
| F02 | When the first five minutes were small for the size of the surprise, does the price catch up? "Small" is measured against earlier releases only, so the first eight drop out; at least 30. **Can't be answered:** only 14 of the 40 releases after that were small. Comparing them with the others was left aside, because with 14 against 26 a move common to all releases would look like an answer. It stays in the count | 4 h | + | M |
| F03 | Does the size of the surprise improve the volatility forecast for the rest of the day, without the first five minutes? At least 30 releases | 1 day | + | R |

**Described, no bar:** the reaction by positioning before the release (crowded longs; the CFTC figures from their publication on), and how long reactions lasted compared with earlier ones

## G. Who must trade

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| G01 | After a large fall with a drop of open interest in its top 10%: does the price come back more than after equal falls without it? From December 2021 | 4 h | + | M, **short** |
| G02 | After a large fall into thin depth (lowest third before the fall): does it come back more than after equal falls into normal depth? Depth of the hour before the fall. 2023, at least 100 dates | 1 h | + | M, **short** |
| G03 | Option dealers who must follow the price (their position estimated from Deribit's trades): is tomorrow's volatility of Bitcoin and Ether higher than forecast? **Can't be answered:** Deribit's free archive no longer has trades from before 2024, and no other free source names the side. It stays in the count | 1 day | + | R |
| G04 | After a contract's first settlement that came sooner than its usual interval (that is when the change can be seen without the announcement): does the coin move against the side that now pays more often? All coins, at least 20 dates. Only 29 are known, so probably no answer | 1 day | + | M |

**Described, no bar:** T29's waves by quarter (number, fills, funding, rebound); T33's extreme gaps and the sum for two legs; how T19 and T20 faded. No question is asked about index changes and fund closings: no list of forced dates with new data was found when this page was written.

## I. Direction against trade result (gain)

Same facts (all full-year facts), same moments, same trees. One learns "up or down", the other the result of a trade with a stop at one unit and a target at two, closed at the end of the span. Each takes the best tenth of its forecasts at every decision, with equal money and the same exits. A bar that touches both stop and target is a stop.

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| I01, I02 | Does the second choose trades with a better result than the first? | 4 h, 1 day | 0 | M |

**Described, no bar:** the same after costs; the same trades entered by a resting order 0.2 units away: how many fill, what the filled ones earn and what the missed ones would have earned

## Z. All together (gain)

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| Z01, Z02 | Trees with **all** full-year facts of every study, whether they were found useful or not: do they add to the base? | 4 h, 1 day | + | M |

Only facts, never findings, go in: choosing the winners on the same years would flatter the sum. They must also beat round 22's and T11's facts, which are in the base for these two. **Described, no bar:** what is lost when one kind of information is left out.

## Count

| Study | A | B | C | D | E | F | G | I | Z | All |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Questions | 30 | 6 | 17 | 17 | 7 | 3 | 4 | 2 | 2 | **88** |

| Family | Questions | Best finding needs p below |
|---|---:|---:|
| M | 52 | 0.021% |
| T | 17 | 0.043% |
| R | 19 | 0.037% |
