# The table of facts

One row for each coin contract and each full hour of 2020 to 2023, UTC. Built by `rust/crates/facts` from the hourly files, which takes seconds; nothing is stored, so new files are in the next table by themselves. The words are those of [QUESTIONS](QUESTIONS.md), "Words with a fixed meaning". How the facts go together with later prices was not looked at.

## What a row holds

**Row H holds what was known at H.** A trade decided on it begins with the price that comes at H or after it.

| Word in the column "Known" | The newest number in the value |
|---|---|
| close | The hourly bar that ended at H |
| snapshot | Open interest: the five-minute snapshot stamped H − 5 minutes, which Binance takes up to a minute after its stamp. Depth: the last snapshot of the minute that ended at H |
| settlement | The last funding settlement stamped **before** H. One stamped at H itself is in the next row |
| clock | Known long before |

- **Busy coins** are chosen every midnight: the 50 with the most USDT trading in the 30 days before, if they traded in the last day. The list stands until the next midnight.
- **Not known** is NaN. A window needs nine tenths of its hours, and a coin has no facts from a day after its last trade on. A coin that dies keeps its rows until then.
- **A contract that came back in new units** is a new coin with its own age: `BNXUSDT#2` and `TLMUSDT#2`.
- **"In units"** is the value divided by its standard deviation over the 720 hours before the measured span. **"As a level"** is for values that aren't near zero by themselves: funding, premium, volatility and the long/short ratio first lose their average of the same 720 hours, and the result is cut at ±5. **"Usual"** is the plain average over the same hours. Moves are logarithms.
- **"Market."** marks a fact that is the same for all coins of an hour.

## Things that aren't coins

Stocks, metals, indexes and stablecoins are left out by the list of `lab/crypto/not-coins.js`. That list says what a name means today. Every name on it with an hourly bar before 2024 was looked at. Three were coins then, are named like stocks today, and are in the table: **ANTUSDT** (Aragon), **MDTUSDT** (Measurable Data, from 2023-06-30) and **NUUSDT** (NuCypher, 2021-10-21 to 2022-02-15). BLUEBIRD, BTCDOM, DEFI and FOOTBALL were baskets, USDC a stablecoin; they stay out.

## Columns

The percentages say in how many rows of busy coins the value is **missing**, by year. "95% from" is the first month from which it is known in at least 95% of these rows, all rows to the end of 2023 taken together; "never" means that no month will do: new listings become busy before they have the 60 days of a rest or the 90 days of a place, so those columns stay at about 5 to 13% missing in each year from 2021 on. For the columns from Coinbase only the rows of Bitcoin and Ether count.

**"Full years" follows one rule: known in at least 85% of the rows that count, in each of the years 2020, 2021, 2022 and 2023. A row counts when its coin is busy and its contract has traded for at least 130 days,** which is more than any column looks back. So a column fails for missing data, not for its long memory. The percentage beside "yes" or "no" is the worst year's, over all coins. The list for programs is `facts::full_years::FULL_YEARS`, and `Fact::full_years` asks it. These are the facts of C16, C17, I01, I02, Z01 and Z02. The mark doesn't hang on the 85%: every column that passes reaches at least 90%, and none of the others 5%.

Written by `cargo run --locked -p facts --example table`.

<!-- columns: written by facts/examples/table.rs -->

262 coins, 204 of them busy at some time. Files below `data/map` when this was written: open interest of 214 contracts, depth of 2, 36 months of Coinbase.

**161 of 183 columns have full years.** All of them at once are known in 44%, 78%, 91%, 85% of the busy rows of 2020 to 2023, Bitcoin and Ether left out, and in 0 rows of Bitcoin and Ether.

| Column | Meaning | From | Known | Full years | 95% from | 2020 | 2021 | 2022 | 2023 |
|---|---|---|---|---|---|---:|---:|---:|---:|
| `move-1h` | Move over the last hour, bp. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `move-4h` | Move over the last 4 hours, bp. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `move-1d` | Move over the last day, bp. | 1h | close | yes, 100% | 2020-01 | 0.2% | 0.0% | 0.0% | 0.0% |
| `move-3d` | Move over the last 3 days, bp. | 1h | close | yes, 100% | 2020-01 | 1.0% | 0.0% | 0.0% | 0.1% |
| `move-7d` | Move over the last 7 days, bp. | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.1% | 0.2% | 0.3% |
| `move-28d` | Move over the last 28 days, bp. | 1h | close | yes, 100% | 2020-01 | 13.1% | 1.5% | 1.5% | 4.0% |
| `move-1h-units` | Move over the last hour, in units. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.7% | 1.7% | 4.3% |
| `unit-1h` | One unit for what comes: standard deviation of the moves over a hour that ended in the last 30 days, bp. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.6% | 1.7% | 4.3% |
| `move-4h-units` | Move over the last 4 hours, in units. | 1h | close | yes, 100% | 2020-01 | 14.2% | 1.7% | 1.7% | 4.4% |
| `unit-4h` | One unit for what comes: standard deviation of the moves over a 4 hours that ended in the last 30 days, bp. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.6% | 1.7% | 4.3% |
| `move-1d-units` | Move over the last day, in units. | 1h | close | yes, 100% | 2020-01 | 14.6% | 1.7% | 1.8% | 4.5% |
| `unit-1d` | One unit for what comes: standard deviation of the moves over a day that ended in the last 30 days, bp. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.6% | 1.7% | 4.3% |
| `move-7d-units` | Move over the last 7 days, in units. | 1h | close | yes, 100% | 2020-09 | 19.8% | 2.7% | 2.5% | 6.1% |
| `unit-7d` | One unit for what comes: standard deviation of the moves over a 7 days that ended in the last 30 days, bp. | 1h | close | yes, 100% | 2020-03 | 16.2% | 2.0% | 2.0% | 5.1% |
| `move-56d-before-7d` | Move over the 8 weeks before the last week, bp (T11). | 1h | close | yes, 100% | never | 30.8% | 4.6% | 4.0% | 8.4% |
| `best-day-30d` | Largest daily move among the last 30 days, bp (T11). | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.7% | 1.7% | 4.4% |
| `volatility-1d` | Root of the average squared hourly move over the last day, bp. | 1h | close | yes, 100% | 2020-01 | 0.1% | 0.0% | 0.0% | 0.0% |
| `volatility-7d` | Root of the average squared hourly move over the last 7 days, bp. | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.1% | 0.2% | 0.3% |
| `volatility-30d` | Root of the average squared hourly move over the last 30 days, bp. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.7% | 1.7% | 4.3% |
| `volatility-1d-units` | Volatility of the last day, in units, as a level: minus its average of 30 days, cut at ±5. | 1h | close | yes, 100% | 2020-01 | 14.6% | 1.7% | 1.8% | 4.5% |
| `volatility-change-1d` | Logarithm of the last day's volatility over that of the day before. | 1h | close | yes, 100% | 2020-01 | 0.6% | 0.0% | 0.0% | 0.0% |
| `volatility-before-1h` | Volatility of the day that ended before the last hour, bp. | 1h | close | yes, 100% | 2020-01 | 0.2% | 0.0% | 0.0% | 0.0% |
| `volatility-before-1h-units` | The same in units, as a level (volatility of the day that ended before the last hour). | 1h | close | yes, 100% | 2020-01 | 14.6% | 1.7% | 1.8% | 4.5% |
| `volatility-before-1d` | Volatility of the day that ended before the last day, bp. | 1h | close | yes, 100% | 2020-01 | 0.6% | 0.0% | 0.0% | 0.0% |
| `volatility-before-1d-units` | The same in units, as a level (volatility of the day that ended before the last day). | 1h | close | yes, 100% | 2020-01 | 14.6% | 1.7% | 1.8% | 4.5% |
| `from-high-20d` | Last close against the highest price of the 480 hours before that hour, bp. Above zero is a breakout. | 1h | close | yes, 100% | 2020-01 | 9.2% | 0.8% | 0.9% | 2.4% |
| `from-high-12w` | The same against the 12 weeks before, bp (T11). | 1h | close | yes, 100% | never | 40.2% | 6.5% | 4.9% | 10.3% |
| `rest-1h` | Rest of the last hour: the move minus intercept and shares of Bitcoin's and Ether's moves, bp. Ether: after Bitcoin alone. Bitcoin: none. | 1h | close | yes, 95% | never | 31.9% | 6.3% | 5.8% | 10.1% |
| `rest-1h-units` | Rest of the last hour, in units. | 1h | close | yes, 95% | never | 43.8% | 8.9% | 7.0% | 12.5% |
| `rest-4h` | Rest of the last 4 hours: the move minus intercept and shares of Bitcoin's and Ether's moves, bp. Ether: after Bitcoin alone. Bitcoin: none. | 1h | close | yes, 95% | never | 31.9% | 6.3% | 5.8% | 10.1% |
| `rest-4h-units` | Rest of the last 4 hours, in units. | 1h | close | yes, 95% | never | 43.8% | 8.9% | 7.0% | 12.5% |
| `rest-1d` | Rest of the last day: the move minus intercept and shares of Bitcoin's and Ether's moves, bp. Ether: after Bitcoin alone. Bitcoin: none. | 1h | close | yes, 95% | never | 31.9% | 6.3% | 5.8% | 10.1% |
| `rest-1d-units` | Rest of the last day, in units. | 1h | close | yes, 95% | never | 44.2% | 9.0% | 7.0% | 12.6% |
| `rest-7d` | Rest of the last 7 days: the move minus intercept and shares of Bitcoin's and Ether's moves, bp. Ether: after Bitcoin alone. Bitcoin: none. | 1h | close | yes, 95% | never | 31.9% | 6.3% | 5.8% | 10.1% |
| `rest-7d-units` | Rest of the last 7 days, in units. | 1h | close | yes, 95% | never | 46.7% | 9.7% | 7.2% | 13.0% |
| `share-bitcoin` | Share of Bitcoin's hourly move in the coin's, least squares over the last 60 days. | 1h | close | yes, 95% | never | 31.9% | 6.3% | 5.8% | 10.1% |
| `share-ether` | The same for Ether, estimated together with Bitcoin's. | 1h | close | yes, 91% | never | 34.4% | 8.3% | 7.8% | 12.1% |
| `share-own` | Intercept of that estimate, bp an hour. With the two shares it gives the rest of an outcome. | 1h | close | yes, 95% | never | 31.9% | 6.3% | 5.8% | 10.1% |
| `share-explained` | How much of the scatter of the coin's hourly moves the two leaders explain, 0 to 1. | 1h | close | yes, 95% | never | 31.9% | 6.3% | 5.8% | 10.1% |
| `against-bitcoin-1d` | Move of the last day minus Bitcoin's, bp. | 1h | close | yes, 100% | 2020-01 | 0.2% | 0.0% | 0.0% | 0.0% |
| `against-bitcoin-7d` | Move of the last 7 days minus Bitcoin's, bp. | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.1% | 0.2% | 0.3% |
| `age-days` | Days since the contract's first hour in the archive. It begins on 2020-01-01, older contracts seem born then. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `volume-1h` | Logarithm of the dollars of the last hour over the usual. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.7% | 1.7% | 4.4% |
| `volume-4h` | Logarithm of the dollars of the last 4 hours over the usual. | 1h | close | yes, 100% | 2020-01 | 14.2% | 1.7% | 1.7% | 4.4% |
| `volume-1d` | Logarithm of the dollars of the last day over the usual. | 1h | close | yes, 100% | 2020-01 | 14.6% | 1.8% | 1.8% | 4.5% |
| `volume-7d` | Logarithm of the dollars of the last 7 days over the usual. | 1h | close | yes, 100% | 2020-04 | 17.8% | 2.3% | 2.3% | 5.6% |
| `volume-1h-place` | Share of the 720 hours before with less trading than the last hour, against their own usual. | 1h | close | yes, 100% | never | 27.9% | 4.1% | 3.6% | 7.9% |
| `dollars-30d` | Average dollars a day over the last 30 days, as a power of ten. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.7% | 1.7% | 4.3% |
| `trade-count-1h` | Logarithm of the number of trades of the last hour over the usual. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.7% | 1.7% | 4.4% |
| `trade-size-1h` | Logarithm of the dollars a trade of the last hour over the usual. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.7% | 1.7% | 4.4% |
| `move-per-dollar-1d` | Logarithm of the bp of hourly moves for each million dollars over the last day. High is illiquid. | 1h | close | yes, 100% | 2020-01 | 0.1% | 0.0% | 0.0% | 0.0% |
| `move-per-dollar-7d` | Logarithm of the bp of hourly moves for each million dollars over the last 7 days. High is illiquid. | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.1% | 0.2% | 0.3% |
| `futures-demand-1h` | futures demand of the last hour: (2 × market buying − trading) ÷ usual trading. | 1h | close | yes, 100% | 2020-01 | 14.1% | 1.7% | 1.7% | 4.4% |
| `futures-demand-4h` | futures demand of the last 4 hours: (2 × market buying − trading) ÷ usual trading. | 1h | close | yes, 100% | 2020-01 | 14.2% | 1.7% | 1.7% | 4.4% |
| `futures-demand-1d` | futures demand of the last day: (2 × market buying − trading) ÷ usual trading. | 1h | close | yes, 100% | 2020-01 | 14.6% | 1.8% | 1.8% | 4.5% |
| `futures-demand-3d` | futures demand of the last 3 days: (2 × market buying − trading) ÷ usual trading. | 1h | close | yes, 100% | 2020-02 | 15.7% | 1.9% | 1.9% | 4.9% |
| `futures-demand-7d` | futures demand of the last 7 days: (2 × market buying − trading) ÷ usual trading. | 1h | close | yes, 100% | 2020-04 | 17.8% | 2.3% | 2.3% | 5.6% |
| `futures-demand-1h-place` | Share of the 720 hours before with lower futures demand over hour. After a fall 1 minus this is the place in the direction of the move. | 1h | close | yes, 100% | never | 27.9% | 4.1% | 3.6% | 7.9% |
| `futures-demand-4h-place` | Share of the 720 hours before with lower futures demand over 4 hours. After a fall 1 minus this is the place in the direction of the move. | 1h | close | yes, 100% | never | 28.0% | 4.1% | 3.6% | 7.9% |
| `futures-demand-1d-place` | Share of the 720 hours before with lower futures demand over day. After a fall 1 minus this is the place in the direction of the move. | 1h | close | yes, 100% | never | 28.8% | 4.2% | 3.7% | 8.1% |
| `spot-demand-1h` | spot demand of the last hour: (2 × market buying − trading) ÷ usual trading. | spot-1h, 1h | close | yes, 100% | 2020-01 | 14.3% | 1.8% | 1.8% | 5.0% |
| `spot-demand-4h` | spot demand of the last 4 hours: (2 × market buying − trading) ÷ usual trading. | spot-1h, 1h | close | yes, 100% | 2020-02 | 14.6% | 2.0% | 1.9% | 5.1% |
| `spot-demand-1d` | spot demand of the last day: (2 × market buying − trading) ÷ usual trading. | spot-1h, 1h | close | yes, 99% | 2020-03 | 15.3% | 2.2% | 1.9% | 5.2% |
| `spot-demand-3d` | spot demand of the last 3 days: (2 × market buying − trading) ÷ usual trading. | spot-1h, 1h | close | yes, 100% | 2020-03 | 15.7% | 1.9% | 2.1% | 5.5% |
| `spot-demand-7d` | spot demand of the last 7 days: (2 × market buying − trading) ÷ usual trading. | spot-1h, 1h | close | yes, 100% | 2020-08 | 17.8% | 2.3% | 2.4% | 6.2% |
| `spot-demand-1h-place` | Share of the 720 hours before with lower spot demand over hour. After a fall 1 minus this is the place in the direction of the move. | spot-1h, 1h | close | yes, 99% | never | 28.0% | 4.2% | 3.8% | 8.5% |
| `spot-demand-4h-place` | Share of the 720 hours before with lower spot demand over 4 hours. After a fall 1 minus this is the place in the direction of the move. | spot-1h, 1h | close | yes, 99% | never | 28.4% | 4.4% | 3.8% | 8.5% |
| `spot-demand-1d-place` | Share of the 720 hours before with lower spot demand over day. After a fall 1 minus this is the place in the direction of the move. | spot-1h, 1h | close | yes, 99% | never | 29.4% | 4.7% | 3.9% | 8.6% |
| `demand-gap-1h` | Spot demand minus futures demand over the last hour. | spot-1h, 1h | close | yes, 100% | 2020-01 | 14.3% | 1.8% | 1.8% | 5.0% |
| `demand-gap-4h` | Spot demand minus futures demand over the last 4 hours. | spot-1h, 1h | close | yes, 100% | 2020-02 | 14.6% | 2.0% | 1.9% | 5.1% |
| `demand-gap-1d` | Spot demand minus futures demand over the last day. | spot-1h, 1h | close | yes, 99% | 2020-03 | 15.3% | 2.2% | 1.9% | 5.2% |
| `spot-demand-1d-change-1d` | Spot demand of the last day minus that of the day before. | spot-1h, 1h | close | yes, 98% | 2020-03 | 16.4% | 2.8% | 2.0% | 5.4% |
| `spot-share-1d` | Share of the spot market in the coin's trading over the last day. | spot-1h, 1h | close | yes, 99% | 2020-01 | 0.9% | 0.5% | 0.2% | 0.8% |
| `futures-ahead-1h` | The contract's move of the last hour minus the spot market's, bp. Not known when either had no trade in it or in the hour before. | spot-1h, 1h | close | yes, 100% | 2020-01 | 0.3% | 0.2% | 0.2% | 0.8% |
| `futures-ahead-1h-units` | The same in units. | spot-1h, 1h | close | yes, 100% | 2020-01 | 14.4% | 1.9% | 1.8% | 5.0% |
| `premium` | Gap between contract and coin at the last hourly close, bp. | premium-1h | close | yes, 99% | 2020-01 | 0.0% | 1.4% | 0.2% | 0.3% |
| `premium-7d` | Average of the hourly gaps of the last 7 days, bp. | premium-1h | close | yes, 95% | 2020-01 | 2.9% | 4.5% | 1.3% | 2.2% |
| `premium-units` | The last gap in units, as a level: minus its average of 30 days, cut at ±5. | premium-1h | close | yes, 91% | 2021-09 | 14.1% | 10.3% | 1.8% | 4.6% |
| `premium-change-1h` | The last gap minus the one a hour earlier, bp. | premium-1h | close | yes, 99% | 2020-01 | 0.0% | 1.4% | 0.2% | 0.3% |
| `premium-change-4h` | The last gap minus the one a 4 hours earlier, bp. | premium-1h | close | yes, 99% | 2020-01 | 0.0% | 1.5% | 0.2% | 0.3% |
| `premium-change-1d` | The last gap minus the one a day earlier, bp. | premium-1h | close | yes, 98% | 2020-01 | 0.2% | 1.9% | 0.3% | 0.6% |
| `funding` | The last settled rate, scaled to eight hours, bp. Positive: longs pay. | funding | settlement | yes, 99% | 2020-01 | 0.1% | 2.0% | 1.0% | 0.1% |
| `funding-7d` | What a long paid over the last 7 days, bp. | funding | settlement | yes, 99% | 2020-01 | 2.7% | 2.1% | 1.2% | 0.4% |
| `funding-change` | The last rate minus the average of the 30 days before it, bp for eight hours. | funding | settlement | yes, 99% | 2020-03 | 13.8% | 3.4% | 2.6% | 4.3% |
| `funding-units` | The last rate in units, as a level: minus its average of 30 days, cut at ±5. Not known while the rate stood still. | funding | settlement | yes, 99% | 2020-03 | 14.6% | 3.6% | 2.9% | 4.4% |
| `funding-hours` | Hours between the last two settlements. | funding | settlement | yes, 99% | 2020-01 | 0.1% | 2.0% | 1.0% | 0.1% |
| `funding-hours-usual` | The middle distance of settlements in the 30 days before the last one, hours. | funding | settlement | yes, 99% | 2020-01 | 0.1% | 2.0% | 1.0% | 0.1% |
| `funding-age` | Hours since the last settlement. | funding | settlement | yes, 99% | 2020-01 | 0.1% | 2.0% | 1.0% | 0.1% |
| `open-interest-change-1h` | Logarithmic change of the number of open contracts over the last hour, bp. | map/open-interest | snapshot | no, 2% | 2021-11 | 99.0% | 90.0% | 0.9% | 0.4% |
| `open-interest-change-1h-place` | Share of the 720 hours before in which that change over hour was lower. A drop in its top 10% is 0.1 or less. | map/open-interest | snapshot | no, 2% | 2022-01 | 99.2% | 97.1% | 2.6% | 4.7% |
| `open-interest-change-4h` | Logarithmic change of the number of open contracts over the last 4 hours, bp. | map/open-interest | snapshot | no, 2% | 2021-11 | 99.0% | 90.3% | 1.1% | 0.8% |
| `open-interest-change-4h-place` | Share of the 720 hours before in which that change over 4 hours was lower. A drop in its top 10% is 0.1 or less. | map/open-interest | snapshot | no, 2% | 2022-01 | 99.2% | 97.8% | 2.8% | 5.2% |
| `open-interest-change-1d` | Logarithmic change of the number of open contracts over the last day, bp. | map/open-interest | snapshot | no, 2% | 2021-12 | 99.0% | 91.7% | 2.5% | 3.7% |
| `open-interest-change-1d-place` | Share of the 720 hours before in which that change over day was lower. A drop in its top 10% is 0.1 or less. | map/open-interest | snapshot | no, 1% | never | 99.3% | 99.5% | 11.8% | 16.4% |
| `long-short` | Accounts that are long ÷ accounts that are short, over all accounts. | map/open-interest | snapshot | no, 2% | 2021-11 | 99.0% | 90.1% | 0.8% | 0.1% |
| `long-short-units` | The same in units, as a level. | map/open-interest | snapshot | no, 2% | 2022-01 | 99.2% | 97.2% | 2.6% | 4.4% |
| `crowded-longs` | Average of funding and premium, each in units. | funding, premium-1h | close | yes, 90% | 2021-09 | 15.1% | 12.0% | 3.1% | 4.8% |
| `coinbase-gap` | Coinbase's last price in US dollars over Binance's spot price in USDT, bp. The price of USDT itself is in it. Bitcoin and Ether only. | map/coinbase-1m, spot-1h | close | no, 0% | 2020-12 | 100.0% | 0.2% | 0.0% | 0.1% |
| `coinbase-gap-change-1h` | The same gap minus the one a hour earlier, bp. | map/coinbase-1m, spot-1h | close | no, 0% | 2020-12 | 100.0% | 0.3% | 0.0% | 0.1% |
| `coinbase-gap-change-4h` | The same gap minus the one a 4 hours earlier, bp. | map/coinbase-1m, spot-1h | close | no, 0% | 2020-12 | 100.0% | 0.4% | 0.0% | 0.2% |
| `coinbase-gap-change-1d` | The same gap minus the one a day earlier, bp. | map/coinbase-1m, spot-1h | close | no, 0% | 2020-12 | 100.0% | 0.6% | 0.0% | 0.2% |
| `coinbase-move-1h-units` | Move of Coinbase's price over the last hour, in units. | map/coinbase-1m, spot-1h | close | no, 0% | 2021-01 | 100.0% | 7.5% | 0.0% | 0.1% |
| `depth-below` | Logarithm of the dollars of open orders within 1% below the price over the usual. | map/depth | snapshot | no, 0% | never | 100.0% | 100.0% | 100.0% | 96.8% |
| `depth-below-change-1h` | Logarithm of those dollars below the price over the ones an hour earlier. | map/depth | snapshot | no, 0% | never | 100.0% | 100.0% | 100.0% | 96.3% |
| `depth-above` | Logarithm of the dollars of open orders within 1% above the price over the usual. | map/depth | snapshot | no, 0% | never | 100.0% | 100.0% | 100.0% | 96.8% |
| `depth-above-change-1h` | Logarithm of those dollars above the price over the ones an hour earlier. | map/depth | snapshot | no, 0% | never | 100.0% | 100.0% | 100.0% | 96.3% |
| `depth-before-1h-place` | Share of the 720 hours before in which the depth on both sides was lower than an hour ago. Up to a third is thin. | map/depth | snapshot | no, 0% | never | 100.0% | 100.0% | 100.0% | 96.8% |
| `depth-back-10m` | Share of the depth lost in the last hour's largest loss from one minute to the next that was back ten minutes later. | map/depth | snapshot | no, 0% | never | 100.0% | 100.0% | 100.0% | 96.2% |
| `forced-sales-1h` | Dollars of longs closed by force in the last hour over the usual trading of an hour. On the first day of each month only. | map/first-days, 1h | close | no, 3% | never | 97.4% | 96.8% | 96.8% | 96.8% |
| `one-sided-7d` | (2 × market buying − trading) ÷ trading of the last 7 days: −1 all sold, 1 all bought (T11). | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.1% | 0.2% | 0.3% |
| `week-move-per-dollar` | Move of the last 7 days without its sign, bp for each million dollars traded in them (T11). | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.1% | 0.2% | 0.3% |
| `from-weekly-high-12w` | Last price against the highest of itself and the prices 1 to 12 weeks before, bp (T11). | 1h | close | yes, 100% | never | 40.2% | 6.5% | 4.9% | 10.3% |
| `one-sided-1h` | (2 × market buying − trading) ÷ trading of the last hour (round 22). | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `one-sided-3h` | The smallest of that in the last three single hours when all lean to one side, otherwise 0 (round 22). | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `trade-size-3h` | Logarithm of the dollars a trade of the last 3 hours over the usual (round 22). | 1h | close | yes, 100% | 2020-01 | 14.2% | 1.7% | 1.7% | 4.4% |
| `volume-3h-before-1h` | Logarithm of the dollars of the 3 hours before the last one over the usual (round 22). | 1h | close | yes, 100% | 2020-01 | 14.2% | 1.7% | 1.7% | 4.4% |
| `one-sided-3h-before-1h` | (2 × market buying − trading) ÷ trading of the 3 hours before the last one (round 22). | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `round-price` | From the last price to the nearest number with two leading digits, such as 43,000 or 0.52, bp. Above zero: it is higher (round 22). | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `range-1h` | Highest over lowest price of the last hour, bp (round 22). | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `same-hour-bought-7d` | Share of the last seven days on which more was bought than sold at market in the hour of the day that begins now (round 22). | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.1% | 0.2% | 0.3% |
| `coins-bought-1h` | Share of the busy coins, without Bitcoin and Ether, with more market buying than selling in the last hour (round 22). Market. | 1h | close | yes, 100% | 2020-01 | 2.1% | 0.0% | 0.0% | 0.0% |
| `bitcoin-move-1h` | Bitcoin's move over the last hour, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `bitcoin-move-4h` | Bitcoin's move over the last 4 hours, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `bitcoin-move-1d` | Bitcoin's move over the last day, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `bitcoin-move-7d` | Bitcoin's move over the last 7 days, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.2% | 0.0% | 0.0% | 0.0% |
| `bitcoin-move-1h-units` | Bitcoin's move over the last hour, in units. Market. | 1h | close | yes, 100% | 2020-01 | 1.7% | 0.0% | 0.0% | 0.0% |
| `bitcoin-move-4h-units` | Bitcoin's move over the last 4 hours, in units. Market. | 1h | close | yes, 100% | 2020-01 | 1.7% | 0.0% | 0.0% | 0.0% |
| `bitcoin-move-1d-units` | Bitcoin's move over the last day, in units. Market. | 1h | close | yes, 100% | 2020-01 | 1.8% | 0.0% | 0.0% | 0.0% |
| `bitcoin-move-7d-units` | Bitcoin's move over the last 7 days, in units. Market. | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.0% | 0.0% | 0.0% |
| `bitcoin-from-high-20d` | `from-high-20d` of Bitcoin, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.9% | 0.0% | 0.0% | 0.0% |
| `bitcoin-volatility-1d` | Bitcoin's volatility over the last day, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `ether-move-1h` | Ether's move over the last hour, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `ether-move-4h` | Ether's move over the last 4 hours, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `ether-move-1d` | Ether's move over the last day, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `ether-move-7d` | Ether's move over the last 7 days, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.2% | 0.0% | 0.0% | 0.0% |
| `ether-move-1h-units` | Ether's move over the last hour, in units. Market. | 1h | close | yes, 100% | 2020-01 | 1.7% | 0.0% | 0.0% | 0.0% |
| `ether-move-4h-units` | Ether's move over the last 4 hours, in units. Market. | 1h | close | yes, 100% | 2020-01 | 1.7% | 0.0% | 0.0% | 0.0% |
| `ether-move-1d-units` | Ether's move over the last day, in units. Market. | 1h | close | yes, 100% | 2020-01 | 1.8% | 0.0% | 0.0% | 0.0% |
| `ether-move-7d-units` | Ether's move over the last 7 days, in units. Market. | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.0% | 0.0% | 0.0% |
| `ether-from-high-20d` | `from-high-20d` of Ether, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.9% | 0.0% | 0.0% | 0.0% |
| `ether-volatility-1d` | Ether's volatility over the last day, bp. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `bitcoin-volume-1h` | `volume-1h` of Bitcoin (last hour). Market. | 1h | close | yes, 100% | 2020-01 | 1.7% | 0.0% | 0.0% | 0.0% |
| `bitcoin-volume-1d` | `volume-1d` of Bitcoin (last day). Market. | 1h | close | yes, 100% | 2020-01 | 1.8% | 0.0% | 0.0% | 0.0% |
| `bitcoin-volume-1h-place` | `volume-1h-place` of Bitcoin. Market. | 1h | close | yes, 100% | 2020-01 | 5.8% | 0.0% | 0.0% | 0.0% |
| `ether-spot-demand-1d` | `spot-demand-1d` of Ether. Market. | spot-1h, 1h | close | yes, 99% | 2020-01 | 2.6% | 0.5% | 0.0% | 0.0% |
| `ether-crowded-longs` | `crowded-longs` of Ether. Market. | funding, premium-1h | close | yes, 91% | 2020-01 | 1.7% | 8.8% | 0.3% | 0.3% |
| `ether-bitcoin-4h` | Ether's move minus Bitcoin's over the last 4 hours, bp: the change of ETH/BTC. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `ether-bitcoin-1d` | Ether's move minus Bitcoin's over the last day, bp: the change of ETH/BTC. Market. | 1h | close | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `ether-bitcoin-7d` | Ether's move minus Bitcoin's over the last 7 days, bp: the change of ETH/BTC. Market. | 1h | close | yes, 100% | 2020-01 | 0.2% | 0.0% | 0.0% | 0.0% |
| `coins-rising-4h` | Share of the busy coins, without Bitcoin and Ether, that rose over the last 4 hours. Market. | 1h | close | yes, 100% | 2020-01 | 2.1% | 0.0% | 0.0% | 0.0% |
| `coins-spread-4h` | Standard deviation of the same coins' moves over the last 4 hours, bp. Market. | 1h | close | yes, 100% | 2020-01 | 2.1% | 0.0% | 0.0% | 0.0% |
| `coins-rising-1d` | Share of the busy coins, without Bitcoin and Ether, that rose over the last day. Market. | 1h | close | yes, 100% | 2020-01 | 2.1% | 0.0% | 0.0% | 0.0% |
| `coins-spread-1d` | Standard deviation of the same coins' moves over the last day, bp. Market. | 1h | close | yes, 100% | 2020-01 | 2.1% | 0.0% | 0.0% | 0.0% |
| `coins-rising-7d` | Share of the busy coins, without Bitcoin and Ether, that rose over the last 7 days. Market. | 1h | close | yes, 100% | 2020-01 | 2.8% | 0.0% | 0.0% | 0.0% |
| `coins-spread-7d` | Standard deviation of the same coins' moves over the last 7 days, bp. Market. | 1h | close | yes, 100% | 2020-01 | 2.8% | 0.0% | 0.0% | 0.0% |
| `coins-spread-1d-week` | Average of `coins-spread-1d` over the last 7 days, bp. Market. | 1h | close | yes, 100% | 2020-01 | 2.9% | 0.0% | 0.0% | 0.0% |
| `coins-spread-1d-month` | Average of `coins-spread-1d` over the last 30 days, bp. Market. | 1h | close | yes, 100% | 2020-01 | 6.6% | 0.0% | 0.0% | 0.0% |
| `coins-move-4h` | Average move of the same coins over the last 4 hours, bp. Market. | 1h | close | yes, 100% | 2020-01 | 2.1% | 0.0% | 0.0% | 0.0% |
| `coins-move-1d` | Average move of the same coins over the last day, bp. Market. | 1h | close | yes, 100% | 2020-01 | 2.1% | 0.0% | 0.0% | 0.0% |
| `bitcoin-ahead-1d` | Bitcoin's move over the last day minus the same coins' average, bp. Market. | 1h | close | yes, 100% | 2020-01 | 2.1% | 0.0% | 0.0% | 0.0% |
| `moves-down-together` | How many of the same coins fell by 2.5 units or more in the last hour. Market. | 1h | close | yes, 100% | 2020-01 | 7.0% | 0.0% | 0.0% | 0.0% |
| `rests-down-together` | How many of them had a rest of −2.5 units or less in the last hour. Market. | 1h | close | yes, 100% | 2020-01 | 18.4% | 0.0% | 0.0% | 0.0% |
| `volatility-1d-place-90d` | Share of the 90 days before the last day in which volatility over a day was lower. | 1h | close | yes, 100% | never | 43.2% | 7.4% | 5.1% | 10.8% |
| `volatility-1d-change-3d` | The same place minus the one three days earlier (volatility over a day). | 1h | close | yes, 100% | never | 44.5% | 7.7% | 5.2% | 11.0% |
| `volume-1d-place-90d` | Share of the 90 days before the last day in which trading over a day against the usual was lower. | 1h | close | yes, 100% | never | 52.1% | 9.9% | 6.0% | 12.1% |
| `volume-1d-change-3d` | The same place minus the one three days earlier (trading over a day against the usual). | 1h | close | yes, 100% | never | 53.2% | 10.2% | 6.1% | 12.4% |
| `move-per-dollar-1d-place-90d` | Share of the 90 days before the last day in which the move for each dollar over a day was lower. | 1h | close | yes, 100% | never | 43.2% | 7.4% | 5.1% | 10.8% |
| `move-per-dollar-1d-change-3d` | The same place minus the one three days earlier (the move for each dollar over a day). | 1h | close | yes, 100% | never | 44.5% | 7.7% | 5.2% | 11.0% |
| `price-place-90d` | Share of the 90 days before the last day in which the price was lower. | 1h | close | yes, 100% | never | 43.2% | 7.4% | 5.1% | 10.8% |
| `price-change-3d` | The same place minus the one three days earlier (the price). | 1h | close | yes, 100% | never | 44.5% | 7.7% | 5.2% | 11.0% |
| `open-interest-place-90d` | Share of the 90 days before the last day in which the number of open contracts was lower. | map/open-interest | snapshot | no, 1% | never | 99.7% | 98.0% | 18.8% | 11.0% |
| `open-interest-change-3d` | The same place minus the one three days earlier. Not known when a hole lies between. | map/open-interest | snapshot | no, 1% | never | 99.7% | 98.8% | 22.9% | 19.0% |
| `bitcoin-price-place-90d` | Share of the 90 days before the last day in which Bitcoin's price was lower. Market. | 1h | close | yes, 100% | 2020-01 | 12.5% | 0.0% | 0.0% | 0.0% |
| `bitcoin-price-change-3d` | The same place minus the one three days earlier (Bitcoin's price). Market. | 1h | close | yes, 100% | 2020-01 | 13.1% | 0.0% | 0.0% | 0.0% |
| `coins-rising-1d-place-90d` | Share of the 90 days before the last day in which the share of rising coins over a day was lower. Market. | 1h | close | yes, 100% | 2020-01 | 17.6% | 0.0% | 0.0% | 0.0% |
| `coins-rising-1d-change-3d` | The same place minus the one three days earlier (the share of rising coins over a day). Market. | 1h | close | yes, 100% | 2020-01 | 18.2% | 0.0% | 0.0% | 0.0% |
| `coins-spread-1d-place-90d` | Share of the 90 days before the last day in which the spread between coins over a day was lower. Market. | 1h | close | yes, 100% | 2020-01 | 17.6% | 0.0% | 0.0% | 0.0% |
| `coins-spread-1d-change-3d` | The same place minus the one three days earlier (the spread between coins over a day). Market. | 1h | close | yes, 100% | 2020-01 | 18.2% | 0.0% | 0.0% | 0.0% |
| `hour-of-day` | Hour of the day, UTC, 0 to 23. Market. | the clock | clock | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `hour-sine` | The same on a circle, sine. Market. | the clock | clock | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `hour-cosine` | The same on a circle, cosine. Market. | the clock | clock | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `weekday` | Day of the week, UTC: 0 for Monday to 6 for Sunday. Market. | the clock | clock | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |
| `london-price-hour` | 1 when the hour that just ended was 15:00 to 16:00 in London, when dealers price in Bitcoin and dollars, otherwise 0 (round 22). Market. | the clock | clock | yes, 100% | 2020-01 | 0.0% | 0.0% | 0.0% | 0.0% |

<!-- end of columns -->

## Question → columns

The base facts of the design page are `move-1h`, `move-4h`, `move-1d`, `move-7d`, `volatility-1d`, `bitcoin-move-1h`, `bitcoin-move-4h`, `bitcoin-move-1d`, `bitcoin-move-7d` and the same four of Ether, `volume-1h`, `volume-4h`, `volume-1d`, `volume-7d`, and `hour-sine` with `hour-cosine`. They serve every question below.

| Questions | Columns | Missing |
|---|---|---|
| A04 to A07, A11 to A14 | `bitcoin-move-1h-units`, `bitcoin-move-4h-units`, `bitcoin-move-1d-units`, `bitcoin-move-7d-units`, the same of Ether (`ether-move-1h-units` and so on) | |
| A18 | `futures-ahead-1h-units` in the rows of Bitcoin and Ether | |
| A21 to A24 | Average of Bitcoin's and Ether's columns above | |
| A30 | `coinbase-move-1h-units` | |
| A27 | | QQQ. All spans below an hour are left out |
| B01 to B04 | `bitcoin-from-high-20d`, `bitcoin-volume-1h`, `bitcoin-volume-1d`, `ether-bitcoin-7d`, `ether-spot-demand-1d`, `ether-crowded-longs` | |
| B05, B06 | `from-high-20d`, `volume-1h`, `volume-1d`, `against-bitcoin-7d`, `spot-demand-1d`, `crowded-longs`; liquidity: `move-per-dollar-7d`, `dollars-30d` | |
| B, described | `bitcoin-from-high-20d` above 0, `bitcoin-volume-1h-place` from 0.7, `ether-bitcoin-7d` below 0; in Ether's rows `spot-demand-1d-change-1d` above 0 | |
| C01, C02 | `rest-1h-units`, `spot-demand-1h-place`, `futures-demand-1h-place` (after a fall 1 minus it); equal moves: `volatility-before-1h-units`, `bitcoin-move-1h-units` | |
| C03, C04 | `spot-demand-4h`, `futures-demand-4h`, `spot-demand-1d`, `futures-demand-1d` | |
| C05, C06 | `open-interest-change-4h`, `open-interest-change-1d` | |
| C07, C08 | `premium`, `premium-change-4h`, `premium-change-1d`, `premium-units` | |
| C09 | `spot-demand-1d`, `spot-demand-3d`, `spot-demand-7d`, `futures-demand-1d`, `futures-demand-3d`, `futures-demand-7d` | |
| C10 | `coinbase-gap`, `coinbase-gap-change-4h`, `coinbase-gap-change-1h`, `coinbase-gap-change-1d` | |
| C11 | `depth-below`, `depth-above`, `depth-below-change-1h`, `depth-above-change-1h` | |
| C12 | `depth-back-10m` | |
| C13, C14 | | Orders and trades of the free days: below one hour |
| C15 | `forced-sales-1h`; equal falls: `rest-1h-units` or `move-1h-units` | |
| C16, C17 | All of C above with full years | |
| D01, D02 | `volatility-1d-place-90d`, `volume-1d-place-90d`, `volatility-1d-change-3d`, `volume-1d-change-3d` | |
| D03 to D06 | `price-place-90d`, `open-interest-place-90d`, `price-change-3d`, `open-interest-change-3d`; one unit of the outcome: `unit-1d`, `unit-7d` | |
| D07, D08 | `volatility-1d-place-90d`, `volume-1d-place-90d`, `move-per-dollar-1d-place-90d` and their changes, such as `move-per-dollar-1d-change-3d` | |
| D09, D10 | `bitcoin-price-place-90d`, `coins-rising-1d-place-90d`, `coins-spread-1d-place-90d`, `bitcoin-price-change-3d`, `coins-rising-1d-change-3d`, `coins-spread-1d-change-3d`; forecast: `coins-spread-1d`, `coins-spread-1d-week`, `coins-spread-1d-month` | |
| D13, D14, D17 | All of D01, D02 and D07 to D10 above, without open interest; forecast: `volatility-1d`, `volatility-7d`, `volatility-30d` | |
| D15, D16 | | The two models are learned inside the study |
| E01, E02 | `rest-1d-units`; the outcome's rest: `share-bitcoin`, `share-ether`, `share-own` | |
| E03 | `rest-1d-units`, `spot-demand-1d-place` | |
| E04 | `rest-1d-units`, `open-interest-change-1d`, `spot-demand-1d-place`; equal moves: `volatility-before-1d-units`, `bitcoin-move-1d-units` | |
| E05 | `moves-down-together` from 5 | |
| F01 to F03, described | `crowded-longs` | Everything else comes from the crate macro-data |
| G01 | `rest-1h-units`, `open-interest-change-1h-place` up to 0.1; equal falls as in C01 | |
| G02 | `rest-1h-units`, `depth-before-1h-place` up to a third; equal falls as in C01 | |
| G03 | `volatility-1d`, `volatility-7d`, `volatility-30d` | Deribit's trades: can't be answered |
| G04 | `funding-hours` below `funding-hours-usual`, `funding-age`, `funding` for the side that pays | |
| I01, I02 | All with full years; one unit: `unit-4h`, `unit-1d` | |
| Z01, Z02 | All with full years, among them the old facts of T11 and round 22, listed below | Bybit, Deribit and the price step, see below |

D11, D12, E06 and E07 need stocks or funds and use nothing from here. D01 to D08 are about each busy coin's own state, D09, D10 and D14 about the market.

### The old facts for Z

T11 (lab/crypto/cross.js) gave its model each fact as a rank among the coins of the moment. The table holds the values; the ranks are for the study to make.

| T11's fact | Column |
|---|---|
| Move of 1 day, 1 week, 4 weeks | `move-1d`, `move-7d`, `move-28d` |
| Move of the 8 weeks before the last week | `move-56d-before-7d` |
| Standard deviation of the last 30 daily moves | `unit-1d`, over the days that end at any hour |
| Best day of the last 30 | `best-day-30d` |
| Funding of a week | `funding-7d` |
| Premium of a week | `premium-7d` |
| Dollars traded a day, over 30 days | `dollars-30d` |
| Trading of the week against that of 30 days | `volume-7d`, against the 30 days before the week |
| Share bought at market in the week | `one-sided-7d`, twice the share minus 1 |
| Age | `age-days` |
| The week's move without its sign for each dollar traded | `week-move-per-dollar` |
| Price against the highest of 13 weekly closes | `from-weekly-high-12w` |

Round 22 (docs/research/2026-12-31-lab/round22-codex.md) tried twelve ideas. Its program isn't in the repository, so the columns follow the words of its report.

| Idea | Columns |
|---|---|
| 1 Three one-sided hours with large trades | `one-sided-3h`, `trade-size-3h` |
| 2 Rush of small trades | `trade-count-1h`, `trade-size-1h`, `one-sided-1h` |
| 3 Round prices | `round-price`, `one-sided-1h`. The report doesn't say which prices are round; here it is two leading digits |
| 4 Resting orders absorb market orders | `range-1h`, `one-sided-1h`. **Can't be rebuilt:** the price steps, whose size no file holds |
| 5 The same hour on six of seven days | `same-hour-bought-7d` |
| 6 Two thirds of the smaller coins bought or sold | `coins-bought-1h` |
| 7 The same in a coin that is still quiet | `coins-bought-1h`, `volume-1h`. The report means the busiest twenty smaller coins, the column all busy ones |
| 8 Bybit is ahead | **Can't be rebuilt:** the map has no reader for Bybit |
| 9 Balanced trading at a high pace that dries up | `volume-3h-before-1h`, `one-sided-3h-before-1h`, `volume-1h` |
| 10, 11 Deribit's strikes, expiring options | **Can't be rebuilt:** no history of open options. Of the expiry only the time is there: `weekday`, `hour-of-day` |
| 12 After London's price | `london-price-hour`, `one-sided-1h` in the rows of Bitcoin |

**No row of Bitcoin or Ether knows all facts with full years:** Bitcoin has no rest and no shares, and Ether no `share-ether`. A study that drops every row with something missing loses both coins, and the young contracts too.

## Waiting for data

The position of the option dealers for G03: Deribit's free archive has no trades from before 2024. The list is `facts::waiting`.

The files below `data/map` were still being downloaded when the coverage above was written; it says how many were there. New ones are used by themselves. Run the program again to renew this page and [KINDS](KINDS.md).

## How a look into the future is excluded

`rust/crates/facts/tests/leaks.rs` changes everything after a moment, builds the table again and compares every row up to that moment, bit by bit, for every column and for the list of busy coins.

- **Four other futures:** every number is another one; nothing comes any more; everything comes an hour later; a third of the coins die within two days and a third are halted and come back at a tenth of the price.
- **Where:** made-up coins at four moments; the real coins at eight random moments, one in each half-year; just before and after LUNA's end, inside BNX's halt and at its return, at a settlement, at midnight and an hour before it, within a free day with forced sales; and all years at once, every third coin, with another last one.
- **The check is checked:** 16 facts that know too much are planted, one for each kind of input, among them "still trades in ten hours" and "average of all years". It has to find all of them. And every column must answer to a changed future, or it wasn't tested.
- `tests/definitions.rs` computes the definitions a second time, the slow way.

## What to know before using it

- **Funding often stands still for weeks.** Then its unit isn't known, or a small change reaches the cut at five units, also in `crowded-longs`.
- **What has no full years:** open interest and the long/short ratio begin on 2021-12-01, for Bitcoin on 2020-09-01; Coinbase in 2021, for Bitcoin and Ether only; depth in 2023; forced sales are there on the first day of each month. They stay out of C16, C17, I and Z.
- **Coinbase's price is in dollars, Binance's in USDT.** When USDT itself moves, `coinbase-gap` moves with it.
- **"The hour's largest minute" of C12** is taken as the largest loss of depth from one minute to the next, both sides together.
- **Open interest has holes.** Around Binance's outages the number was partly summed or frozen; for ANCUSDT it fell to a twentieth within five minutes on 2022-03-10 and 2022-03-15 while the price stood. What the reader marks as missing is missing here: an hour with one missing snapshot isn't known, and neither is a change with such an hour at either end or between. The list of faulty stretches was made with hindsight, from open interest alone: that a number was frozen shows only after a while. It takes rows away and never adds a number, but the leak check can't see it.
- **Bitcoin has no rest** and Ether's is after Bitcoin alone. The 60 days of the shares include the measured span.
- **A week in units** rests on about four independent weeks.
- **Places among 90 days** compare with the 2,160 hours that ended a day before.
- `age-days` counts from 2020-01-01 at the earliest, because the archive begins there.
- Hours without data in the source: BNX 638, ICP 626, LIT 120, TLM 708.
