# C01, C02, C15, E01 to E06, G01, G02 and G04: what the data hold

2026-12-31. **Only counts. No outcome was printed or read, and none stands here.** The tables come from `cargo run -r -p map-crypto --example event_counts -- <ID>` (in `rust/`) and from `map count` with the register part [events](register/events.json). The definitions are at the top of `rust/crates/map-crypto/src/events/` and in its files.

## Answer

- **Four questions can't reach their least number:** E02, E03 and E04, read at midnight, and G04. All others can.
- **E02 and E04 miss it by a hair.** Decided at every full hour instead of at midnight, E02 to E04 have enough dates. QUESTIONS.md says midnight for daily questions, so that is how they are built; the other reading is one word in the program (`When` in `asked.rs`), and has to be chosen before the freeze.
- **The leak check is silent** in all twelve, but it doesn't see everything. For events it covers only which ones are chosen, and for E06 it would miss a position that knows the next hour, because it compares a gain only once it is over. Tests of our own cover both on made-up markets: they change the raw prices after a moment, build everything again and compare events, equal moves and positions (`tests/events/main.rs`).
- **Each takes 3 to 11 seconds with its leak check,** on two or three threads, and G02 needed 0.8 GB of memory. All read the same table of facts.

| Question | Least | Dates that don't overlap | Events | Days | Smallest effect it can see, in scatters of one date |
|---|--:|--:|--:|--:|--:|
| C01 | 200 | 4,209 | 14,676 | 1,086 | 0.068 |
| C02 | 200 | 1,636 | 2,724 | 872 | 0.157 |
| C15 (short) | 20 days | 407 | 1,756 | 39 | 0.291 |
| E01 | 200 | 1,464 | 4,290 | 569 | 0.122 |
| **E02** | 200 | **193** (every hour: 416) | 520 | 194 | – |
| **E03** | 200 | **137** (every hour: 331) | 321 | 137 | – |
| **E04** (short) | 200 | **197** (every hour: 286) | 300 | 197 | – |
| E05 | 200 | 428 | 2,984 | 324 | 0.318 |
| E06 | 200 | 3,193 | 3,193 | 705 | 0.089 |
| G01 (short) | 200 | 782 | 2,263 | 424 | 0.158 |
| G02 (short) | 100 | 134 | 157 | 76 | 0.495 |
| **G04** | 20 | **14** | 29 | 15 | – |

The last column holds for a register with these twelve questions alone, and only if all dates were independent. In the full register the smallest visible effect grows.

## Events by year

| Question | 2020 | 2021 | 2022 | 2023 |
|---|--:|--:|--:|--:|
| C01 | 2,449, not scored | 4,446 | 5,089 | 5,141 |
| C02 | 432, not scored | 977 | 954 | 793 |
| C15 | 294 of 377 | 430 of 607 | 647 | 385 |
| E01 | 687, not scored | 1,101 | 1,609 | 1,580 |
| E02 | 68, not scored | 111 | 192 | 217 |
| E03 | 48, not scored | 42 of 71 | 128 | 151 |
| E04 | – | 7, not scored | 78 of 188 | 222 |
| E05 | 525, not scored | 770 | 1,165 | 1,049 |
| E06, hours | – | 772 | 1,237 | 1,184 |
| G01 | – | 3, not scored | 729 of 1,306 | 1,534 |
| G02 | – | – | – | 157 of 182 |
| G04 | 0 | 1 | 3 | 25 |

They come from 36,462 large moves within an hour (27,102 after the span of the one before is over) and 2,089 within a day, seen at midnight.

### What is missing, and why

- **G02: depth is there for five contracts so far** (Bitcoin, Ether, SOL, DOGE, 1000SHIB; Bitcoin has no rest). The rest is being downloaded. 134 dates are enough already, but they hang on four coins, and 25 events find fewer than five equal moves. **Count again when the download is done.**
- **G04 can't be answered.** The 29 known changes fall on 15 moments, 11 of them in 2023. Nothing that could be downloaded for these years adds any.
- **C15: 39 scored days** of the 48 free ones; four at the start of each part only serve as comparison, and 2020-01-01 is missing. The last hour of a free day is left out, because it is decided on after the day.
- **E06: 354 hours lack a fresh price of UUP** in the measured hour, most of them in 2020 and 2021; the last hour of a session has no next one. 2021 lost another 247 hours, because shares and unit need enough hours before. Ether's minutes aren't needed: at full hours the hourly bars hold the same prices.
- **E04 and G01** have no open interest before December 2021, except Bitcoin's, which has no rest.
- **At most 7 events a question are left out at the end of 2023,** because their outcome ends after the map's years. E01 loses 5 more in 2022 and E02 and E03 one, without a price or a share. One contract stopped trading within the span: it left at its last price.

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

100 histories are few: 5% can come out as 2 to 10%. What holds in every world with frequent events is the step from no limit to an age. **"Size matters"** shows what no limit cures: when larger moves go on further and events are larger than their equals, up to half an error of wrong effect is left. So the table below belongs beside every answer.

**90 or 180 days?** The simulation can't tell them apart for certain; where the size of a move matters, 90 days even looks worse (16 against 10%), because the comparisons fit less well. The studies' own code decides, on 120 made-up markets that last as long as the real one:

| Question | Age | One market is off by, bp | The judge says | p ≤ 5% |
|---|---|--:|--:|--:|
| C01 | 90 days | 5.8 | 5.0 | 6 of 120 |
| C01 | 180 days | 5.9 | 4.8 | 6 of 120 |
| C01 | 365 days | 5.9 | 4.6 | 9 of 120 |
| E03 | 90 days | 61.7 | 54.0 | 6 of 120 |
| E03 | 180 days | 62.1 | 48.3 | 10 of 120 |
| E03 | 365 days | 66.1 | 44.2 | 15 of 120 |

A longer age makes nothing more exact, it only makes the judge too sure. So it is 90 days. The price: comparisons fit worse, and events end up somewhat larger than their equals.

**How often it bites,** on the real moves:

| Question | Events that got other equals than without the limit | A move used, on average | At most (without the limit) | Average distance (without) | Events larger than their equals by, units (without) | Bitcoin's move apart, units |
|---|--:|--:|--:|--:|--:|--:|
| C01 | 14,561 of 14,682 | 8.1 | 20 (65) | 1.01 (0.49) | 0.30 (0.11) | −0.13 |
| C02 | 2,703 of 2,725 | 1.4 | 9 (8) | 0.61 (0.31) | 0.08 (0.03) | 0.01 |
| C15 | 275 of 1,756 | 1.7 | 5 (19) | 0.60 (0.59) | 0.25 (0.23) | −0.18 |
| E03 | 322 of 322 | 5.2 | 16 (32) | 2.83 (1.84) | 0.94 (0.73) | −0.68 |
| E04 | 300 of 302 | 4.6 | 20 (17) | 1.58 (0.88) | 0.54 (0.22) | 0.29 |
| E05 | 2,976 of 2,991 | 3.6 | 20 (91) | 2.03 (1.45) | 0.57 (0.39) | **−1.47** |
| G01 | 2,221 of 2,270 | 3.4 | 19 (15) | 1.30 (0.73) | 0.30 (0.14) | −0.12 |
| G02 | 106 of 157 | 4.4 | 14 (20) | 2.70 (2.43) | 0.82 (0.86) | 0.30 |

Only E03 loses events by it: 30 of 352 keep fewer than five.

**Read E03, E05 and G02 with care.** Their equal moves aren't very equal, with or without the limit. In E05 that can't be helped: when five coins fall together, Bitcoin falls too, by 1.5 units more than in the hours it is compared with. A difference found there may be Bitcoin's. E03's falls with weak spot demand are 0.9 units larger than the others.

## Is the judge's error the true one?

120 made-up markets for each question, nothing planted (`cargo test -p map-crypto --test events many_ -- --ignored --nocapture`). They last until the end of 2023, as the real one does, with 14 coins beside Bitcoin and Ether. bp; E06 in bp of a position.

| Question | Average ± | One market is off by | The judge says | p ≤ 5% |
|---|--:|--:|--:|--:|
| C01 | 0.1 ± 0.5 | 5.8 | 5.0 | 6 of 120 |
| C02 | 0.4 ± 0.6 | 6.1 | 4.9 | 8 of 120 |
| C15 | 0.5 ± 0.7 | 8.2 | 6.8 | 11 of 120 |
| E01 | 0.6 ± 0.3 | 3.7 | 4.5 | 2 of 120 |
| E02 | 5.2 ± 2.7 | 29.1 | 29.0 | 8 of 120 |
| E03 | 0.5 ± 5.6 | 61.7 | 54.0 | 6 of 120 |
| E04 | 3.5 ± 7.7 | 84.1 | 70.2 | 8 of 120 |
| E05 | -1.1 ± 0.7 | 7.5 | 6.8 | 5 of 120 |
| E06 | -0.0 ± 0.1 | 0.7 | 0.7 | 2 of 120 |
| G01 | -2.2 ± 1.0 | 11.5 | 9.2 | 4 of 120 |
| G02 | 0.1 ± 0.6 | 6.5 | 5.3 | 10 of 120 |
| G04 | -3.1 ± 1.9 | 21.2 | 20.0 | 5 of 120 |

**Nothing is handed out:** no average is further than about two of its errors from zero. **The judge's error is up to a quarter too small where comparisons are shared** (C02, C15, E04, G01, G02 most), and 5% came out as 5 to 9% there. A p just under the bar of one of these is worth a little less than it looks.

## How open words were read

| Words | Reading |
|---|---|
| Daily questions: at midnight | E02, E03, E04. E01 asks about 4 hours, so it is decided at every full hour, on the rest of the last 24 |
| After a large move the coin counts again only when the span is over | All large moves of the coin, up or down, with or without the condition. Otherwise the condition would decide what counts as a new move |
| Outcome already over | Strictly before the decision. An outcome that ends at this very hour isn't used |
| Without the condition | The condition is known to be false. Not known: neither event nor equal |
| Nearest | The straight distance over the three numbers in units. Equal moves may be of any coin |
| The gain of the rest | **Not the words of QUESTIONS.md, which define a rest as logarithmic and minus an intercept.** The event is found by that rest. Its gain is the coin minus its shares of Bitcoin and Ether, as simple returns and without the intercept: nobody can earn that, and the fall itself is in its 60 days. With it, E02 found 29 bp more on the same 24 made-up markets without any effect (measured before and after the change; the code with it is gone). To be decided before the freeze |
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
