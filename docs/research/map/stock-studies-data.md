# E07, D11 and D12: what the data hold

2026-12-31. **Only counts. No outcome was printed or read, and none stands here.** The tables come from `cargo run -r -p map-stocks -- count` (in `rust/`) and from `map count` with the register parts [E07](register/E07.json) and [D11-D12](register/D11-D12.json). The definitions are at the top of `rust/crates/map-stocks/src/results.rs` and `breadth.rs`.

## Answer

- **All three questions reach their least number**, with the data that are on disk. Nothing had to be downloaded.
- **The leak check is silent** in all three. For E07 it covers which events are chosen, not their gains.
- **Each count, with its leak check, is quick:** 21 seconds for E07, 3 for D11, 4 for D12, on three threads. The questions themselves haven't been asked, so their own time isn't measured.

| Question | Least | There are | Smallest effect it can see, in scatters of one date |
|---|--:|--:|--:|
| E07 | 200 dates | 825 dates, 7,329 events | 0.084 |
| D11 | 200 dates | 1,007 dates | 0.100 |
| D12 | 100 dates that don't overlap | 201, from 1,003 closes | 0.249 |

The last column holds for a register with these three questions alone, and only if all dates were independent. In the full register each question gets a smaller share of the false findings, so the smallest visible effect grows.

## E07: events by year

2016 and 2017 only supply equals; the score begins in 2018.

| Year | Filings of listed companies | before the opening | during a session | after a close | within 30 days of another | Mornings after results | with a rest in units | Events | Days |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 2016 | 1,576 | 806 | 97 | 673 | 95 | 1,468 | 1,167 | – | – |
| 2017 | 2,104 | 1,070 | 123 | 911 | 138 | 1,956 | 1,898 | – | – |
| 2018 | 2,075 | 1,071 | 101 | 903 | 109 | 1,955 | 1,902 | 1,826 | 205 |
| 2019 | 2,081 | 1,049 | 98 | 934 | 106 | 1,966 | 1,908 | 1,806 | 205 |
| 2020 | 2,152 | 1,041 | 84 | 1,027 | 165 | 1,985 | 1,931 | 1,872 | 208 |
| 2021 | 2,037 | 967 | 58 | 1,012 | 101 | 1,933 | 1,867 | 1,825 | 207 |

A filing during a session counts for the next one. By then a whole session has already traded on the news.

### What is missing, and why

- **Companies nobody could name: 72,405 of 797,500 places on the morning lists (9%), 189 tickers.** The forms that tie a ticker to a company are those of insiders, and most foreign companies don't file them (VALE, TSM, BABA, SHOP). A few American ones are missing too: BRK.B, FOXA, GOOGL, TT. These stocks are neither events nor equals, and the fit of the morning leaves them out.
- **Only the 550 busiest.** That is as far as the morning files go. A wider list would need far more than 500 requests, and the least number doesn't need it.
- **The first half hour lacks its first or last price** on 20 mornings after results in six years.
- **No unit yet:** a stock needs 20 rests within 30 sessions. That is why 2016 is short, and it costs about 60 mornings in each later year.
- **279 events of 2018 to 2021 have fewer than five equals.** None is lost for want of a price at the entry or the close.

### How equal the equals are

| Size of the rest, units | Events | Left out for want of equals | Equals minus event, units |
|---|--:|--:|--:|
| 0 to 1 | 2,302 | 4 | -0.00 |
| 1 to 2 | 1,837 | 5 | -0.00 |
| 2 to 3 | 1,245 | 4 | -0.01 |
| 3 to 4 | 879 | 1 | -0.03 |
| 4 to 6 | 830 | 21 | -0.18 |
| above 6 | 236 | 244 | -0.47 |

**The largest moves are where this question is weakest.** Without results, a stock hardly ever moves more than 6 units in half an hour. So half of these events drop out, and the equals of the others are a little smaller than they are. E07's answer is therefore about rests up to about 6 units.

Volatility and the market's half hour fit well: 0.08 units apart on average, without a lean to one side. The 7,329 events draw on 650,830 half hours; 24,573 serve once, 2,424 twice and 2,408 three times, which is the limit. Half of the equals are more than 351 sessions older than their event.

## D11 and D12: sessions by year

| Year | Sessions | with a list | with all facts | Stocks counted, fewest |
|---|--:|--:|--:|--:|
| 2016 | 251 | 191 | 98 | 499 |
| 2017 | 251 | 251 | 251 | 498 |
| 2018 | 251 | 251 | 251 | 499 |
| 2019 | 252 | 252 | 252 | 498 |
| 2020 | 253 | 253 | 253 | 499 |
| 2021 | 252 | 252 | 252 | 498 |

The lists begin on 2016-04-01, because they need 60 sessions of volume, and a place among 90 sessions needs as many again. So the first score, 2018, learns from 98 complete sessions of 2016 and all of 2017. The last sessions of 2021 have no outcome that ends before 2022: one for D11, five for D12.

## Described, not run

- **E07 by trading volume and by spread.** The spread is estimated from daily prices, because no quotes are on disk.
- **Strong index, weak members, 2018 to 2021.** The question names 7 days; this program finds **8**: 2018-07-24, 2018-10-17, 2020-07-31, 2020-12-28, 2021-01-25, 2021-06-14, 2021-09-29 and 2021-11-04. Strong means SPY's day is in the top third of the 30 sessions before, weak that fewer than half of the 500 rose. The definitions weren't adjusted to get 7. The earlier count's own list of 500 isn't recorded, so the difference isn't explained.
