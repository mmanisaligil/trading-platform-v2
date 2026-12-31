# Kinds of information

Which facts of the [table](TABLE.md) say the same? Sorted by how they go together with **each other.** No later price was looked at, and none can be: the program that wrote this page reads the table alone (`rust/crates/facts/examples/table.rs`).

**How.** Rank correlation of every pair of facts over the busy coins, so that units and single wild values don't matter. Facts are joined into one kind as long as the average strength between two groups, in either direction, is at least 0.5. "−" means that a fact falls when the first one of its kind rises. "°" marks a fact **without** full years, by the rule in [TABLE](TABLE.md#columns): it stays out of C16, C17, I01, I02, Z01 and Z02. All others are in.

**What it is for.** When the last study leaves out one kind of information, it leaves out a whole line of this table. That two facts are in one kind says that they mostly tell the same story; it says nothing about whether the story is worth anything.

<!-- kinds: written by facts/examples/table.rs -->

183 facts, 229080 rows of busy coins: every 7th hour of 2020 to 2023. **74 kinds,** 35 of them a single fact.

Of 14963 pairs known in both halves of the years, 555 (3.7%) go together by more than 0.2 differently in 2022 and 2023 than in 2020 and 2021.

| Kind | Its facts, the most typical first | Within | Nearest other kind |
|---:|---|---:|---|
| 1 | `coins-rising-1d`, `coins-rising-1d-place-90d`, `coins-move-1d`, `ether-move-1d-units`, `ether-move-1d`, `bitcoin-move-1d`, `bitcoin-move-1d-units`, `move-1d-units`, `move-1d`, `coins-rising-1d-change-3d`, `ether-spot-demand-1d` | 0.71 | 36 (0.41) |
| 2 | `unit-4h`, `volatility-30d`, `unit-1h`, `unit-1d`, `volatility-7d`, `unit-7d`, `volatility-1d`, `volatility-before-1h`, `best-day-30d`, `volatility-before-1d`, `range-1h` | 0.72 | 42 (0.38) |
| 3 | `volume-4h`, `volume-1h`, `volume-3h-before-1h`, `volume-1d`, `trade-count-1h`, `volume-1h-place`, `volume-1d-place-90d`, `trade-size-3h`, `trade-size-1h` | 0.69 | 47 (0.49) |
| 4 | `coinbase-move-1h-units`°, `ether-move-1h-units`, `ether-move-1h`, `bitcoin-move-1h-units`, `bitcoin-move-1h`, `move-1h-units`, `move-1h`, `coins-bought-1h` | 0.77 | 17 (0.47) |
| 5 | `coins-rising-4h`, `coins-move-4h`, `ether-move-4h`, `ether-move-4h-units`, `bitcoin-move-4h-units`, `bitcoin-move-4h`, `move-4h-units`, `move-4h` | 0.77 | 66 (0.35) |
| 6 | `bitcoin-move-7d`, `bitcoin-move-7d-units`, `ether-move-7d-units`, `ether-move-7d`, `coins-rising-7d`, `ether-from-high-20d`, `bitcoin-from-high-20d`, `bitcoin-price-place-90d` | 0.68 | 42 (0.47) |
| 7 | `price-place-90d`, `from-weekly-high-12w`, `from-high-12w`, `move-28d`, `move-56d-before-7d`, −`move-per-dollar-1d-place-90d` | 0.66 | 45 (0.44) |
| 8 | `against-bitcoin-7d`, `move-7d`, `rest-7d`, `rest-7d-units`, `move-7d-units` | 0.73 | 42 (0.45) |
| 9 | `move-per-dollar-7d`, `move-per-dollar-1d`, −`dollars-30d`, `week-move-per-dollar` | 0.82 | 26 (0.35) |
| 10 | `futures-demand-4h`, `futures-demand-4h-place`, `one-sided-3h-before-1h`, `one-sided-3h` | 0.65 | 27 (0.37) |
| 11 | `futures-demand-7d`, `one-sided-7d`, `futures-demand-3d`, −`long-short`° | 0.69 | 27 (0.41) |
| 12 | `premium-7d`, `funding-7d`, `funding`, `premium` | 0.76 | 11 (0.40) |
| 13 | `crowded-longs`, `funding-units`, `funding-change`, `premium-units` | 0.69 | 65 (0.41) |
| 14 | `price-change-3d`, `move-3d`, `bitcoin-price-change-3d` | 0.65 | 53 (0.41) |
| 15 | `volatility-1d-units`, `volatility-before-1h-units`, `volatility-1d-place-90d` | 0.91 | 41 (0.48) |
| 16 | `rest-1d`, `rest-1d-units`, `against-bitcoin-1d` | 0.87 | 25 (0.32) |
| 17 | `futures-demand-1h`, `futures-demand-1h-place`, `one-sided-1h` | 0.91 | 4 (0.47) |
| 18 | `spot-demand-1h`, `spot-demand-1h-place`, `demand-gap-1h` | 0.74 | 19 (0.41) |
| 19 | `spot-demand-4h`, `spot-demand-4h-place`, `demand-gap-4h` | 0.73 | 18 (0.41) |
| 20 | `spot-demand-1d-place`, `spot-demand-1d`, `spot-demand-1d-change-1d` | 0.68 | 48 (0.47) |
| 21 | `bitcoin-volatility-1d`, `ether-volatility-1d`, `bitcoin-volume-1d` | 0.68 | 15 (0.39) |
| 22 | `coins-spread-1d`, `coins-spread-1d-place-90d`, `coins-spread-4h` | 0.67 | 23 (0.49) |
| 23 | `coins-spread-1d-week`, `coins-spread-7d`, `coins-spread-1d-month` | 0.75 | 22 (0.49) |
| 24 | `rest-1h`, `rest-1h-units` | 0.97 | 25 (0.41) |
| 25 | `rest-4h`, `rest-4h-units` | 0.97 | 24 (0.41) |
| 26 | `age-days`, −`spot-share-1d` | 0.51 | 12 (0.38) |
| 27 | `futures-demand-1d`, `futures-demand-1d-place` | 0.72 | 11 (0.41) |
| 28 | `spot-demand-3d`, `spot-demand-7d` | 0.74 | 48 (0.43) |
| 29 | `futures-ahead-1h`, `futures-ahead-1h-units` | 0.94 | 49 (0.43) |
| 30 | `funding-hours`, `funding-hours-usual` | 0.87 | 46 (0.10) |
| 31 | `open-interest-change-1h`°, `open-interest-change-1h-place`° | 0.98 | 32 (0.50) |
| 32 | `open-interest-change-4h`°, `open-interest-change-4h-place`° | 0.97 | 31 (0.50) |
| 33 | `open-interest-change-1d`°, `open-interest-change-1d-place`° | 0.95 | 70 (0.43) |
| 34 | `depth-below`°, `depth-before-1h-place`° | 0.66 | 59 (0.50) |
| 35 | `bitcoin-volume-1h`, `bitcoin-volume-1h-place` | 0.95 | 21 (0.36) |
| 36 | `ether-bitcoin-1d`, −`bitcoin-ahead-1d` | 0.57 | 1 (0.41) |
| 37 | `moves-down-together`, `rests-down-together` | 0.61 | 62 (0.22) |
| 38 | `volatility-1d-change-3d`, `volume-1d-change-3d` | 0.74 | 15 (0.48) |
| 39 | `hour-of-day`, −`hour-sine` | 0.74 | 35 (0.21) |
| 40 | `volatility-change-1d` | alone | 41 (0.45) |
| 41 | `volatility-before-1d-units` | alone | 15 (0.48) |
| 42 | `from-high-20d` | alone | 6 (0.47) |
| 43 | `share-bitcoin` | alone | 44 (0.37) |
| 44 | `share-ether` | alone | 43 (0.37) |
| 45 | `share-own` | alone | 7 (0.44) |
| 46 | `share-explained` | alone | 45 (0.40) |
| 47 | `volume-7d` | alone | 3 (0.49) |
| 48 | `demand-gap-1d` | alone | 20 (0.47) |
| 49 | `premium-change-1h` | alone | 50 (0.43) |
| 50 | `premium-change-4h` | alone | 49 (0.43) |
| 51 | `premium-change-1d` | alone | 50 (0.42) |
| 52 | `funding-age` | alone | 74 (0.26) |
| 53 | `long-short-units`° | alone | 14 (0.41) |
| 54 | `coinbase-gap`° | alone | 12 (0.31) |
| 55 | `coinbase-gap-change-1h`° | alone | 56 (0.43) |
| 56 | `coinbase-gap-change-4h`° | alone | 55 (0.43) |
| 57 | `coinbase-gap-change-1d`° | alone | 56 (0.39) |
| 58 | `depth-below-change-1h`° | alone | 4 (0.34) |
| 59 | `depth-above`° | alone | 34 (0.50) |
| 60 | `depth-above-change-1h`° | alone | 4 (0.40) |
| 61 | `depth-back-10m`° | alone | 58 (0.13) |
| 62 | `forced-sales-1h`° | alone | 4 (0.37) |
| 63 | `round-price` | alone | 34 (0.06) |
| 64 | `same-hour-bought-7d` | alone | 11 (0.35) |
| 65 | `ether-crowded-longs` | alone | 13 (0.41) |
| 66 | `ether-bitcoin-4h` | alone | 5 (0.35) |
| 67 | `ether-bitcoin-7d` | alone | 36 (0.27) |
| 68 | `move-per-dollar-1d-change-3d` | alone | 14 (0.35) |
| 69 | `open-interest-place-90d`° | alone | 59 (0.27) |
| 70 | `open-interest-change-3d`° | alone | 33 (0.43) |
| 71 | `coins-spread-1d-change-3d` | alone | 22 (0.44) |
| 72 | `hour-cosine` | alone | 32 (0.17) |
| 73 | `weekday` | alone | 38 (0.21) |
| 74 | `london-price-hour` | alone | 52 (0.26) |

<!-- end of kinds -->
