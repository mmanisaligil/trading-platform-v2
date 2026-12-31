# The data of the map: what is there, and what is wrong with it

As of 2026-12-31. Everything ends with 2023-12-31, and the readers (`rust/crates/store/src/map.rs`) drop what became known later. Nothing here was compared with later prices: only coverage, gaps and plausibility were looked at.

**Get or complete it** (from `rust/`; a second run fetches only what is missing, a broken one goes on where it stopped):

```
cargo run -r -p cli -- fetch map <what> --into C:/MM/trading-platform/strategy-selector/data/map
```

`<what>`: `open-interest`, `premium`, `depth`, `minutes`, `spot-seconds`, `futures-seconds`, `liquidations`, `books`, `first-day-trades`, `coinbase`, `figures`, `funds`. After it, contracts can be named (`depth BTCUSDT,ETHUSDT`). `check` prints the table of usable days below, `faults` the list of faulty open interest.

**All that the 88 questions need is there** since 2026-12-31, 23:18. **The rest was stopped on 2027-01-01,** because research is paused and the download slowed the recorder: of the ten coins beside Bitcoin and Ether, the free days' trades end with 2023-02-01 and no books were fetched. No question uses them. The books would take about 45 GB. The program takes at most 4 MB/s, two thirds of the line, because the recorder shares it. **To go on,** from `rust/` in Git Bash, as often as needed (a second run beside a first one is refused):

```
for w in first-day-trades books; do cargo run -r -p cli -- fetch map $w --into C:/MM/trading-platform/strategy-selector/data/map; done
```

**How far it is:** `fetch map check` prints the table of usable days from what is on the disk (a minute). One kind after the other, on purpose: Tardis' server is far away and gets only 30 kB/s while another download fills the line. When all is there, put the output of `check` in place of the table below.

**Not checked yet:** the books of the ten coins beside Bitcoin and Ether. In the archive of the futures' seconds lie odd files named `part-…` for Bitcoin, which are not used.

## What is there

| Folder in `data/map/` | What | Years | Contracts | Size | State |
|---|---|---|---:|---:|---|
| `open-interest/` | Open interest and ratios, 5 minutes | Bitcoin from 2020-09, the rest from 2021-12, to 2023 | 214 | 0.8 GB | complete |
| `premium-1m/` | Premium, 1 minute | 2020 to 2023 | 215 | 3.7 GB | complete |
| `futures-1m/` | Futures, 1 minute | 2020 to 2023 | 163 | 7.2 GB | complete |
| `depth/` | Depth, 1 minute | 2023 | 167 | 5.8 GB | complete |
| `futures-1s/` | Futures, 1 second | 2020 to 2023 | 2 | 8.5 GB | complete |
| `spot-1s/` | Spot, 1 second | 2020 to 2023 | 2 | 8.5 GB | complete |
| `first-days/liquidations/` | Forced sales | 48 days | all | 60 MB | complete |
| `first-days/book/` | Best five prices | 48 days | 12 a day | about 55 GB | Bitcoin and Ether complete; the ten others not fetched |
| `first-days/trades-1s/` | Trades by the second | 48 days | 12 a day | about 2 GB | Bitcoin and Ether complete; the ten others to 2023-02-01, stopped |
| `coinbase-1m/` | Coinbase, 1 minute | 2021 to 2023 | 2 | 61 MB | complete |
| `macro/` | Inflation, positions | 2013 to 2023 | | 3 MB | complete |
| `sip-1m/` | QQQ and UUP, 1 minute | 2020 to 2023 | 2 | 70 MB | complete |

"Ever among the busiest" is decided at every midnight from the USDT traded in the 30 days before, dead contracts included, once with and once without the things that aren't coins.

## Usable days a year

A day is complete when at least 98% of its rows are there. "Days traded" counts days of each contract with trades in the hourly bars; for the sources by month and the free days it counts calendar days of each contract.

| Source | Year | Contracts | Days traded | Complete | In part | Missing |
|---|---:|---:|---:|---:|---:|---:|
| Open interest | 2020 | 80 | 14249 | 119 | 3 | 14127 |
| Open interest | 2021 | 132 | 40147 | 4283 | 22 | 35842 |
| Open interest | 2022 | 153 | 50379 | 49723 | 493 | 163 |
| Open interest | 2023 | 202 | 62872 | 61979 | 865 | 28 |
| Premium by the minute | 2020 | 81 | 14328 | 14164 | 164 | 0 |
| Premium by the minute | 2021 | 132 | 40147 | 40095 | 52 | 0 |
| Premium by the minute | 2022 | 153 | 50379 | 50220 | 159 | 0 |
| Premium by the minute | 2023 | 202 | 62872 | 62812 | 59 | 1 |
| Futures by the minute | 2020 | 75 | 13932 | 13860 | 72 | 0 |
| Futures by the minute | 2021 | 115 | 36124 | 36083 | 41 | 0 |
| Futures by the minute | 2022 | 128 | 43143 | 43127 | 16 | 0 |
| Futures by the minute | 2023 | 156 | 50461 | 50425 | 36 | 0 |
| Depth by the minute | 2023 | 167 | 50869 | 48113 | 2398 | 358 |
| Spot by the second | 2020 | 2 | 732 | 716 | 16 | 0 |
| Spot by the second | 2021 | 2 | 730 | 718 | 12 | 0 |
| Spot by the second | 2022 | 2 | 730 | 730 | 0 | 0 |
| Spot by the second | 2023 | 2 | 730 | 728 | 2 | 0 |
| Futures by the second | 2020 | 2 | 732 | 732 | 0 | 0 |
| Futures by the second | 2021 | 2 | 730 | 730 | 0 | 0 |
| Futures by the second | 2022 | 2 | 730 | 730 | 0 | 0 |
| Futures by the second | 2023 | 2 | 730 | 730 | 0 | 0 |
| Coinbase by the minute | 2021 | 2 | 730 | 728 | 2 | 0 |
| Coinbase by the minute | 2022 | 2 | 730 | 728 | 2 | 0 |
| Coinbase by the minute | 2023 | 2 | 730 | 726 | 4 | 0 |
| Best five prices with trades, free days | 2020 | 2 | 24 | 24 | 0 | 0 |
| Best five prices with trades, free days | 2021 | 2 | 24 | 24 | 0 | 0 |
| Best five prices with trades, free days | 2022 | 2 | 24 | 24 | 0 | 0 |
| Best five prices with trades, free days | 2023 | 2 | 24 | 24 | 0 | 0 |
| Forced sales, free days | 2020 | 78 | 12 | 12 | 0 | 0 |
| Forced sales, free days | 2021 | 143 | 12 | 12 | 0 | 0 |
| Forced sales, free days | 2022 | 201 | 12 | 12 | 0 | 0 |
| Forced sales, free days | 2023 | 276 | 12 | 12 | 0 | 0 |

Open interest before December 2021 is only Bitcoin's; everything else counts as missing there. "In part" is mostly the day a contract began or ended. For the free days, 2020-01-01 is there but isn't usable (see below). QQQ and UUP have all 1,006 trading days.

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
4. **Partly summed** and **too high:** the number is less than 0.8 or more than 1.25 times the last sound one (at most a day old), and an outage was at most half an hour before: a hole of the contract itself, or holes that began at the same stamp in at least three contracts. It ends with the first row that is back inside. If that takes more than a day, the new number is taken as true.
5. **Miscounted:** after an outage of at least three contracts, at least a tenth of all contracts jumped out of that range within one row. Then no contract is believed until the last one that jumped is back. This happened twice: 2022-03-10 from 18:10 to 21:00 UTC and 2022-03-15 from 04:15 to 10:15, when 62% and 72% of all contracts changed by more than 5% within one row. Usually 0.1% do.

| Reason | Stretches | Contracts | Contract-hours, 2021-12 to 2023 | of them while the contract traded | Needs later open interest? |
|---|---:|---:|---:|---:|---|
| zero | 2,003 | 209 | 1,742 | 464 | No |
| frozen | 331 | 144 | 1,281 | 131 | Ten minutes: seen at the third equal row, and then the second is taken out as well |
| miscounted | 265 | 134 | 1,104 | 1,104 | The beginning no, the end yes |
| partly summed | 32 | 26 | 56 | 56 | **Yes,** up to a day: only the return shows that it was an error |
| too high | 28 | 23 | 38 | 38 | **Yes,** the same |

**What looks ahead.** The last three reasons take out 1,198 contract-hours from December 2021 to 2023, 0.04% of all. **A live recorder couldn't have left them out at that moment:** it sees the jump, but not that it is an error, nor when it is over. For the map that is no advantage, because both models lose the same moments. A paper book must not copy the list: it needs a rule from the past alone, for example "believe nothing for some hours after an outage", and its results are then not those of the map at these moments. Before December 2021 the list only touches Bitcoin (26 hours, nearly all frozen, 2021-05-21 to 22 above all).

**What stays in.** 52 changes by a factor of 1.65 or more within five minutes, because the rule can't show them to be faulty. Most are the first hours of a new contract (ARB, SUI, PEPE, APT, WLD, …) or the closing of one (LUNA, RAY, SRM, SC, TLM, DODO, CVC, BTT, BZRX, KEEP, BNX). Neither is a flow of money, so leave out a contract's first day and what comes after its last trade. The command prints all of them. Smaller errors after the other outages may be there too.

### Premium (`premium-1m/`, every minute)

Binance archive, `premiumIndexKlines`, the same contracts, 2020 to 2023. The bar is known at its close. It agrees with the hourly premium already on this PC (at most 0.02% of the hours differ).

- **Exactly zero is a true value:** the index lay within the prices at which a larger order would have been filled. It can stay zero for hours.
- **After the last trade** the series goes on, frozen or at zero, for up to 11 months: ANC, BTT, BZRX, COCOS, CVC, DODO, FTT, HNT, KEEP, LEND, LUNA, RAY, SC, SRM, TOMO, YFII; and during the pauses of BNX (from 2023-02-11, 11 days), ICP (from 2022-06-10), MINA (2023-02-06, 31 h) and TLM (from 2022-06-09). Ask the hourly bars whether a contract trades.
- Frozen while trading went on: Bitcoin and Ether for 21 hours from 2020-01-02 09:54, BLZ and ICX for 15 hours in September 2020.

### Depth (`depth/`, every minute of 2023)

Binance archive, `bookDepth`: coins and dollars within 1, 2, 3, 4 and 5% on both sides, contracts that were ever among the 52 busiest in 2023. The archive has a snapshot about every half minute; the last one of each minute is kept with its second, and may be used from the end of the minute on.

- **It begins on 2023-01-01.** There is nothing for 2020 to 2022.
- **Missing for all contracts:** 2023-02-08 and 09 whole; most of 2023-02-07, 2023-02-10, 2023-02-22, 2023-03-17 and 2023-01-28. The longest gap is 70 hours. Some contracts lack single days in autumn: 28 of them 2023-11-16, 20 of them 2023-11-01, 16 of them 2023-11-13 (SOL too), 12 of them 2023-10-29, 11 of them 2023-08-20, 6 of them 2023-11-06, LINK 2023-07-13. BNX lacks its pause in February.
- The five levels always increase, and dollars ÷ coins lies where it should.
- Checked on Bitcoin, Ether, SOL, DOGE and 1000SHIB: 511,000 of 525,600 minutes are there, no level is empty, the snapshot is taken around second 31, and the gaps are the same for all of them. 344 of 365 days are complete for Bitcoin.
- The scored half, July to December, lacks at most 40 minutes on any day for Bitcoin and Ether (2023-10-13).

### Seconds (`spot-1s/`, `futures-1s/`, Bitcoin and Ether, 2020 to 2023)

Open, high, low, close, dollars, trades, dollars bought at market, coins, coins bought at market. Spot comes from Binance's own 1-second bars, futures from every single trade (`aggTrades`, not kept).

- **Checked** against Binance's own minute bars. Spot: every number of BTC and ETH in January 2020 is equal. Futures: dollars, coins, market buying, highs and lows are equal (BTC 2020-01, ETH 2020-03); the number of trades differs in 0.1 to 0.3% of the minutes.
- **A second without a trade has no price** and zero volume, never the price before it. In January 2020 Bitcoin's futures traded in 55% of the seconds, Ether's in 28%.
- On 2023-11-10 between 15:00 and 17:00 UTC use the seconds and not the minutes for Bitcoin: Binance's minute bars lack most trades there, while the single trades of that day add up to the hourly bars.

### Minutes (`futures-1m/`)

Contracts that were ever among the 25 busiest (Bitcoin and Ether included), 2020 to 2023, the same nine numbers.

- **Checked** against the hourly bars on this PC: dollars agree within 0.1% in all but 570 hours of all contracts together (at most 9 for one). Most of those are the same few hours for many contracts: 2021-01-12 06:00, 2021-05-15 00:00, 2022-06-18 20:00, 2023-11-14 11:00, where a few percent are missing by the minute.
- **Large holes:** Bitcoin on 2023-11-10 from 15:00 to 17:00 UTC has only about a tenth of its trades and many minutes without a price. The hour is right: it equals the sum of the single trades. XRP on 2020-01-16 and 17 and EOS on 2020-01-19 have several times more volume by the minute than by the hour.
- Paused or closed contracts go on with minutes without a trade (FTT, SRM, TLM, LEND, HNT, ICP). Such a minute has no price.
- ICP lacks 5 days between its closing and its return in September 2022.

### The free first days of each month (`first-days/`, 48 days)

Tardis gives away the first day of each month. Its terms allow research of one's own and forbid passing the data on.

- **Forced sales** (`liquidations/`, all contracts). **From 2021-04-27 on Binance reports at most one a second for each contract,** so sums before and after can't be compared: 16 days have every one, 32 the last one of each second. 2020-01-01 is nearly empty (305 lines) because the recording began on 2020-01-07: count it as missing.
- **Best five prices** (`book/`): Bitcoin, Ether and the ten busiest coins of the 30 days before each of these days. Kept is one row for each tenth of a second in which something changed: prices and sizes after the last change, and the coins added and taken away, on each side, at the best price and at the best five. Those four flows are summed over **every** change before thinning, so nothing is lost by the tenth of a second. "Taken away" holds filled orders and orders taken back; subtract the trades (`trades-1s/`) to tell them apart. After more than five seconds of silence the flows aren't a number.
- **When it is known:** at the end of the tenth of a second, or when its last change arrived in Tokyo if that was later.
- `trades-1s/`: the trades of the same contracts and days by the second.

Checked for Bitcoin and Ether on all 48 days: best bid always below best ask, the five prices always in order, no message out of order, and the middle price agrees with the last trade of the second (0.001 to 0.5 hundredths of a percent apart, half the spread).

- **2020-01-01 is too coarse:** 2 to 4 changes a second, from another kind of recording. Count it as missing, as for the forced sales.
- **The stream got coarser.** Bitcoin has 40 to 120 messages a second until August 2020, 20 to 35 until the middle of 2023 and 13 to 15 at its end. What is added and taken away between two messages cancels out, so the flows added and taken away are lower bounds, and their size can't be compared across years. Measure them against the same day. Added minus taken away is exact.
- **To tell orders taken back from trades use the best five, not the best price.** At the best price alone less was "taken away" than traded in up to 55% of a day's minutes (2020-12 to 2022-08 above all), because large orders go through several prices and new orders fill the gap between two messages. Within the best five that happens in at most 4% of a day's minutes.
- **Late messages:** on 2020-04-01 and 2020-05-01 one message in a hundred came 36 seconds late or more, up to two minutes. `known` holds the arrival; use it and not `t`. On the other days the slowest came within 20 seconds.
- **2022-05-01, 22:25 to 22:55 UTC:** 30 minutes without book and without trades. Binance stood still. Elsewhere the longest silence is 42 seconds (2020-04-01) and 126 seconds (2020-05-01).

### Coinbase (`coinbase-1m/`, BTC-USD and ETH-USD, 2021 to 2023)

Public interface, one market and month at a time. A minute without a trade and a minute that Coinbase lost look the same: both have no bar.

- 492 of 1,576,800 minutes are missing for Bitcoin and 472 for Ether. Outages: 2023-03-04 17:00 (277 minutes), 2021-11-24 00:01 (57), 2023-05-19 07:42 (43), 2021-05-02 17:54 (9); the rest are at most 7 minutes long.
- **Dollars, not USDT.** The gap to Binance also holds the price of USDT itself. At the full hours Coinbase is 0.04% above Binance's futures in the middle, and the gap reaches 3 to 4% in single hours (2021-04-18, 2022-05-12). For A28 to A30 and C10 use its change, not its level.

### Inflation and positions (`macro/`)

- **Cleveland Fed's daily forecasts** (`inflation-forecasts.json`): 17,978 for the months July 2013 to December 2023, known at 11:00 New York time of their day. The last one before a release is that of the day before, except for the releases of 2020-10-13 (10-09) and 2020-11-12 (11-10).
- **First published figures** (`inflation-first.json`): CPI and core CPI from ALFRED. All 124 months are equal to the results in the Cleveland Fed's own file. 48 releases from 2020 to 2023, 30 at 12:30 UTC and 18 at 13:30 UTC (winter), always 8:30 in New York.
- **CFTC positions** (`positions.json`): bitcoin futures (from April 2018; the micro contract from May 2021; Cboe's from December 2017 to May 2019), S&P 500 and Nasdaq from December 2015. 2,199 weekly reports, none missing. Known on **Friday 15:30 New York time**, three days after the report date, later after holidays, and by a list of its own for the late reports after the shutdown of 2018/19 and the attack on ION in February 2023.

### QQQ and UUP by the minute (`sip-1m/`, 2020 to 2023)

Alpaca, all US exchanges, adjusted for splits, not for dividends, each bar marked as before, in or after regular hours. All 1,006 trading days are there for both.

- QQQ: 391,204 bars in regular hours, 270,318 before and 172,586 after them.
- **UUP is thin:** 283,147 of about 391,000 regular minutes have a bar, so more than a quarter of the minutes have no trade. A missing minute is no move, but its price is old.

### Options (G03): not available

Asked on 2026-12-31: Deribit's public archive (`history.deribit.com`, no account) answers, but has no option trades of Bitcoin or Ether between 2020-01-01 and 2024-01-01, neither by currency nor by single expired contract. Its first trades are from the second half of 2024. The hourly bars of single options, which it still has, don't say who bought. Tardis gives away one day a month, too few for a question by the day. So the dealers' position can't be estimated for the years of the map.

## Which question has its data

Against [QUESTIONS](QUESTIONS.md) as of commit d917bcc of 2026-12-31. "Loading" means that the source answers and its format is checked, but not all of it is on the disk. Not named: hourly prices, funding and volume, which were on this PC before.

| Questions | Data | Covered? |
|---|---|---|
| A01 to A18 | Seconds of Bitcoin and Ether, spot and futures, 2020 to 2023 | **Complete** (2026-12-31), 48 months each, no day missing; entry 1, 5 and 30 seconds later is possible |
| A19 to A24 | Minutes of the 20 busiest coins without Bitcoin and Ether | Yes, dead ones included |
| A25 to A27 | QQQ by the minute, regular hours | Yes, every trading day. The price is that of the last trade in the minute |
| A28 to A30, C10 | Coinbase by the minute, from 2021 | Yes. Before 2021 nothing was fetched, so the first year only serves for learning |
| B01 to B06 | Crowded longs from funding and premium | Yes, from January 2020. The long/short ratio is only there from December 2021 (Bitcoin September 2020) |
| C01 to C04, C09 | Hourly spot and futures volume with market buying | Was here before |
| C05, C06, D03 to D06, E04, G01 | Open interest as number of contracts, every 5 minutes | From 2021-12-01: 25 months. Faulty rows are missing |
| C07, C08 | Premium by the minute | Yes, from January 2020 |
| C11, C12, G02 | Depth within 1% by the minute | Yes, all 167 contracts. 2023 only, contracts among the 52 busiest. July to December, the scored half, has every day for Bitcoin and Ether; SOL lacks one |
| C13, C14 | Orders added and taken away, trades, best five prices | Yes, for Bitcoin and Ether: 47 free days (2020-01-01 is too coarse), 36 of them from 2021 on. Orders taken back = "taken away" within the best five minus the trades of the same time. Measure all flows against the same day |
| C15 | Forced sales | 47 free days: 15 with every one, 32 with at most one a second for each contract. Rank them apart |
| C16, C17, I01, I02, Z01, Z02 | Full-year facts | Premium counts as one. Open interest, ratios and depth don't |
| D13 to D17 | All changes with full years: no open interest, no stocks | Hourly data, was here before |
| E06 | QQQ and UUP by the minute | Yes, but UUP has no trade in more than a quarter of the regular minutes: leave out hours whose last price is old |
| F01 to F03 | Forecast before the release, first published figure, release time | Yes: 48 releases from 2020 to 2023 |
| D11, D12, E07 | Stocks 2016 to 2021 | **Not part of this download** |
| G03 | Deribit's option trades with their side | **No.** The public archive has none from 2020 to 2023: can't be answered |
