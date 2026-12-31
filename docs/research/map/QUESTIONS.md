# The register of the map, in words

**Draft of 2026-12-31, not frozen.** Written before anyone looked at a result. `map/register.json` is made from this page. After freezing, a question can only be marked void, and it still counts.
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
| Decision | At a full hour, from facts known then. Entered at the first price after it. Below one hour: at the end of each span |
| Busy coins | The 50 contracts with the most trading in the 30 days before, dead ones included. "20 coins" are the first 20 of them without Bitcoin and Ether |
| Usual | Average of the 30 days before. "In units" means divided by the scatter of the 30 days before |
| Rest | A coin's move minus Bitcoin's and Ether's moves times its shares, shares estimated on the 60 days before |
| Demand | Market buying minus market selling, divided by the usual trading volume. Spot and futures apart |
| Large move | A rest of at least 2.5 units within an hour. After one, the same coin counts again only when the span is over |
| Equal moves | The five nearest large moves of other coins or days in the same year: same direction, size, volatility and Bitcoin's move |
| Crowded longs | Funding, premium and long/short ratio averaged, each in units |
| Base | The base facts of the design page. The follower's own last move is always among them |
| Line, trees | Ridge regression; small boosted trees |

"+" expects a gain in the direction named, "0" looks both ways. Every question names its smallest number of independent dates: 200 for spans up to a day unless stated, 100 for a week.

## A. Who leads (gain, line)

Fact added to the base: the leader's last move over the span, in units. The outcome is the follower's next move over the same span. Entry 1 second after the decision for 10 seconds, 5 seconds after it for a minute, else at the next minute.

| Id | Leader → follower | Span | Side | Family |
|---|---|---|---|---|
| A01 to A07 | Bitcoin → Ether | 10 s, 1 min, 15 min, 1 h, 4 h, 1 day, 1 week | + | T T T M M M M |
| A08 to A14 | Ether → Bitcoin | the same | + | T T T M M M M |
| A15 to A18 | Futures → spot, Bitcoin and Ether together | 10 s, 1 min, 15 min, 1 h | + | T T T M |
| A19 to A24 | Bitcoin and Ether → 20 coins | 1 min, 15 min, 1 h, 4 h, 1 day, 1 week | + | T T M M M M |
| A25 to A27 | QQQ → Bitcoin, regular US hours | 1 min, 15 min, 1 h | + | T T M |
| A28 to A30 | Coinbase → Binance, Bitcoin and Ether together, from 2021 | 1 min, 15 min, 1 h | + | T T M |

Described beside each, without a bar: the same with entry 5 and 30 seconds later.

## B. The same under conditions (gain)

Conditions, graded: distance of Bitcoin from its 20-day high, Bitcoin's volume, change of Ether against Bitcoin over a week, Ether's spot demand over a day, crowded longs in Ether.

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| B01, B02 | Do the five conditions improve the line's forecast of Ether? | 4 h, 1 day | + | M |
| B03, B04 | Do trees with the same facts beat the line? | 4 h, 1 day | + | M |
| B05, B06 | The same on the 50 coins, with each coin's own conditions and trading liquidity: do trees beat the line? | 4 h, 1 day | + | M |

**Described, no bar:** the table of the user's review with all its steps and both branches: number of independent breakouts, chance that Ether rises, average gain with its error, worst fall.

## C. Who moved the price (gain)

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| C01 | After a large move with spot **and** futures demand in its direction (each in its own top 30% of the 30 days before): does it go on, compared with equal moves? | 4 h | + | M |
| C02 | After a large move with futures demand in its top 30% and spot demand in its lower half: does it come back, compared with equal moves? | 4 h | + | M |
| C03, C04 | All hours, line: do spot demand and futures demand add to the base? | 4 h, 1 day | + | M |
| C05, C06 | Does the change of open interest add to those? From December 2021, learning until June 2022 and then on all earlier months, scored by half-years | 4 h, 1 day | + | M |
| C07, C08 | Do the premium and its change add to the base? | 4 h, 1 day | + | M |
| C09 | Demand added up over 1, 3 and 7 days: does it add to the base? | 1 day | + | M |
| C10 | Bitcoin and Ether: does Coinbase's price against Binance's (US spot demand) add to the base? From 2021 | 4 h | + | M |
| C11 | Depth within 1% on both sides, and its change over an hour. 2023, learning January to June, scored July to December | 1 h | + | M |
| C12 | How fast depth came back after the hour's largest move. Same months as C11 | 1 h | + | M |
| C13 | Order-flow imbalance from orders added, orders taken back and trades, each by itself. Free first days, learning on earlier years; at least 24 scored days | 1 min | + | T |
| C14 | Plain imbalance of the best five prices, the same days | 1 min | + | T |
| C15 | After a wave of forced sales (liquidations of an hour in the top 2% of the free days so far): does the price come back, compared with equal falls? At least 20 days | 1 h | + | M |
| C16, C17 | All facts of study C with full years, trees: do they add to the base? | 4 h, 1 day | + | M |

**Described, no bar:** candle A and candle B of the review rebuilt in full; how well forced sales can be estimated from open interest and one-sided trading on the free days. The estimate isn't used for any question.

## D. Changes of regime (risk)

"Does knowing it add to today's state alone?" Base: today's state and the usual volatility forecast (volatility of a day, a week and a month). Added: how the state has been changing over the last three days.

| Id | From → to | Span | Measure |
|---|---|---|---|
| D01, D02 | Calm and thin (lowest third of volatility and depth or volume) → volatility in its top fifth | 1 day, 1 week | chance |
| D03, D04 | Rising price with falling open interest → a fall of more than one unit | 1 day, 1 week | chance |
| D05, D06 | Falling price with rising open interest → a move of more than one unit, up or down | 1 day, 1 week | chance |
| D07, D08 | Wild with improving liquidity → volatility back in its middle | 1 day, 1 week | chance |
| D09, D10 | Strong Bitcoin with weakening breadth → smaller coins spread apart (top fifth) | 1 day, 1 week | chance |
| D11, D12 | Strong stock index with weak members → a fall of the index of more than one unit. Stocks, 2016 to 2021 | 1 day, 1 week | chance |
| D13 | Do the changes improve tomorrow's volatility forecast, 50 coins? | 1 day | volatility |
| D14 | Do they improve the forecast of how far coins spread apart? | 1 day | volatility |
| D15 | Do the probabilities of a hidden Markov model add to D13's forecast? | 1 day | volatility |
| D16 | Does the probability of a break point (Bayes' rule, bar by bar) add to it? | 1 day | volatility |
| D17 | Do trees that depend on the state beat the line for tomorrow's volatility? | 1 day | volatility |

All in family R, side +. D03 to D06 start in December 2021, with folds as in C05.

## E. What the market doesn't explain (gain)

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| E01, E02 | After a rest of −2.5 units within a day: does the rest recover? | 4 h, 1 day | + | M |
| E03 | The same with spot demand in its lowest 30%: does it recover **less** than the others? | 1 day | + | M |
| E04 | After a rest of +2.5 units within a day with rising open interest and spot demand in its top 30%: does it go on, compared with equal moves? From December 2021 | 1 day | + | M |
| E05 | Does the rest behave differently in hours in which at least five coins fall by 2.5 units together? | 4 h | 0 | M |
| E06 | Ether after Bitcoin, Nasdaq and the dollar, regular US hours: does the rest of an hour come back in the next? | 1 h | + | M |
| E07 | Stocks: rest after market, sector and size in the first half hour of the day after results: does it go on until the close? 2016 to 2021, SIP, at least 200 dates | to the close | + | M |

The gain of E01 to E05 is the gain of the **rest**, so a hedge is part of it. **Described, no bar:** the same with real hedges, their costs and what is left of the market in it.

## F. Macro surprises

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| F01 | Inflation above the Cleveland Fed's last forecast: do Bitcoin and Ether together fall from 5 minutes after the release on (and rise after a figure below it)? 2020 to 2023, at least 40 releases, no learning | 4 h | + | M |
| F02 | When the first five minutes were small for the size of the surprise, does the price catch up? The same releases | 4 h | + | M |
| F03 | Does the size of the surprise improve the volatility forecast for the rest of the day? | 1 day | + | R |

## G. Who must trade

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| G01 | After a large fall with a drop of open interest in its top 10%: does the price come back more than after equal falls without it? From December 2021 | 4 h | + | M |
| G02 | After a large fall into thin depth (lowest third before the fall): does it come back more than after equal falls into normal depth? 2023 | 1 h | + | M |
| G03 | Option dealers who must follow the price (their position estimated from Deribit's trades): is tomorrow's volatility of Bitcoin and Ether higher than forecast? | 1 day | + | R |
| G04 | After the exchange shortens a contract's funding interval: does the coin move against the side that now pays more often? | 1 day | + | M |

**Described, no bar:** T29's waves by quarter (number, fills, funding, rebound); T33's extreme gaps and the sum for two legs; how T19 and T20 faded. No question is asked about index changes and fund closings: no list of forced dates with new data was found when this page was written.

## I. Direction against trade result (gain)

Same facts (all full-year facts), same moments, same trees. One learns "up or down", the other the result of a trade with a stop at one unit and a target at two, closed at the end of the span. Both choose the same number of trades.

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| I01, I02 | Does the second choose trades with a better result than the first? | 4 h, 1 day | 0 | M |

## Z. All together (gain)

| Id | Question | Span | Side | Family |
|---|---|---|---|---|
| Z01, Z02 | Trees with **all** full-year facts of every study, whether they were found useful or not: do they add to the base? | 4 h, 1 day | + | M |

Only facts, never findings, go in: choosing the winners on the same years would flatter the sum. **Described, no bar:** what is lost when one kind of information is left out.

## Count

| Study | A | B | C | D | E | F | G | I | Z | All |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Questions | 30 | 6 | 17 | 17 | 7 | 3 | 4 | 2 | 2 | **88** |

| Family | Questions | Best finding needs p below |
|---|---:|---:|
| M | 52 | 0.021% |
| T | 17 | 0.043% |
| R | 19 | 0.037% |
