# C11 and C12, depth: what the data can answer

Counts from real data, taken on 2026-12-31. How a fact goes together with what came after it was not looked at. The code is `rust/crates/map-crypto/src/depth.rs`, the register's part [register/C-depth.json](register/C-depth.json). Again: `RAYON_NUM_THREADS=2 cargo run -r -p map-crypto --example books_depth_macro -- C11 C12`, from `rust/`.

## Not yet: 158 of 163 coins have no depth file

163 coins were among the 50 busy ones at some time in 2023. Files are there for five: Bitcoin, Ether, SOL, DOGE and 1000SHIB. **The study refuses to count or answer while one is missing.** With `MAP_PARTIAL=1` it counts what is there; never ask a question with it.

## Counts on five coins

| | C11 | C12 | Needed |
|---|---:|---:|---:|
| Scored hours, July to December | 4,403 | 4,405 | |
| Scored days | **184** | **184** | 150 |
| Rows scored, every coin counted | 21,990 | 22,001 | |

- **Both reach their 150 dates,** already with five coins. All of 2023 has 438,000 rows (50 coins at 8,760 hours). How many of them count can only be said when the files are there.
- **At most promising:** 184 days are 13 blocks of 14 days, too few for blocks of 30 or 90 days, and there is one year only.
- Learning begins about 28 January, because the usual depth needs 27 of the 30 days before. In February the archive has a gap of 70 hours.
- **An empty level counts as missing here.** The common table (`facts::disk::deepen`) takes it for zero, as a loss of everything and a return of everything. None of the five files has one; thin contracts may.
- No leak was found. It takes 1.4 seconds and 460 MB; with all files about 160 MB more and half a minute more, estimated from the five.

## How the words were read

| Left open | Read as |
|---|---|
| Who | All 50 busy coins of the moment, Bitcoin and Ether included |
| "At least 150 dates" | 150 different **days** and 150 outcomes that don't overlap. Hours alone would reach it in a week |
| Depth | Logarithm of the dollars within 1% below, and above, against their average of the 30 days before, in the last snapshot of the hour's last minute. The change is against the same an hour earlier. Four facts |
| "The minute of the hour with the largest loss" | The largest fall from one minute's last snapshot to the next one's, both sides together, among those that lie at least ten minutes before the end of the hour. A larger loss in the last ten minutes can't be followed in time and is passed over |
| "How much was back" | (Depth ten minutes later − depth after the loss) ÷ loss. Above 1 is more than before, below 0 is still less. At least 54 of the 60 snapshots |
| Entry | The hourly bar's opening price at the full hour. An hour without a trade gives no outcome |
| Cost | The dearest group, because many of the 50 trade little |
