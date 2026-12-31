# C01, C02, C15, E01 to E06, G01, G02 and G04: what the data hold

2026-12-31. **Only counts. No outcome was printed or read, and none stands here.** The tables come from `cargo run -r -p map-crypto --example event_counts -- <ID>` (in `rust/`) and from `map count` with the register part [events](register/events.json). The definitions are at the top of `rust/crates/map-crypto/src/events/` and in its files.

## Answer

- **Only G04 can't reach its least number:** 14 dates, 20 needed. All others can.
- **G02 reaches it easily since all depth is there:** 550 of 100, with the same distance of the comparisons as elsewhere. With five contracts it had 103 and needed twice the distance. That exception was taken back on 2026-12-31, from counts alone, before anything was frozen.
- **E02, E03 and E04 are decided at every full hour,** not at midnight, by a decision of the coordinating session on 2026-12-31, from counts alone. At midnight they had 193, 137 and 197 of 200 dates.
- **The leak check is silent** in all twelve, but it doesn't see everything. For events it covers only which ones are chosen, and for E06 it would miss a position that knows the next hour, because it compares a gain only once it is over. Tests of our own cover both on made-up markets: they change the raw prices after a moment, build everything again and compare events, equal moves and positions (`tests/events/main.rs`).
- **Each takes 3 to 11 seconds with its leak check,** on two or three threads, and one that was measured needed 0.8 GB of memory. All read the same table of facts.

| Question | Least | Dates that don't overlap | Events | Days | Smallest effect it can see, in scatters of one date |
|---|--:|--:|--:|--:|--:|
| C01 | 200 | 3,945 | 11,255 | 1,084 | 0.076 |
| C02 | 200 | 1,547 | 2,409 | 861 | 0.125 |
| C15 (short) | 20 days | 377 | 1,477 | 39 | 0.275 |
| E01 | 200 | 1,464 | 4,290 | 569 | 0.122 |
| E02 | 200 | 416 | 1,641 | 503 | 0.395 |
| E03 | 200 | 299 | 782 | 353 | 0.336 |
| E04 (short) | 200 | 248 | 542 | 306 | 0.324 |
| E05 | 200 | 426 | 2,788 | 322 | 0.255 |
| E06 | 200 | 3,193 | 3,193 | 705 | 0.089 |
| G01 (short) | 200 | 711 | 1,575 | 408 | 0.173 |
| G02 (short) | 100 | 550 | 937 | 191 | 0.399, in the full register |
| **G04** | 20 | **14** | 29 | 15 | – |

The last column holds for a register with these twelve questions alone, and only if all dates were independent. In the full register the smallest visible effect grows, and for events it grows by another quarter (see the judge's error below).

## Events by year

Events that are judged. 2020 only gives comparisons, except in C15 (from June on).

| Question | 2020 | 2021 | 2022 | 2023 |
|---|--:|--:|--:|--:|
| C01 | – | 3,711 | 3,807 | 3,737 |
| C02 | – | 900 | 825 | 684 |
| C15 | 189 | 365 | 589 | 334 |
| E01 | – | 1,101 | 1,609 | 1,580 |
| E02 | – | 451 | 612 | 578 |
| E03 | – | 176 | 279 | 327 |
| E04 | – | – | 169 | 373 |
| E05 | – | 701 | 1,096 | 991 |
| E06, hours | – | 772 | 1,237 | 1,184 |
| G01 | – | – | 545 | 1,030 |
| G02 | – | – | – | 937 |
| G04 | 0 | 1 | 3 | 25 |

They come from 36,462 large moves within an hour and 48,678 full hours with a large move within a day, of which 27,102 (span of 4 hours) and 5,475 (span of a day) are left once each coin waits for the span of the move before.

### What is missing, and why

- **G04 can't be answered.** The 29 known changes fall on 15 moments, 11 of them in 2023. Nothing that could be downloaded for these years adds any.
- **C15: 39 scored days** of the 48 free ones; four at the start of each part only serve as comparison, and 2020-01-01 is missing. The last hour of a free day is left out, because it is decided on after the day.
- **E06: 354 hours lack a fresh price of UUP** in the measured hour, most of them in 2020 and 2021; the last hour of a session has no next one. 2021 lost another 247 hours, because shares and unit need enough hours before. Ether's minutes aren't needed: at full hours the hourly bars hold the same prices.
- **E04 and G01** have no open interest before December 2021, except Bitcoin's, which has no rest.
- **At most 7 events a question are left out at the end of 2023,** because their outcome ends after the map's years. E01 loses 5 more in 2022, E02 and E03 one, without a price or a share. One contract stopped trading within the span: it left at its last price.

## Equal moves: how far away

**The rule,** the same as E07's: an equal move may differ from its event by half a unit in size or a quarter of the event's size, whichever is more, by one unit in volatility and by one in Bitcoin's move. Fewer than five such moves: the event is left out. Two exceptions, decided from counts alone:

- **E03: twice the distance.** With the usual one it kept 176 of 200 dates, with twice the distance 299. G02 had the same exception until all depth was there; with the usual distance it now has 550 dates, with twice as much 611.
- **E05: no limit for Bitcoin's move.** When five coins fall together, Bitcoin nearly always falls too, so a limit there would take the question away. Its events have Bitcoin 1.5 units lower than their equals. **A difference found there may be Bitcoin's.**

**What it costs, and what it buys:**

| Question | Events before | Too far away | Near, but used up or too old | Left | Dates (before) | Average distance (before) | Larger than their equals by, units (before) | Bitcoin's move apart (before) |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| C01 | 14,682 | 956 | 2,470 | 11,256 | 3,945 (4,209) | 0.52 (1.01) | 0.08 (0.30) | 0.00 (−0.13) |
| C02 | 2,725 | 73 | 242 | 2,410 | 1,547 (1,636) | 0.41 (0.61) | 0.03 (0.08) | −0.01 (0.01) |
| C15 | 1,756 | 278 | 1 | 1,477 | 377 (407) | 0.29 (0.60) | 0.06 (0.25) | −0.02 (−0.18) |
| E03 | 1,076 | 110 | 183 | 783 | 299 (331) | 0.98 (1.70) | 0.13 (0.39) | −0.10 (−0.51) |
| E04 | 733 | 45 | 144 | 544 | 248 (286) | 0.52 (0.89) | 0.05 (0.23) | 0.07 (0.15) |
| E05 | 2,991 | 70 | 126 | 2,795 | 426 (428) | 1.76 (2.03) | 0.17 (0.57) | **−1.48** (−1.47) |
| G01 | 2,270 | 311 | 378 | 1,581 | 711 (782) | 0.52 (1.30) | 0.07 (0.30) | −0.04 (−0.12) |
| G02 | 1,420 | 436 | 42 | 942 | 550 (643) | 0.47 (1.51) | 0.04 (0.36) | −0.02 (−0.01) |

"Before" is with the limit on use and without a limit on distance.

## Equal moves: how often one is used

**The rule.** One move serves as a comparison at 20 moments at most, all within 90 days after it. C15's free days lie a month apart, so there it is 5 moments and no age.

**Why.** Where events are more frequent than comparisons, many events share the same few. Their errors then go together, over longer times than the judge's blocks of 90 days, and his error comes out a third too small. 100 made-up histories a line, without any effect (`examples/shared_equals.rs`):

| Made-up world | Limit | p ≤ 5% | True error ÷ stated | Average, in true errors | Events larger by, units |
|---|---|--:|--:|--:|--:|
| two thirds are events | no limit | 17.0% | 1.43 | +0.2 | 0.02 |
| two thirds are events | 180 days, 20 moments | 7.0% | 1.07 | +0.2 | 0.05 |
| two thirds are events | 90 days, 20 moments | 9.0% | 1.10 | +0.2 | 0.07 |
| two thirds, slow change | no limit | 9.0% | 1.45 | -0.0 | 0.02 |
| two thirds, slow change | 180 days, 20 moments | 1.0% | 0.61 | +0.0 | 0.05 |
| two thirds, slow change | 90 days, 20 moments | 1.0% | 0.74 | +0.1 | 0.07 |
| a tenth are events | no limit | 4.0% | 0.99 | -0.1 | 0.01 |
| a tenth are events | 180 days, 20 moments | 3.0% | 0.96 | -0.2 | 0.03 |
| a tenth are events | 90 days, 20 moments | 5.0% | 0.96 | -0.1 | 0.04 |
| a tenth, slow change | no limit | 9.0% | 1.35 | -0.1 | 0.01 |
| a tenth, slow change | 180 days, 20 moments | 2.0% | 0.77 | -0.2 | 0.03 |
| a tenth, slow change | 90 days, 20 moments | 3.0% | 0.84 | -0.2 | 0.04 |
| a third, few moves | no limit | 3.0% | 1.02 | +0.0 | 0.05 |
| a third, few moves | 180 days, 20 moments | 3.0% | 0.89 | +0.0 | 0.10 |
| a third, few moves | 90 days, 20 moments | 3.0% | 0.86 | +0.0 | 0.13 |
| a third, few, slow change | no limit | 4.0% | 1.05 | +0.0 | 0.05 |
| a third, few, slow change | 180 days, 20 moments | 1.0% | 0.79 | +0.0 | 0.10 |
| a third, few, slow change | 90 days, 20 moments | 1.0% | 0.79 | +0.0 | 0.13 |
| two thirds, few moves | no limit | 13.0% | 1.52 | -0.0 | 0.09 |
| two thirds, few moves | 180 days, 20 moments | 5.0% | 1.09 | -0.0 | 0.16 |
| two thirds, few moves | 90 days, 20 moments | 6.0% | 1.06 | -0.0 | 0.17 |
| two thirds, few, slow change | no limit | 10.0% | 1.39 | -0.0 | 0.09 |
| two thirds, few, slow change | 180 days, 20 moments | 4.0% | 0.96 | -0.0 | 0.16 |
| two thirds, few, slow change | 90 days, 20 moments | 3.0% | 0.99 | -0.1 | 0.17 |
| two thirds, size matters | no limit | 22.0% | 1.43 | +0.3 | 0.05 |
| two thirds, size matters | 180 days, 20 moments | 10.0% | 1.05 | +0.4 | 0.10 |
| two thirds, size matters | 90 days, 20 moments | 16.0% | 1.08 | +0.5 | 0.14 |
| two thirds, few, size matters | no limit | 13.0% | 1.47 | +0.1 | 0.18 |
| two thirds, few, size matters | 180 days, 20 moments | 10.0% | 1.09 | +0.2 | 0.32 |
| two thirds, few, size matters | 90 days, 20 moments | 11.0% | 1.07 | +0.2 | 0.39 |

100 histories are few: 5% can come out as 2 to 10%. What holds in every world with frequent events is the step from no limit to an age. **"Size matters"** shows what no limit cures: when larger moves go on further and events are larger than their equals, up to half an error of wrong effect is left. That is why there is a limit on distance too, which this simulation doesn't have.

**90 or 180 days?** The simulation can't tell them apart for certain; where the size of a move matters, 90 days even looks worse (16 against 10%), because the comparisons fit less well. The studies' own code decides, on 120 made-up markets that last as long as the real one (measured before there was a limit on distance, with E03 decided at midnight):

| Question | Age | One market is off by, bp | The judge says | p ≤ 5% |
|---|---|--:|--:|--:|
| C01 | 90 days | 5.8 | 5.0 | 6 of 120 |
| C01 | 180 days | 5.9 | 4.8 | 6 of 120 |
| C01 | 365 days | 5.9 | 4.6 | 9 of 120 |
| E03 | 90 days | 61.7 | 54.0 | 6 of 120 |
| E03 | 180 days | 62.1 | 48.3 | 10 of 120 |
| E03 | 365 days | 66.1 | 44.2 | 15 of 120 |

A longer age makes nothing more exact, it only makes the judge too sure. So it is 90 days. The price: comparisons fit worse.

**How often it bites,** on the real moves:

| Question | Events that got other equals than without the limit | A move used, on average | At most (without the limit) | Average distance (without) |
|---|--:|--:|--:|--:|
| C01 | 11,148 of 11,256 | 7.3 | 20 (59) | 0.52 (0.32) |
| C02 | 2,393 of 2,410 | 1.4 | 6 (8) | 0.41 (0.25) |
| C15 | 118 of 1,477 | 1.6 | 5 (10) | 0.29 (0.29) |
| E03 | 775 of 783 | 6.6 | 20 (38) | 0.98 (0.60) |
| E04 | 542 of 544 | 5.3 | 20 (22) | 0.52 (0.36) |
| E05 | 2,781 of 2,795 | 3.6 | 20 (101) | 1.76 (1.37) |
| G01 | 1,568 of 1,581 | 3.2 | 15 (15) | 0.52 (0.38) |
| G02 | 647 of 942 | 3.1 | 16 (24) | 0.47 (0.42) |

## Is the judge's error the true one?

120 made-up markets for each question, nothing planted (`cargo test -p map-crypto --test events many_ -- --ignored --nocapture`). They last until the end of 2023, as the real one does, with 14 coins beside Bitcoin and Ether. bp; E06 in bp of a position.

| Question | Average ± | One market is off by | The judge says | p ≤ 5% |
|---|--:|--:|--:|--:|
| C01 | 0.4 ± 0.5 | 6.0 | 5.3 | 3 of 120 |
| C02 | 0.5 ± 0.6 | 6.5 | 5.2 | 12 of 120 |
| C15 | 0.3 ± 0.8 | 8.4 | 7.1 | 11 of 120 |
| E01 | 0.6 ± 0.3 | 3.7 | 4.5 | 2 of 120 |
| E02 | 3.9 ± 1.8 | 19.9 | 23.6 | 3 of 120 |
| E03 | 6.1 ± 5.1 | 55.6 | 48.2 | 12 of 120 |
| E04 | 6.6 ± 8.5 | 93.1 | 78.1 | 11 of 120 |
| E05 | -1.0 ± 0.7 | 7.4 | 6.9 | 4 of 120 |
| E06 | -0.0 ± 0.1 | 0.7 | 0.7 | 2 of 120 |
| G01 | -1.6 ± 1.1 | 11.9 | 9.8 | 5 of 120 |
| G02 | 0.1 ± 0.6 | 6.6 | 5.3 | 10 of 120 |
| G04 | -3.1 ± 1.9 | 21.2 | 20.0 | 5 of 120 |

G02's row is from twice the distance. With the usual one and the judge's larger error: 0.1 ± 0.6, one market is off by 7.0, the judge says 7.3, p ≤ 5% in 2 of 120.

**Nothing is handed out:** no average is much further than two of its errors from zero. **The judge's own error is up to a quarter too small where comparisons are shared** (C02, C15, E03, E04, G01, G02 most), and p ≤ 5% came out in 8 to 10% of the markets of C02, C15, E03, E04 and G02. **So the judge makes his error a quarter larger for every question about events** (decided 2026-12-31, built in `map-core` by the coordinating session). The table was made before that and shows the error without it; the command now shows it with it.

## How open words were read

| Words | Reading |
|---|---|
| Within a day | E01 to E04 look at the rest of the last 24 hours at every full hour. A coin counts again when its span is over |
| After a large move the coin counts again only when the span is over | All large moves of the coin, up or down, with or without the condition. Otherwise the condition would decide what counts as a new move |
| Outcome already over | Strictly before the decision. An outcome that ends at this very hour isn't used |
| Without the condition | The condition is known to be false. Not known: neither event nor equal |
| Nearest | The straight distance over the three numbers in units, within the limits above. Equal moves may be of any coin |
| The gain of the rest | The event is found by that rest. Its gain is the coin minus its shares of Bitcoin and Ether, as simple returns and without the intercept: nobody can earn that, and the fall itself is in its 60 days. With it, E02 found 29 bp more on the same 24 made-up markets without any effect (measured before and after the change; the code with it is gone) |
| C01, C02 | Gain of the coin itself, event minus its five. "Lower half" and "top 30%" are counted in the direction of the move |
| C15, a wave | Forced sales above zero, in the top 5% of all hours of busy coins on the free days of the same part so far, in an hour in which the coin fell. Equal falls are all other falling hours, not only large ones |
| E03, less than the others | The others are five equal falls with stronger spot demand. The bet is that the difference is negative |
| E05 | The large falls of the rest in such hours, against large falls in other hours. Two-sided |
| G02, normal depth | Everything above the lowest third. All of 2023 is scored; nothing is learned, so no months are set aside as in C11 |
| G04, the first | The settlement before it wasn't sooner than usual. Decided at the next full hour, against the side that paid at that settlement |
| E06 | Every full hour whose hour before and after lie inside the session. The bet is the last rest with its sign turned, in units, cut at ±1. A price older than five minutes leaves the hour out. The dollar's share isn't in the gain that costs are held against, since no contract follows it |
| Short | E04 and G01 are scored from July 2022 on, as C05. The months before only serve as comparison |
| A contract that stops trading | Leaves at its last price; known a day after the span |

## Not run

The seven descriptions of the register part (`C-candles`, `C-forced-sales`, `E05-liquidations`, `E-hedged`, `G-waves`, `G-gaps`, `G-fading`) hold results, so they were only tested on made-up markets. What they leave out of the old rules: T29 without a substitute for coins that are too young; T33 on hourly prices and only to the end of 2023, because the readers stop there; T20 without its learned choice.
