# Result: the 24-hour range holds, the 4-hour one depends on the time of day

2027-01-01. The [method](METHOD.md) was written before any result (SHA-256 `3a8518fb…e34394`). **All four questions pass all six rules** with the plain forecast, the first candidate. The constant range
fails every time at the same rule: too wide when a coin is calm, too narrow when it is wild.

**A check added afterwards limits this:** the 4-hour range is right on average only. From 12:00 UTC it holds 74%, from 04:00 UTC 85%. **It shouldn't be shown as it is.** The 24-hour range holds from every starting time.

That volatility can be forecast was known, so a pass was expected. What counts is where a range fails.

This is about how far prices move. It says nothing about direction and is no trading edge.

## How often the range held, 2021 to 2023

Goal: 80%. Brackets are 95% intervals. 167 coins, 50 at a time; 1,095 starting moments for 24 hours and 6,570 for 4 hours.

| Plain forecast | Overall | 2021 / 2022 / 2023 | Calm / normal / wild | Broken above / below | Bitcoin | Ether | Lower loss than the constant range |
|---|---:|---:|---:|---:|---:|---:|---:|
| **24 h, whole way** | 80.8% [79.1, 82.7] | 83 / 81 / 79 | 78 / 80 / 83 | 9 / 10 | 79% | 78% | 10% [7, 14] |
| **4 h, whole way** | 79.7% [78.5, 80.8] | 79 / 80 / 80 | 78 / 79 / 80 | 10 / 11 | 79% | **77%** | 13% [11, 16] |
| 24 h, at the end | 80.9% [79.3, 82.4] | 82 / 79 / 81 | 79 / 82 / 83 | 10 / 10 | 79% | 78% | 6% [3, 9] |
| 4 h, at the end | 80.0% [78.6, 81.4] | 78 / 80 / 82 | 78 / 80 / 81 | 10 / 10 | 80% | 79% | 8% [7, 10] |

| Constant range | Overall | Calm / normal / wild |
|---|---:|---:|
| 24 h, whole way | 79.2% | 88 / 82 / **69** |
| 4 h, whole way | 79.4% | 88 / 83 / **67** |

The fitted forecast passes everything too, with about one point less loss. The method says it may replace the plain one only if that fails, so the plain one stays.

## Typical width, whole way

| | 24 hours: quiet / typical / wide | 4 hours: quiet / typical / wide |
|---|---:|---:|
| Bitcoin | ±2.8 / 4.9 / 8.6% | ±1.1 / 1.9 / 3.3% |
| Ether | ±3.0 / 6.2 / 11.0% | ±1.2 / 2.4 / 4.2% |
| The 50 busiest coins | ±5.1 / 9.7 / 17.5% | ±2.0 / 3.7 / 6.6% |

Quiet and wide are the 10% and 90% points of the forecasts. The numbers are logarithms × 100, close to percent for small moves.

## By starting time (added after the result, no rule)

| Start, UTC | 00 | 04 | 08 | 12 | 16 | 20 |
|---|---:|---:|---:|---:|---:|---:|
| **4 h,** 50 coins | 76% | **85%** | 82% | **74%** | 79% | 82% |
| 4 h, Bitcoin | 79% | **89%** | 83% | **69%** | 73% | 78% |
| 4 h, Ether | 76% | **87%** | 81% | **69%** | 73% | 75% |
| **24 h,** average of eight large coins | 79% | 78% | 78% | 78% | 79% | 79% |

Whole way. At 4 hours the pattern is the same in all three years for 04:00 and 12:00. At 24 hours each of the eight coins stays between 75.8% and 80.7% at every start. The eight were picked by hand.
[by-hour.mjs](by-hour.mjs), [by-hour-24h.mjs](by-hour-24h.mjs).

A factor for each starting time would be the obvious repair for 4 hours. That is a second attempt on years already seen, so it would need years not seen yet.

## Where it is weak

- **4 hours, by the time of day:** see above.
- **It fails for many coins at once.** On 11% of days more than half of the 50 coins broke their 24-hour range, and on 6% more than three quarters. On at least six days all of them did, among them 2021-05-19 and 2022-05-09. Five positions are not five
  independent chances of 80%.
- **Breaks can be large.** When a range broke, the price typically went 1.3 times as far as the range, and in the worst tenth of the breaks at least 2.3 times.
- **Ether at 4 hours holds 77%, a little too narrow.** It is inside the rule (75% to 85%). One factor serves all coins, and adjusting it for Ether now would be fitting.
- **Coins with less than 121 days of history weren't tested** and would get no range.
- **It ends in 2023.** 2024 to August 2026 wasn't opened. A screen needs its own running record.

All 90 coins with at least 180 days of forecasts held between 74% and 87% at 24 hours, and between 76% and 85% at 4 hours (whole way).

**A cost light would say almost nothing.** Measured was the edge of the whole-way range against four times the cost of a trade: 16 bp for all coins, 10.5 bp for Bitcoin. At 24 hours it was never below that, at 4 hours in 0.02% of cases. A typical move is smaller than the edge, and a wide range is no reason to trade.

## Checks

- [checks.mjs](checks.mjs): on made-up prices a good forecast passes, one that is 15% too narrow fails, the constant one fails by state, a changed future changes no forecast, and looking one hour ahead is caught 6 of 6 times.
- [second-count.mjs](second-count.mjs): a separate count for Bitcoin and Ether from the raw files, sharing no code but using the learned factors, gives the same shares to two decimals.

Run again from the repository's folder: `node docs/research/2027-01-01-range/run.mjs 24` and `… 4`. Full numbers: [24 h](result-24h.json), [4 h](result-4h.json).
