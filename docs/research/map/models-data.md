# The questions that compare two learned models: what the data can answer

Counts from real data for B01 to B06, C03 to C10, C16, C17, D01 to D10, D13 to D17, I01, I02, Z01 and Z02 of [QUESTIONS](QUESTIONS.md), taken on 2026-12-31. How a fact goes together with what came after it was not looked at. The code is `rust/crates/map-crypto/src/models`, the register's part [register/models.json](register/models.json).

**All data is there, all 35 questions reach their least number of dates, and the leak check finds nothing in any of them.**

## Counts

"Moments" are those with every fact and an outcome, by year 2021 / 2022 / 2023. "Rows" counts them for each coin. "Dates" don't overlap. "Effect" is the smallest one that can be seen, as a share of the scatter of one date, if all dates were independent. It comes from a sample of made-up noise and is uncertain by about a fifth. "Fact missing" is the share of rows left out because at least one fact isn't known, by year 2020 / 2021 / 2022 / 2023. Times are on two threads: building the rows, and with the leak check of ten futures.

| Question | Span | Moments scored, by year | Rows | Dates | Least | Effect | Fact missing | Build | With leaks |
|---|---|---|---|---|---|---|---|---|---|
| B01 | 4h | 7,970 / 8,736 / 8,732 | 25,438 | 6,360 | 200 | 0.06 | 9.0% / 9.0% / 0.3% / 0.3% | 3 s | 6 s |
| B02 | 1d | 332 / 364 / 363 | 1,059 | 1,059 | 200 | 0.14 | 9.3% / 9.0% / 0.3% / 0.3% | 3 s | 5 s |
| B03 | 4h | 7,970 / 8,736 / 8,732 | 25,438 | 6,360 | 200 | 0.06 | 9.0% / 9.0% / 0.3% / 0.3% | 3 s | 6 s |
| B04 | 1d | 332 / 364 / 363 | 1,059 | 1,059 | 200 | 0.14 | 9.3% / 9.0% / 0.3% / 0.3% | 3 s | 5 s |
| B05 | 4h | 7,970 / 8,760 / 8,756 | 1,220,487 | 6,372 | 200 | 0.06 | 16.2% / 12.4% / 3.4% / 5.6% | 5 s | 30 s |
| B06 | 1d | 332 / 365 / 364 | 50,774 | 1,061 | 200 | 0.14 | 17.0% / 12.4% / 3.4% / 5.7% | 9 s | 14 s |
| C03 | 4h | 8,729 / 8,760 / 8,752 | 1,274,717 | 6,564 | 200 | 0.06 | 14.6% / 2.0% / 1.9% / 5.1% | 4 s | 17 s |
| C04 | 1d | 363 / 365 / 364 | 52,950 | 1,092 | 200 | 0.14 | 15.7% / 2.4% / 2.0% / 5.3% | 3 s | 7 s |
| C05 | 4h | – / 4,416 / 8,695 | 629,578 | 3,283 | 200 | 0.08 | – / 5.9% / 2.9% / 5.8% | 4 s | 13 s |
| C06 | 1d | – / 184 / 353 | 25,689 | 537 | 200 | 0.19 | – / 24.1% / 4.3% / 8.5% | 3 s | 7 s |
| C07 | 4h | 8,632 / 8,760 / 8,756 | 1,271,404 | 6,538 | 200 | 0.06 | 14.2% / 3.1% / 1.9% / 4.7% | 4 s | 17 s |
| C08 | 1d | 358 / 365 / 364 | 52,687 | 1,087 | 200 | 0.14 | 15.8% / 3.7% / 2.1% / 5.2% | 3 s | 7 s |
| C09 | 1d | 363 / 365 / 364 | 52,575 | 1,092 | 200 | 0.14 | 18.7% / 2.9% / 2.5% / 6.2% | 3 s | 8 s |
| C10 | 4h | – / 8,760 / 8,741 | 35,000 | 4,378 | 200 | 0.09 | – / 0.4% / 0.0% / 0.2% | 3 s | 6 s |
| C16 | 4h | 7,926 / 8,760 / 8,752 | 1,077,650 | 6,363 | 200 | 0.06 | 1.3% / 9.9% / 0.5% / 1.1% | 10 s | 34 s |
| C17 | 1d | 331 / 365 / 364 | 44,878 | 1,060 | 200 | 0.14 | 2.1% / 9.7% / 0.5% / 1.1% | 9 s | 22 s |
| D01 | 1d | 365 / 365 / 364 | 49,449 | 1,094 | 200 | 0.15 | 53.5% / 10.3% / 6.1% / 12.4% | 29 s | 48 s |
| D02 | 1w | 365 / 365 / 358 | 49,183 | 156 | 100 | 0.56 | 53.5% / 10.3% / 6.1% / 12.3% | 29 s | 49 s |
| D03 | 1d | – / 184 / 335 | 23,506 | 519 | 200 | 0.20 | – / 98.9% / 23.0% / 19.1% | 25 s | 52 s |
| D04 | 1w | – / 184 / 329 | 23,254 | 76 | 60 | 0.76 | – / 98.9% / 23.0% / 19.1% | 25 s | 53 s |
| D05 | 1d | – / 184 / 335 | 23,506 | 519 | 200 | 0.20 | – / 98.9% / 23.0% / 19.1% | 25 s | 52 s |
| D06 | 1w | – / 184 / 329 | 23,254 | 76 | 60 | 0.76 | – / 98.9% / 23.0% / 19.1% | 24 s | 51 s |
| D07 | 1d | 365 / 365 / 364 | 49,449 | 1,094 | 200 | 0.15 | 53.5% / 10.3% / 6.1% / 12.4% | 40 s | 67 s |
| D08 | 1w | 365 / 365 / 358 | 49,183 | 156 | 100 | 0.56 | 53.5% / 10.3% / 6.1% / 12.3% | 42 s | 70 s |
| D09 | 1d | 365 / 365 / 364 | 1,094 | 1,094 | 200 | 0.15 | 32.6% / 0.0% / 0.0% / 0.0% | 3 s | 6 s |
| D10 | 1w | 365 / 365 / 358 | 1,088 | 156 | 100 | 0.56 | 32.6% / 0.0% / 0.0% / 0.0% | 4 s | 6 s |
| D13 | 1d | 365 / 365 / 364 | 49,449 | 1,094 | 200 | 0.15 | 53.6% / 10.3% / 6.1% / 12.4% | 42 s | 70 s |
| D14 | 1d | 365 / 365 / 364 | 1,094 | 1,094 | 200 | 0.15 | 32.6% / 0.0% / 0.0% / 0.0% | 43 s | 72 s |
| D15 | 1d | 365 / 365 / 364 | 49,449 | 1,094 | 200 | 0.15 | 61.1% / 10.3% / 6.1% / 12.4% | 42 s | 76 s |
| D16 | 1d | 365 / 365 / 364 | 49,449 | 1,094 | 200 | 0.15 | 53.6% / 10.3% / 6.1% / 12.4% | 43 s | 84 s |
| D17 | 1d | 365 / 365 / 364 | 49,449 | 1,094 | 200 | 0.15 | 53.6% / 10.3% / 6.1% / 12.4% | 42 s | 70 s |
| I01 | 4h | 1,943 / 2,184 / 2,182 | 6,309 | 6,309 | 200 | 0.08 | as Z | 141 s | 271 s |
| I02 | 1d | 325 / 364 / 363 | 1,052 | 1,052 | 200 | 0.15 | as Z | 89 s | 178 s |
| Z01 | 4h | 1,943 / 2,184 / 2,182 | 263,006 | 6,309 | 200 | 0.06 | 3.7% / 12.8% / 2.8% / 2.8% | 84 s | 206 s |
| Z02 | 1d | 325 / 364 / 363 | 43,844 | 1,052 | 200 | 0.14 | 4.5% / 12.5% / 2.8% / 2.7% | 81 s | 164 s |

C05, C06 and D03 to D06 begin in December 2021 and are scored from July 2022 on, C10 learns on 2021 and is scored from 2022 on. Study I hands over results and no rows; it uses only coins with every fact, as Z does.

**The short questions can say less than the others.** C05, C06 and D03 to D06 have a year and a half of scored days: 39 blocks of 14 days, 18 of 30, and too few of 90. **D04 and D06 have 76 dates of a week, 16 more than the least.**

**D03 to D06 learn little before their first scores.** Open interest begins in December 2021, and its place among 90 days is known for most coins from about March 2022. So the first fold learns on about four months, not seven. For D04 and D06 that is some 16 weeks.

## What is missing, and why

- **2020:** crypto's facts need 30 to 90 days before them, and contracts and spot markets were young. For D01, D02, D07, D08 and D13 to D17 more than half of 2020's rows go, because the place of trading volume among 90 days needs four months, and new coins need them later too (6% to 12% a year). D15 loses 61%: its model says nothing before its first fit. Only the learning years are touched.
- **25 July to 24 August 2021:** the premium has a hole in July. Its level over 30 days, and so crowded longs, isn't known for a month. B01 to B06, C16, C17, I and Z have no scored moment there.
- **2023:** 4% to 5% of the rows have no usual trading volume: young contracts among the busy coins.
- **No outcome:** at most 8 rows of a year, coins without a trade in the hour after the decision.

## Time and memory

- Highest use of memory while counting: 1.5 GB (B05, C16, Z01), under 0.9 GB for the questions over a day.
- **Longer than a minute:** D07, D08 and D13 to D17 build in about 45 s and take 67 to 84 s with the leak check, I02 and Z02 about 3 minutes, Z01 3.5 and I01 4.5. The time goes into places among 90 days, one column of which takes 9 s.
- The judge's own fits come on top. On made-up markets with a third of the coins they took 45 s for C16 and 110 s for Z01, so expect two to six minutes on real data. This wasn't measured, because it would mean asking the question.

## How the open words were read

QUESTIONS.md leaves these open. Each was read in the plainest way, before any result.

**Moments and coins**

- Questions over four hours are decided at every full hour, except **I01 and Z01: every fourth hour** (0, 4, 8, ... UTC). With every hour they have 1.3 million rows of 161 and more facts, which don't fit into memory. Their dates don't change: they are four hours long either way. Questions over a day or a week are decided at midnight UTC.
- A moment whose span ends after 2023 is left out.
- "Busy coins" are the 50 of the table at that moment. For **C16, C17, I and Z** they are taken without Bitcoin and Ether and with contracts at least 130 days old: many of their facts need 90 days before and a month before that, and a tree would otherwise learn "young" from missing values. About 42 coins are left at a moment.
- A coin that comes back in new units is a new coin.

**Outcomes**

- A move begins with the first price after the decision. Without a trade within that hour there is no outcome. When there is no price at the end of the span, the next one counts and the outcome lasts until then.
- One unit is `unit-1d` for a day and `unit-7d` for a week. A fall or move of more than one unit (D03 to D06) is measured from start to end, not at the worst point.
- "In the top fifth" and "middle three fifths" (D01, D02, D07 to D10): the place of the next span's value among the hourly values of the same length in the 90 days up to the decision, at or above 0.8, or from 0.2 to 0.8. "Back in the middle" is asked on every day, also after days that were in the middle already, because the page says that every day is scored.
- The market's spread is that of the busy coins without Bitcoin and Ether.

**Facts**

- The base is that of MAP-DESIGN.md: move over the span, a day and a week, volatility, Bitcoin's and Ether's move over the span, trading volume against usual, hour of the day. In Ether's own questions its second move is left out. At midnight the hour is always the same number and says nothing.
- **B01 to B04:** Bitcoin's volume is that of the last hour for four hours, and of the last day for a day. **B05, B06:** each coin's own distance from its high, move against Bitcoin, spot demand, crowded longs and volume (for a day it is in the base already), and as liquidity the size of moves per dollar and the dollars traded a day.
- **C07, C08:** the premium's change over the span. **C10:** the gap and its change over four hours, learning on 2021 first. **C16, C17:** the 15 columns of study C with full years. Two more only serve to find equal moves and aren't among them.
- **D:** the product is change × today's place of the same measurement. For the spread (D09, D10, D14) the usual forecast is the spread of a day, a week and a month, and its place today. D14 takes the coins' states and changes as averages over the busy coins.
- **D15:** one hidden Markov model for all coins, on the logarithm of the last day's volatility over that of 30 days. The chances of changing between calm, middle and wild depend on the change of volume over three days. Fitted anew each quarter on the days before it. The facts are the chances that tomorrow is a middle or a wild day.
- **D16:** the probability that a new level of volatility began within the last three days. The probability for the last day alone says little, since one day can't tell a new level from a wild day. How often breaks come is chosen each quarter from the days before it.
- **Z:** the base also holds T11's 14 facts, as values and as ranks among the coins (T11 used the ranks), and round 22's 15. New are all other facts with full years.

**Study I**

- Both sets of trees only buy. So both hold the same number of coins in the same direction, and the market is no part of their difference.
- The best tenth is rounded, and at least one coin. Stop and target are fixed at the decision from the last known price. A trade that didn't come about earns 0.
- Both use the same settings, chosen for both together inside the learning years.
- The described waiting order lies 0.2 units below the last price and waits a quarter of the span. It is filled only when the price goes through it.

## The leak check

`map count` builds the whole work again in ten other futures. With all columns of four years that would take a quarter of an hour for a question. Instead, for each future two small tables are built from the hours around the cut, one with the real inputs and one in which everything that became known after the cut is changed or gone. Up to the cut they have to agree bit by bit. Where they don't, the changed number replaces the kept one, and the judge's check reports it. Every number also passes `sees` with the time of the row it was read from.

- **Tested:** facts read one hour too late are caught in B, C, D, D15, D16 and I, and so are four columns that were made to know too much (an hour, a day, 100 hours, the average of all years).
- **Not seen:** a column that looks more than ten days ahead without showing it within them. The table's own test covers all columns over all years.
- **Study I needed more:** the judge sees no facts there and compares only results that were over before the cut. A fact read up to a span too late would have passed. Now each point carries the chosen trades as its key, so a changed choice is another decision.

## Good to know when the answers are read

- **D17 can be "yes" without any change of regime.** A coin that is usually calmer returns to a lower level, and a line has one level for all. On two made-up markets without any planted effect, trees beat the line by 0.002 (p 0.0002), because Bitcoin is calmer there than the others. With an ordinary coin in Bitcoin's place the gain was gone (p 0.14 and 0.99); without the dead, halted and quiet coins it stayed. A planted bend gave 0.014. All other questions found nothing on a market without an effect. Of these, B05, C16, I01 and Z01 were asked there once by hand (p 0.11, 0.26, 0.29 and 0.14), because they take too long for the tests, and C03 wasn't.
- **C10:** the gap of Bitcoin and of Ether move together (correlation 0.88 in 2021, 0.97 in 2022, 0.98 in 2023; for the change over four hours 0.79, 0.87, 0.88). What both share is USDT's price against the dollar and any US demand for both coins at once, which these data can't tell apart. So USDT makes up at most 88% to 98% of the gap's variance, and at most 79% to 88% of its change's.
- **B's table** counts 68 breakouts, 44 and 31 from 2021 to 2023 when events are a day apart, just as QUESTIONS.md says (29, 12 and 27 breakouts by year; the step with crowded longs has 13). In 2022 only three breakouts are left at the third step.

## Run it again

From `rust/`: `cargo run -p map-crypto --example models -- <command>`, with `register` (writes the register's part), `count <id> ...` or `count all`, `steps` (days of B's table) or `gap` (Coinbase's gap). None of them shows a result.
