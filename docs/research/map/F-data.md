# Study F, inflation surprises: what the data can answer

Counts from real data, taken on 2026-12-31. How a fact goes together with what came after it was not looked at. The code is `rust/crates/map-crypto/src/macro_surprises.rs`, the register's part [register/F.json](register/F.json). Again: `RAYON_NUM_THREADS=2 cargo run -r -p map-crypto --example books_depth_macro -- F01 F02 F03`, from `rust/`.

| Question | Releases by year, 2020 to 2023 | Dates | Needed | |
|---|---|---:|---:|---|
| F01 | 12, 12, 12, 12 | **48** | 40 | Reached |
| F02 | 2, 4, 0, 8 | **14** | 30 | **Can't be reached** |
| F03 | learned, 12, 12, 12 | **36** | 30 | Reached |

All 48 releases have a forecast for the same month from before the release, a first published figure and both coins' prices.

## F02 can't be answered as it is worded

"When the first five minutes were small": 40 releases are left after the first eight, and small against earlier releases were 14 of them. Even half would only be 20. Two ways out, both before the register is frozen:

- **Compare them with the others.** The same bet counts for the small ones and against the others. All 40 are dates. It is built and tested (`Others::Compared`, one word in `F02_READS`), but asks something else: whether small first minutes are followed by MORE than large ones. It would also say yes when large ones come back and small ones do nothing.
- **Ask for fewer dates.** With 14 the judge has only 12 filled blocks of 14 days, so only a very large effect could be seen.

If neither is chosen, it stays in the count without an answer.

## F03 is learned from little

The surprise's weight rests on 12, 24 and 36 releases, one of them (January 2020) without the volatility of a month. On made-up releases a surprise of one scatter that made the day 1.8 times as wild reached p = 2%; the family needs 0.04%. So only a very large effect can become a finding. F01 sees 0.94 of the scatter of four hours.

## How the words were read

| Left open | Read as |
|---|---|
| Inflation | The headline consumer price index (`cpi`), change from the month before, seasonally adjusted. Not the core figure |
| "Above" | Any difference, however small: F01 bets the same on every surprise |
| "Together" | The average of both coins' results; one release is one date |
| F01 compared with what? | With nothing. The direction alternates with the surprise, so a general rise doesn't count for it |
| "Small for the size of the surprise" | The average move of both coins in the first five minutes, without its sign, for each percentage point of surprise, below the middle of all earlier releases |
| "The rest of the day" | From five minutes after the release to midnight UTC, not 24 hours. That is an hour longer in summer, so the volatility is measured for an hour, from moves of one minute |
| The base of F03 | The usual forecast (volatility of a day, a week, a month at the last full hour), and whether it is a release day. So the size of the surprise can't win by only marking the day |
| Learning in F03 | The judge needs 200 rows and 60 days, which 12 releases a year can't give. So all other weekdays of 2020, at 8:35 in New York, are learned from too, with no surprise. From 2021 on only releases have rows, so nothing else is ever scored |

## Leak checks

None found. For finished points the judge's check compares moments and keys only, not the side of the bet, so a side chosen with a later figure would pass it. Here the side is part of the key. And its ten cuts mostly fall on F03's ordinary days, so the count also cuts at each of the 48 releases (`near::leaks_at`).

## Described, not run

`F-positioning` (crowded longs at the last full hour before the release; long minus short contracts of leveraged funds at the CME over all open ones, from the newest report that was out) and `F-duration` (minutes until both coins together are back at their price before the release, a day at most, against the middle of earlier releases). Tested on made-up markets only.
