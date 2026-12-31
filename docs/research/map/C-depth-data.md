# C11 and C12, depth: what the data can answer

Counts from real data, taken on 2026-12-31. How a fact goes together with what came after it was not looked at. The code is `rust/crates/map-crypto/src/depth.rs`, the register's part [register/C-depth.json](register/C-depth.json). Again: `RAYON_NUM_THREADS=2 cargo run -r -p map-crypto --example books_depth_macro -- C11 C12`, from `rust/`.

## Counts

All 163 coins that were among the 50 busy ones at some time in 2023 have a file since 2026-12-31, 23:18. **Both can be asked as soon as the register is frozen.**

| | C11 | C12 | Needed |
|---|---:|---:|---:|
| Scored hours, July to December | 4,403 | 4,405 | |
| Scored days | **184** | **184** | 150 |
| Rows scored, every coin counted | 208,093 | 208,210 | |
| Smallest effect it can see, in scatters of one date | 0.078 | 0.078 | |

- **At most promising:** 184 days are 13 blocks of 14 days, too few for blocks of 30 or 90 days, and there is one year only.
- Learning begins about 28 January, because the usual depth needs 27 of the 30 days before. In February the archive has a gap of 70 hours.
- Of the 438,000 rows of 2023 the usual depth is unknown in 24%, most of it in the learning half; of the scored half 5.5% of the rows are left out.
- **An empty level counts as missing here.** The common table (`facts::disk::deepen`) does the same since 2026-12-31.
- No leak was found. They take 14 and 11 seconds.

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
