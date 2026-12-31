# Kinds of information

Which facts of the [table](TABLE.md) say the same? Sorted by how they go together with **each other.** No later price was looked at, and none can be: the program that wrote this page reads the table alone (`rust/crates/facts/examples/table.rs`).

**How.** Rank correlation of every pair of facts over the busy coins, so that units and single wild values don't matter. Facts are joined into one kind as long as the average strength between two groups, in either direction, is at least 0.5. "−" means that a fact falls when the first one of its kind rises.

**What it is for.** When the last study leaves out one kind of information, it leaves out a whole line of this table. That two facts are in one kind says that they mostly tell the same story; it says nothing about whether the story is worth anything.

<!-- kinds: written by facts/examples/table.rs -->

170 facts, 229080 rows of busy coins: every 7th hour of 2020 to 2023. **70 kinds,** 32 of them a single fact.

Of 12792 pairs known in both halves of the years, 516 (4.0%) go together by more than 0.2 differently in 2022 and 2023 than in 2020 and 2021.

| Kind | Its facts, the most typical first | Within | Nearest other kind |
|---:|---|---:|---|
| 1 | `coins-rising-1d`, `coins-rising-1d-place-90d`, `coins-move-1d`, `ether-move-1d-units`, `ether-move-1d`, `bitcoin-move-1d`, `bitcoin-move-1d-units`, `move-1d-units`, `move-1d`, `coins-rising-1d-change-3d`, `ether-spot-demand-1d` | 0.71 | 35 (0.41) |
| 2 | `unit-4h`, `volatility-30d`, `unit-1h`, `unit-1d`, `volatility-7d`, `unit-7d`, `best-day-30d`, `volatility-before-1h`, `volatility-1d`, `volatility-before-1d` | 0.75 | 40 (0.40) |
| 3 | `coins-rising-4h`, `coins-move-4h`, `ether-move-4h`, `ether-move-4h-units`, `bitcoin-move-4h-units`, `bitcoin-move-4h`, `move-4h-units`, `move-4h` | 0.77 | 25 (0.38) |
| 4 | `crowded-longs`, `funding`, `premium-7d`, `premium`, `funding-7d`, `premium-units`, `ether-crowded-longs`, `funding-units` | 0.67 | 14 (0.41) |
| 5 | `bitcoin-move-7d`, `bitcoin-move-7d-units`, `ether-move-7d-units`, `ether-move-7d`, `coins-rising-7d`, `ether-from-high-20d`, `bitcoin-from-high-20d`, `bitcoin-price-place-90d` | 0.68 | 40 (0.47) |
| 6 | `coinbase-move-1h-units`, `ether-move-1h-units`, `ether-move-1h`, `bitcoin-move-1h-units`, `bitcoin-move-1h`, `move-1h-units`, `move-1h` | 0.82 | 24 (0.48) |
| 7 | `volume-1h`, `volume-4h`, `trade-count-1h`, `volume-1h-place`, `volume-1d`, `volume-1d-place-90d`, `trade-size-1h` | 0.71 | 45 (0.50) |
| 8 | `against-bitcoin-7d`, `move-7d`, `rest-7d`, `rest-7d-units`, `move-7d-units` | 0.73 | 40 (0.45) |
| 9 | `price-place-90d`, `move-28d`, `from-high-12w`, `move-56d-before-7d`, −`move-per-dollar-1d-place-90d` | 0.62 | 43 (0.45) |
| 10 | `price-change-3d`, `move-3d`, `bitcoin-price-change-3d` | 0.65 | 1 (0.37) |
| 11 | `volatility-before-1h-units`, `volatility-1d-units`, `volatility-before-1d-units` | 0.79 | 64 (0.47) |
| 12 | `rest-1d`, `rest-1d-units`, `against-bitcoin-1d` | 0.87 | 22 (0.32) |
| 13 | `move-per-dollar-7d`, `move-per-dollar-1d`, −`dollars-30d` | 0.90 | 23 (0.36) |
| 14 | `futures-demand-3d`, `futures-demand-7d`, `futures-demand-1d` | 0.77 | 47 (0.49) |
| 15 | `spot-demand-1h`, `spot-demand-1h-place`, `demand-gap-1h` | 0.74 | 16 (0.41) |
| 16 | `spot-demand-4h`, `spot-demand-4h-place`, `demand-gap-4h` | 0.73 | 15 (0.41) |
| 17 | `spot-demand-1d-place`, `spot-demand-1d`, `spot-demand-1d-change-1d` | 0.68 | 47 (0.47) |
| 18 | `bitcoin-volatility-1d`, `ether-volatility-1d`, `bitcoin-volume-1d` | 0.68 | 64 (0.40) |
| 19 | `coins-spread-1d`, `coins-spread-1d-place-90d`, `coins-spread-4h` | 0.67 | 20 (0.49) |
| 20 | `coins-spread-1d-week`, `coins-spread-7d`, `coins-spread-1d-month` | 0.75 | 19 (0.49) |
| 21 | `rest-1h`, `rest-1h-units` | 0.97 | 22 (0.41) |
| 22 | `rest-4h`, `rest-4h-units` | 0.97 | 21 (0.41) |
| 23 | `age-days`, −`spot-share-1d` | 0.51 | 14 (0.36) |
| 24 | `futures-demand-1h`, `futures-demand-1h-place` | 0.94 | 6 (0.48) |
| 25 | `futures-demand-4h`, `futures-demand-4h-place` | 0.87 | 24 (0.46) |
| 26 | `spot-demand-3d`, `spot-demand-7d` | 0.74 | 47 (0.43) |
| 27 | `futures-ahead-1h`, `futures-ahead-1h-units` | 0.94 | 48 (0.43) |
| 28 | `funding-hours`, `funding-hours-usual` | 0.87 | 44 (0.10) |
| 29 | `open-interest-change-1h`, `open-interest-change-1h-place` | 0.98 | 30 (0.50) |
| 30 | `open-interest-change-4h`, `open-interest-change-4h-place` | 0.97 | 29 (0.50) |
| 31 | `open-interest-change-1d`, `open-interest-change-1d-place` | 0.95 | 67 (0.43) |
| 32 | `long-short`, `long-short-units` | 0.55 | 14 (0.41) |
| 33 | `depth-below`, `depth-before-1h-place` | 0.66 | 58 (0.50) |
| 34 | `bitcoin-volume-1h`, `bitcoin-volume-1h-place` | 0.95 | 18 (0.36) |
| 35 | `ether-bitcoin-1d`, −`bitcoin-ahead-1d` | 0.57 | 1 (0.41) |
| 36 | `moves-down-together`, `rests-down-together` | 0.61 | 61 (0.22) |
| 37 | `volatility-1d-change-3d`, `volume-1d-change-3d` | 0.74 | 64 (0.43) |
| 38 | `hour-of-day`, −`hour-sine` | 0.74 | 34 (0.21) |
| 39 | `volatility-change-1d` | alone | 64 (0.43) |
| 40 | `from-high-20d` | alone | 5 (0.47) |
| 41 | `share-bitcoin` | alone | 42 (0.37) |
| 42 | `share-ether` | alone | 41 (0.37) |
| 43 | `share-own` | alone | 9 (0.45) |
| 44 | `share-explained` | alone | 43 (0.40) |
| 45 | `volume-7d` | alone | 7 (0.50) |
| 46 | `futures-demand-1d-place` | alone | 14 (0.44) |
| 47 | `demand-gap-1d` | alone | 14 (0.49) |
| 48 | `premium-change-1h` | alone | 49 (0.43) |
| 49 | `premium-change-4h` | alone | 48 (0.43) |
| 50 | `premium-change-1d` | alone | 49 (0.42) |
| 51 | `funding-change` | alone | 5 (0.28) |
| 52 | `funding-age` | alone | 38 (0.09) |
| 53 | `coinbase-gap` | alone | 44 (0.37) |
| 54 | `coinbase-gap-change-1h` | alone | 55 (0.43) |
| 55 | `coinbase-gap-change-4h` | alone | 54 (0.43) |
| 56 | `coinbase-gap-change-1d` | alone | 55 (0.41) |
| 57 | `depth-below-change-1h` | alone | 6 (0.33) |
| 58 | `depth-above` | alone | 33 (0.50) |
| 59 | `depth-above-change-1h` | alone | 6 (0.39) |
| 60 | `depth-back-10m` | alone | 57 (0.13) |
| 61 | `forced-sales-1h` | alone | 6 (0.36) |
| 62 | `ether-bitcoin-4h` | alone | 3 (0.35) |
| 63 | `ether-bitcoin-7d` | alone | 35 (0.27) |
| 64 | `volatility-1d-place-90d` | alone | 11 (0.47) |
| 65 | `move-per-dollar-1d-change-3d` | alone | 10 (0.35) |
| 66 | `open-interest-place-90d` | alone | 58 (0.27) |
| 67 | `open-interest-change-3d` | alone | 31 (0.43) |
| 68 | `coins-spread-1d-change-3d` | alone | 19 (0.44) |
| 69 | `hour-cosine` | alone | 30 (0.17) |
| 70 | `weekday` | alone | 37 (0.21) |

<!-- end of kinds -->
