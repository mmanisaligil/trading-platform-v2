# C13 and C14, order flow: what the data can answer

Counts from real data, taken on 2026-12-31. How a fact goes together with what came after it was not looked at. The code is `rust/crates/map-crypto/src/books.rs`, the register's part [register/C-books.json](register/C-books.json). Again: `RAYON_NUM_THREADS=2 cargo run -r -p map-crypto --example books_depth_macro -- C13 C14`, from `rust/`.

## Neither can be answered yet: the judge wants 60 learning days

The three folds have **11, 23 and 35 free days to learn from**. The judge skips a fold with fewer than 60 different learning days (`FEWEST_DAYS` in `rust/crates/map-core/src/model.rs`), so all three are skipped and nothing is scored. The free days can never reach 60. The register asks for "learning on earlier years; at least 24 scored days", so the limit has to be given by question, for example `least_learning_days`, 60 unless stated and 11 for C13 and C14. That belongs to the owner of `map-core` and has to be decided before the register is frozen. Eleven days are little: the first fold's weights rest on 11 dates, however many minutes they hold.

## Counts, as they would be without that limit

| | 2020 (learned only) | 2021 | 2022 | 2023 | Scored |
|---|---:|---:|---:|---:|---:|
| Free days | 11 | 12 | 12 | 12 | 36, at least 24 needed |
| Rows (minutes × 2 coins) | 30,316 | 33,072 | 33,072 | 33,072 | |
| C13: everything known | 96.26% | 99.95% | 99.43% | 99.97% | 49,506 minutes |
| C14: everything known | 96.79% | 99.97% | 99.49% | 100.00% | 49,519 minutes |

- **The dates are the 36 days.** `map count` will show about 24,760 "dates that don't overlap", because it counts outcomes. The judge's blocks see the days: 34 of 76 blocks of 14 days are filled, 11 of 11 of 90 days. The effect it calls visible (0.04 of a minute's scatter) supposes that the minutes of a day are independent. If a whole day is good or bad together, it is that of 36 dates, 1.25 of a day's scatter ([JUDGE](JUDGE.md)).
- **Missing in 2020:** 2020-01-01 as a whole (another kind of recording), and 3.2% of the minutes, in which messages came more than five seconds late or the book stood still.
- **2022:** the 30 minutes of 2022-05-01 in which Binance stood still.
- No leak was found. 94 books are read in 12 seconds, a leak check takes 3, at most 360 MB on two threads.

## How the words were read

| Left open | Read as |
|---|---|
| "The best five prices" flow of a minute | Everything that **became known** in that minute, not what happened in it. A minute with a message more than 5 s late, or whose book is older than 5 s at its end, is missing |
| Imbalance of added orders | (Bids added − asks added) ÷ average of both together in the minutes of the same day before this one |
| Of orders taken back | The same with (asks − bids): what went away, minus what was bought (from the asks) or sold (from the bids) at market. Not cut at zero |
| Of trades | (Bought − sold at market) ÷ the usual of the same day, in coins |
| "Its first hour isn't scored" | The first decision is at 01:01, so that the measured minute lies after a full hour. Learning rows begin there too. The last one is at 23:58, because its outcome has to fit into the day |
| "Plain imbalance" of C14 | (Bids − asks) ÷ (bids + asks), in coins of the five best prices of the newest known book. A share of the moment itself, so nothing else is needed against the coarser stream |
| Entry | The first **trade** from the full minute on, within a minute; out at the first trade a full minute later. No delay is added, unlike in study A. So the answer is about the information, not about what could be traded |
| Base facts at one minute | Moves of 1 minute, 1 day, 7 days; volatility of the last hour from one-minute moves (as in study A); Bitcoin's and Ether's move of the minute; dollars of the minute against the 30 days before; hour of the day |
