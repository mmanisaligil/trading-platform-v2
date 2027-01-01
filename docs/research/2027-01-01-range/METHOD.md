# Does an "80% of the time within ±X%" range hold? Method

Written on 2027-01-01, **before any result was looked at.** `run.mjs` prints this file's SHA-256 with the result.

**Why:** the Predictive Engine might show how far a coin is likely to move. It may do so only if the stated 80% is true. The user approved this check on
2027-01-01, as a narrow exception to the research pause. It is about the **size** of moves only, says nothing about direction, and is no strategy. It is not
a question of the map or a locked lab test.

## What is measured

| | |
|---|---|
| Spans | 4 hours (from every 4-hour candle close, UTC) and 24 hours (from every midnight UTC). Spans of the same length don't overlap |
| **Path** (main outcome) | The furthest the price gets from the starting price, up or down, by the hourly highs and lows. This is what "stays within ±X%" means, and what a stop distance needs. **The screen would show this one** |
| **End** | The distance between the starting price and the price at the end of the span |
| Coins | At each moment the 50 contracts with the largest volume over the 30 days before, among those with at least 121 days of history. Dead coins included, stocks and stablecoins left out |
| Years | Learn on 2020, score 2021; learn on 2020 and 2021, score 2022; learn on 2020 to 2022, score 2023. **2024 and later stay shut** |

Moves are logarithms. A coin that stops trading inside the span counts with the prices it had.

## The methods, all fixed here

| | Range |
|---|---|
| **Constant** (to beat) | The 80% point of the coin's own moves of that span over the last 90 days |
| **Plain forecast** (the candidate) | Volatility now × a factor. Volatility² = the average of the mean squared hourly moves of the last day, week and month. The factor is the 80% point of move ÷ (volatility × √hours) over the learning years, one number for all coins |
| **Fitted forecast** (reserve) | The same, but the weights of day, week and month are learned by least squares on logarithms, over the learning years. It can replace the plain one only if the plain one fails and this one passes everything. That would be a second attempt and is reported as such |

Nothing else is tried. If both fail, the answer is no.

**State:** calm, normal or wild = the lowest, middle or highest third of the plain volatility now among the coin's own values at the same hour of the 90 days before.

## When it passes

Each of the four questions (two spans, path and end) is judged alone. All of these, for 2021 to 2023 together unless stated:

1. The range holds 78% to 82% of the time.
2. In each of the three years: 75% to 85%.
3. In each state, calm, normal and wild: 75% to 85%.
4. Broken above: 5% to 15% of the time. Broken below: the same.
5. Bitcoin alone and Ether alone: 75% to 85%.
6. Better than the constant range: a lower quantile loss, each move measured in units of the coin's volatility of the last month, and the 95% interval of the improvement stays above zero.

Coins are averaged at each moment, then moments over each day. Errors come from drawing blocks of 14, 30 and 90 days; the widest counts. Rules 1 to 5 are judged on the value itself, and its error is shown beside it.

**Also shown, without a rule:** how far the price goes beyond a broken range, how often most coins break it on the same day, the spread between coins, the typical width, and the width against the cost of a trade.

## Checks of the program first

- Made-up prices with changing volatility: the plain forecast holds about 80% and passes; the constant one fails rule 3.
- Made-up prices with steady volatility: both hold about 80%.
- A range made 15% too narrow on purpose fails.
- When every price after a moment is changed, no forecast made by then changes. A version that looks one hour ahead is caught by this.

## What it can't say

It ends in 2023, so it says nothing certain about today's market. A screen would have to keep its own track record.
