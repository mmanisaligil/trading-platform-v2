# The data of the map: what is there, and what is wrong with it

As of 2026-12-31. Everything ends with 2023-12-31, and the readers (`rust/crates/store/src/map.rs`) drop what became known later. Nothing here was compared with later prices: only coverage, gaps and plausibility were looked at.

**Get or complete it** (from `rust/`; a second run fetches only what is missing, a broken one goes on where it stopped):

```
cargo run -r -p cli -- fetch map <what> --into C:/MM/trading-platform/strategy-selector/data/map
```

`<what>`: `open-interest`, `premium`, `depth`, `minutes`, `spot-seconds`, `futures-seconds`, `liquidations`, `books`, `first-day-trades`, `coinbase`, `figures`, `funds`. `check` prints the table of usable days below, `faults` the list of faulty open interest.

## What is there

SIZES

## Usable days a year

A day is complete when at least 98% of its rows are there. "Days traded" counts days of each contract with trades in the hourly bars; for the sources by month and the free days it counts calendar days of each contract.

USABLE

## Source by source

### Open interest and long/short ratios (`open-interest/`, every 5 minutes)

Binance archive, `daily/metrics`. Contracts that were ever among the 60 busiest by the 30 days before, dead ones included.

- **Bitcoin from 2020-09-01, every other contract only from 2021-12-01.** There is nothing earlier in the archive.
- **When it is known:** the row stamped 12:00 is a snapshot taken about half a minute later (compared with Tardis' stream on 2022-06-01 and 2023-06-01). The reader gives it out from 12:05 on. The ratio of market buying to selling covers the five minutes that end at the stamp.
- **Open interest** is there as number of contracts and in dollars. A contract with `1000` in its name counts a thousand coins each. Dollars ÷ contracts is within 10% of the hourly price for all of them, so no unit ever changed.
- **Ratios:** use the one of all accounts, it is nearly complete. The two of the large traders are empty for most of 2022 (39% of January, 84 to 99% of February to May and of July to November, 20% of June, 44% of December), market buying ÷ selling for 40% of January, 94 to 99% of February to April and 29% of May 2022.
- **Rows that come twice:** Bitcoin's rows from September 2020 to the middle of May 2021 (75,255 rows). They are identical, one of each is kept.
- **After a contract's last trade** the archive goes on for days or months. Ask the hourly bars whether a contract still trades.

**Faulty open interest around outages.** The reader leaves these rows out by itself; they are listed in `rust/crates/store/src/map/open-interest-faults.csv` (contract, stamps of the first and last faulty row in UTC, reason). The ratios of those rows stay. The rule was written from open interest alone, no price was used, and is applied to all contracts alike (`rust/crates/cli/src/map_faults.rs`):

1. A **hole** is a row that is missing, zero or frozen.
2. **Zero:** the archive says zero contracts or zero dollars.
3. **Frozen:** the same number of contracts in at least three rows on end. The first of them is sound.
4. **Partly summed:** the number is more than 20% below the last sound one (at most a day old), and an outage was at most half an hour before: a hole of the contract itself, or holes that began at the same stamp in at least three contracts. It ends with the first row that is back within 20%. If that takes more than a day, the lower number is taken as true.

FAULTS

The rule looks at what came after: "partly summed" needs the number to come back within a day. That is right for cleaning the past, but a live program couldn't do the same.

### Premium (`premium-1m/`, every minute)

Binance archive, `premiumIndexKlines`, the same contracts, 2020 to 2023. The bar is known at its close. It agrees with the hourly premium already on this PC (at most 0.02% of the hours differ).

- **Exactly zero is a true value:** the index lay within the prices at which a larger order would have been filled. It can stay zero for hours.
- **After the last trade** the series goes on, frozen or at zero, for up to 11 months: ANC, BTT, BZRX, COCOS, CVC, DODO, FTT, HNT, KEEP, LEND, LUNA, RAY, SC, SRM, TOMO, YFII; and during the pauses of BNX (from 2023-02-11, 11 days), ICP (from 2022-06-10), MINA (2023-02-06, 31 h) and TLM (from 2022-06-09). Ask the hourly bars whether a contract trades.
- Frozen while trading went on: Bitcoin and Ether for 21 hours from 2020-01-02 09:54, BLZ and ICX for 15 hours in September 2020.

### Depth (`depth/`, every minute of 2023)

Binance archive, `bookDepth`: coins and dollars within 1, 2, 3, 4 and 5% on both sides, contracts that were ever among the 52 busiest in 2023. The archive has a snapshot about every half minute; the last one of each minute is kept with its second, and may be used from the end of the minute on.

- **It begins on 2023-01-01.** There is nothing for 2020 to 2022.
- **Missing for all contracts:** 2023-02-08 and 09 whole; most of 2023-02-07, 2023-02-10, 2023-02-22, 2023-03-17 and 2023-01-28. The longest gap is 70 hours. SOL also lacks 2023-11-13.
- The five levels always increase, and dollars ÷ coins lies where it should.

DEPTH

### Seconds (`spot-1s/`, `futures-1s/`, Bitcoin and Ether, 2020 to 2023)

Open, high, low, close, dollars, trades, dollars bought at market, coins, coins bought at market. Spot comes from Binance's own 1-second bars, futures from every single trade (`aggTrades`, not kept).

- **Checked** against Binance's own minute bars. Spot: every number of BTC and ETH in January 2020 is equal. Futures: dollars, coins, market buying, highs and lows are equal (BTC 2020-01, ETH 2020-03); the number of trades differs in 0.1 to 0.3% of the minutes.
- **A second without a trade has no price** and zero volume, never the price before it. In January 2020 Bitcoin's futures traded in 55% of the seconds, Ether's in 28%.

SECONDS

### Minutes (`futures-1m/`)

Contracts that were ever among the 25 busiest (Bitcoin and Ether included), 2020 to 2023, the same nine numbers.

MINUTES

### The free first days of each month (`first-days/`, 48 days)

Tardis gives away the first day of each month. Its terms allow research of one's own and forbid passing the data on.

- **Forced sales** (`liquidations/`, all contracts). **From 2021-04-27 on Binance reports at most one a second for each contract,** so sums before and after can't be compared: 16 days have every one, 32 the last one of each second. 2020-01-01 is nearly empty (305 lines) because the recording began on 2020-01-07: count it as missing.
- **Best five prices** (`book/`): Bitcoin, Ether and the ten busiest coins of the 30 days before each of these days. Kept is one row for each tenth of a second in which something changed: prices and sizes after the last change, and the coins added and taken away, on each side, at the best price and at the best five. Those four flows are summed over **every** change before thinning, so nothing is lost by the tenth of a second. "Taken away" holds filled orders and orders taken back; subtract the trades (`trades-1s/`) to tell them apart. After more than five seconds of silence the flows aren't a number.
- **When it is known:** at the end of the tenth of a second, or when its last change arrived in Tokyo if that was later.
- `trades-1s/`: the trades of the same contracts and days by the second.

BOOKS

### Coinbase (`coinbase-1m/`, BTC-USD and ETH-USD, 2021 to 2023)

Public interface, one market and month at a time. A minute without a trade and a minute that Coinbase lost look the same: both have no bar.

COINBASE

### Inflation and positions (`macro/`)

- **Cleveland Fed's daily forecasts** (`inflation-forecasts.json`): 17,978 for the months July 2013 to December 2023, known at 11:00 New York time of their day. The last one before a release is that of the day before, except for the releases of 2020-10-13 (10-09) and 2020-11-12 (11-10).
- **First published figures** (`inflation-first.json`): CPI and core CPI from ALFRED. All 124 months are equal to the results in the Cleveland Fed's own file. 48 releases from 2020 to 2023, 30 at 12:30 UTC and 18 at 13:30 UTC (winter), always 8:30 in New York.
- **CFTC positions** (`positions.json`): bitcoin futures (from April 2018; the micro contract from May 2021; Cboe's from December 2017 to May 2019), S&P 500 and Nasdaq from December 2015. 2,199 weekly reports, none missing. Known on **Friday 15:30 New York time**, three days after the report date, later after holidays, and by a list of its own for the late reports after the shutdown of 2018/19 and the attack on ION in February 2023.

### QQQ and UUP by the minute (`sip-1m/`, 2020 to 2023)

Alpaca, all US exchanges, adjusted for splits, not for dividends, each bar marked as before, in or after regular hours. All 1,006 trading days are there for both.

- QQQ: 391,204 bars in regular hours, 270,318 before and 172,586 after them.
- **UUP is thin:** 283,147 of about 391,000 regular minutes have a bar, so more than a quarter of the minutes have no trade. A missing minute is no move, but its price is old.

## Which question has its data

Against [QUESTIONS](QUESTIONS.md) as of 2026-12-31. Not named: hourly prices, funding and volume, which were on this PC before.

QUESTIONS_TABLE
