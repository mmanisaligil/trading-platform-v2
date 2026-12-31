# Study A, who leads: what the data can answer

Counts from real data for A01 to A30 of [QUESTIONS](QUESTIONS.md), taken on 2026-12-31. How a fact goes together with what came after it was not looked at. The code is `rust/crates/map-crypto/src/leads`, the register's part [register/A.json](register/A.json).

## State of the data

Complete since 2026-12-31, 21:51: futures and spot by the second for Bitcoin and Ether, 2020-01 to 2023-12, 48 months each and no day missing. Futures by the minute, QQQ and Coinbase were complete before. **All of A01 to A30 can be asked as soon as the register is frozen.**

A study refuses to answer or count while a file is missing. Only `MAP_PARTIAL=1` lets it count what is there; never ask a question with it.

## Counts

"Dates" don't overlap. "Effect" is the smallest one that `map count` says it can see, as a share of the scatter of one date, if all dates were independent. It comes from one sample of made-up noise, and its error rests on 8 to 12 blocks of 90 days, so it is itself uncertain by about a fifth. Marks as if studies A, B and C had 52, 17 and 19 questions about money, timing and risk.

### By the minute

| Question | Span | Moments scored, by year | Dates | Least | Effect | Time | Memory |
|---|---|---|---|---|---|---|---|
| A19 | 1 min | 40,426 / 40,425 / 40,421 | 121,272 | reached | 0.028 | 71 s | 2.4 GB |
| A20 | 15 min | 35,035 / 35,033 / 35,029 | 52,549 | reached | 0.033 | 55 s | 2.2 GB |
| A21 | 1 h | 8,758 / 8,758 / 8,757 | 13,138 | reached | 0.061 | 41 s | 1.7 GB |
| A22 | 4 h | 8,758 / 8,758 / 8,754 | 5,251 | reached | 0.077 | 35 s | 1.7 GB |
| A23 | 1 day | 8,758 / 8,758 / 8,734 | 1,050 | reached | 0.175 | 49 s | 1.7 GB |
| A24 | 1 week | 8,758 / 8,758 / 8,590 | 155 | reached (100) | 0.659 | 42 s | 1.7 GB |
| A25 | 1 min | 97,596 / 97,208 / 96,539 | 145,672 | reached | 0.026 | 4 s | 0.2 GB |
| A26 | 15 min | 6,036 / 6,012 / 5,968 | 9,009 | reached | 0.053 | 1 s | 0.2 GB |
| A27 | 1 h | 1,257 / 1,252 / 1,242 | 2,250 | reached | 0.137 | 1 s | 0.2 GB |
| A28 | 1 min | – / 525,498 / 525,232 | 525,321 | reached | 0.016 | 18 s | 1.3 GB |
| A29 | 15 min | – / 35,030 / 35,012 | 35,023 | reached | 0.053 | 3 s | 0.2 GB |
| A30 | 1 h | – / 8,758 / 8,751 | 8,756 | reached | 0.074 | 1 s | 0.2 GB |

Years are 2021, 2022 and 2023. A19 to A27 learn from 2020 on, A28 to A30 from 2021 on. A25 to A27 have 753 days. For the 20 coins a moment holds up to 20 rows: 2,374,045 for A19, about 500,000 for A21 to A24. All blocks of 14, 30 and 90 days are filled. **A24 reaches its least number, but can only see an effect of two thirds of a week's scatter.** The leak check found nothing in A19 to A30.

### By the second

| Question | Span | Moments scored, by year | Dates | Least | Effect | Time |
|---|---|---|---|---|---|---|
| A01 | 10 s | 434,240 / 415,831 / 377,528 | 1,227,599 | reached | 0.006 | 50 s |
| A02 | 1 min | 525,485 / 525,520 / 525,578 | 788,293 | reached | 0.008 | 25 s |
| A03 | 15 min | 35,030 / 35,031 / 35,037 | 52,550 | reached | 0.033 | 12 s |
| A04 | 1 h | 8,758 / 8,758 / 8,759 | 13,138 | reached | 0.061 | 11 s |
| A05 | 4 h | 8,758 / 8,758 / 8,756 | 5,255 | reached | 0.077 | 13 s |
| A06 | 1 day | 8,758 / 8,758 / 8,736 | 1,051 | reached | 0.175 | 11 s |
| A07 | 1 week | 8,758 / 8,758 / 8,592 | 155 | reached (100) | 0.659 | 11 s |
| A08 | 10 s | 434,240 / 415,831 / 377,530 | 1,227,601 | reached | 0.006 | 29 s |
| A09 | 1 min | 525,485 / 525,521 / 525,578 | 788,293 | reached | 0.008 | 34 s |
| A10 | 15 min | 35,030 / 35,031 / 35,037 | 52,550 | reached | 0.033 | 23 s |
| A11 | 1 h | 8,758 / 8,758 / 8,759 | 13,138 | reached | 0.061 | 21 s |
| A12 | 4 h | 8,758 / 8,758 / 8,756 | 5,255 | reached | 0.077 | 28 s |
| A13 | 1 day | 8,758 / 8,758 / 8,736 | 1,051 | reached | 0.175 | 20 s |
| A14 | 1 week | 8,758 / 8,758 / 8,592 | 155 | reached (100) | 0.659 | 23 s |
| A15 | 10 s | 446,326 / 436,270 / 408,215 | 1,290,811 | reached | 0.006 | 87 s |
| A16 | 1 min | 524,081 / 525,528 / 525,372 | 787,495 | reached | 0.008 | 61 s |
| A17 | 15 min | 34,928 / 35,033 / 35,022 | 52,497 | reached | 0.033 | 44 s |
| A18 | 1 h | 8,661 / 8,758 / 8,754 | 13,090 | reached | 0.061 | 38 s |

All on 1,088 to 1,095 days. The blocks of 30 and 90 days are all filled; of 78 blocks of 14 days one is too thin in A01 and A08. The leak check found nothing. **A07 and A14 can only see an effect of two thirds of a week's scatter,** as A24. A05 to A07 and A12 to A14 begin every hour, so their dates are far fewer than their moments. The times were taken while the depth was being downloaded.

## What is missing inside the files

- **The first 27 days** (2020, for A28 to A30 2021) have no units, because these need nine tenths of 30 days. All of this is in learning years. In A25 to A27 it is 6.7% of 2020, in A28 to A30 7.4% of 2021.
- **The 20 coins in 2020:** their own move is unknown in 14.5% to 15.7% of the rows, 22.4% for a week. There were fewer than 20 busy coins early in the year, 6,754 coin days instead of 7,320, and most were new.
- **The 20 coins later:** unknown in 1% to 2.6% in 2021, 1.7% to 3.5% in 2022 and 3.7% to 7.3% in 2023. The most is always for a week. New coins and minutes without a trade.
- **Ten seconds:** a move needs a trade in the last second at both ends. In 2020, which is only learned from, Bitcoin's is unknown in 37% of the moments and Ether's in 57%; in 2021 to 2023 in 1% to 5% and 3% to 13%. In A15 the contract's lead over the spot market is unknown in 58% of 2020 and in 7%, 17% and 29% of the scored years. The answer to A01, A08 and A15 is therefore about busy moments.
- **No outcome:** at most 0.14% in A19 to A30, but 1.4% of 2020 in A19, where no trade came within a minute.

143 coins were among the 20 at some time. Of their days, 19.7% had at least $100 million of trading in 2020, 96.7% in 2021 and all in 2022 and 2023. So the lower cost for busy coins, 16 basis points, fits the scored years.

## Fewer decisions

Every decision at 10 seconds would be 12.6 million rows a market, and every minute of 20 coins 42 million. The judge takes about 400 bytes and 6.5 microseconds a row, so about 4 million fit.

| Questions | Kept | Scored moments, dates | Without thinning: moments, dates | Smallest effect becomes larger by |
|---|---|---|---|---|
| A01, A08, A15 | every 7th | 1,351,542, all of them dates | 9,460,799, 4,730,400 | 1.9 to 2.6 times |
| A19 | every 13th minute | 121,292, all of them dates | 1,576,799, 788,400 | 2.5 to 3.6 times |

- **The rule:** a decision is kept if its number since 1970 can be divided by 7 or 13. It was fixed before any answer and looks at nothing but the clock.
- **Why 7 and 13:** neither divides a minute, an hour or a day, so every second of the minute, minute of the hour and hour of the day is kept equally often.
- **What it costs:** the lower number is the root of the lost dates, the upper one that of the lost moments. Without thinning, an outcome ends a second or a minute after the next one begins, so the judge counts only every second one as a date of its own. Because so little overlaps, the truth lies between the two. The tool printed 0.0061 instead of 0.0031 of one scatter for A01, and 0.028 instead of 0.008 for A19.

All other questions keep every decision.

## How the words were read

QUESTIONS leaves these open, or the code had to choose.

| Word | Reading |
|---|---|
| Bitcoin, Ether, Binance | The USDT contract. A28 to A30 therefore ask whether Coinbase's dollar price leads Binance's **contract**, not its spot price. |
| Decisions | At the end of each span; every full hour for spans of 1 hour to a week, not only at midnight. The true end of each outcome goes to the judge, which counts the dates that don't overlap. |
| "Without a trade" | Both markets need a trade in the last second (10 seconds) or the last minute (all other spans) at both ends of the measured span. Else the fact is unknown. |
| Entry | The first trade from 1 or 5 seconds after the decision, or of the minute that begins at the decision. It must come within one span, and within an hour. |
| Exit | The first trade a full span after the actual entry, up to a day later. After a day without a trade the contract counts as dead, at its last price. |
| Units | The scatter of moves over the 720 full hours before the span. Nine tenths of the hours must be in the files (quiet ones count as there), and 30 moves. |
| The follower's own move | In units, like the leader's. Otherwise the leader could win only by being scaled better. |
| Volatility | One-minute moves of the last hour for spans below an hour; hourly moves of the last day for the others. |
| Volume | Logarithm of the span's dollars divided by the usual. |
| Hour of the day | Two numbers, sine and cosine. |
| QQQ | Its move and the span after the decision lie within one regular session of Alpaca's calendar. |
| Bitcoin and Ether together | Two rows for each moment, one model. |
| Leader of the 20 coins | The plain average of both moves in units. |
| The 20 coins | Chosen every midnight by the common table, without Bitcoin and Ether. |
| "From 2021" | A28 to A30 learn 2021 and score 2022, then learn 2021 and 2022 and score 2023. |
| "5 and 30 seconds later" | Later than the entry that is asked about. One minute later where there are no seconds. |

## Against the common table

A21 to A24 make their facts from the minute files, [TABLE](TABLE.md) from the hourly ones. Compared at about 650,000 to 690,000 hours of coins, facts with facts only:

- The leader's move: none is further apart than 1%.
- Volatility and volume: at most 51 and 33 rows.
- The follower's own move: 1.4% to 2.1% of the rows for the spans from an hour to a week. 94% to 96% of them are in 2020, for a week 76%; the middle ratio is 0.97 to 0.98. The likely cause is that the table carries an old price through a quiet minute and study A leaves the move out. This wasn't traced row by row.

## Described only

Each question has one description: the same entry later, and how far bid and ask lie apart in the follower's market. There are no quotes, so the second is estimated from trades. They were tested on made-up markets and **not run on real data**.

## Count again

From `rust/`. `map count` needs the coordinator's `map/register.json` with [register/A.json](register/A.json) merged into it. These counts used a temporary register with placeholders for the other studies. Until every file is there, A01 to A18 can be counted only with `MAP_PARTIAL=1`.

```
cargo run --release -p map -- count A19
cargo run --release -p map-crypto --example leads        # thinning, and the 20 coins
cargo run --release -p map-crypto --example same_facts   # against the common table
```
