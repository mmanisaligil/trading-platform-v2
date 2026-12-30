**12 ideas tested. Eight reached 500 moments. None came close to the 40% bar.**

Even the strongest idea with enough observations needed to retain 766% of its original gain.

## Results

All figures are in basis points, where 100 bp = 1%. Gains include funding payments, before trading costs. Error is one standard error, allowing for trades on the same day moving together.

The last three columns use only later costs and centered scatter. A dash means the training gain was negative.

| # | Reason in six words | Moments | Gain ± error | 2020 / 2021 / 2022 | Without best 10 | Cost | Later error | Needed keep |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | Large traders split orders across hours | 225 | 9.75 ± 18.87 | −6.7 / 47.7 / 61.2 | −23.60 | 28.96 | 22.54 | 894% |
| 2 | Small traders may overpay during rushes | 36 | 53.78 ± 33.24 | 14.4 / 99.7 / 126.5 | −34.33 | 29.96 | 33.81 | **218%** |
| 3 | Round prices attract clustered stop orders | 2,237 | 0.39 ± 3.14 | −1.7 / 3.3 / −2.3 | −3.63 | 28.30 | 3.01 | 9,277% |
| 4 | Resting orders absorb aggressive market orders | 906 | −14.39 ± 11.48 | −14.6 / 50.7 / −14.5 | −17.43 | 29.96 | 2.17 | — |
| 5 | Scheduled orders repeat at fixed hours | 17,950 | −0.84 ± 0.92 | −1.2 / −2.0 / 1.2 | −1.60 | 28.89 | 1.37 | — |
| 6 | Dealers hedge smaller coins with Bitcoin | 13,601 | −0.61 ± 0.72 | −3.0 / 0.6 / 0.1 | −1.18 | 20.00 | 0.71 | — |
| 7 | Basket orders reach quieter coins later | 222 | −28.68 ± 14.71 | −15.9 / −51.5 / 4.3 | −54.61 | 20.01 | 19.79 | — |
| 8 | Bybit sometimes learns new information first | 114 | −51.10 ± 33.13 | −102.3 / −121.3 / −23.0 | −88.61 | 26.90 | 34.68 | — |
| 9 | Promoters withdraw support when trading fades | 644 | 7.39 ± 9.74 | −2.3 / −4.0 / 16.0 | −2.50 | 28.71 | 10.79 | **766%** |
| 10 | Dealer hedges pull prices toward strikes | 23,630 | 0.40 ± 0.47 | 0.7 / 1.2 / −0.7 | 0.12 | 20.00 | 0.42 | 5,281% |
| 11 | Expiring options require less dealer hedging | 2,535 | −0.27 ± 2.80 | −2.7 / −0.5 / 2.3 | −3.33 | 20.00 | 2.58 | — |
| 12 | Dealers unwind hedges after London pricing | 1,095 | −3.63 ± 2.52 | −7.5 / 1.6 / −5.0 | −6.55 | 20.00 | 2.44 | — |

## What was traded

One version each, written down before calculation.

1. Follow three consecutive hours of one-sided trading with unusually large trades.
2. Oppose one-sided trading when trade count increases fivefold and average trade size falls at least 40%.
3. Follow aggressive buying or selling toward a round price within 0.25%.
4. Oppose aggressive orders when trading stays within five observed price increments.
5. Repeat buying or selling seen at the same hour on six of seven previous days.
6. Trade Bitcoin with buying or selling shared by two-thirds of smaller coins.
7. Follow widespread buying or selling among the busiest twenty smaller coins in members still trading quietly.
8. Trade Binance toward Bybit when Bybit's relative trading volume doubles and prices differ by at least 0.2%.
9. Short after three hours of balanced trading at five times normal volume, followed by a collapse below one-third of that pace.
10. Trade Bitcoin and Ether toward the busiest nearby Deribit option strike.
11. Oppose the larger outstanding trading volume in near-expiry calls or puts outside the current price.
12. Oppose Bitcoin buying or selling during London's 15:00–16:00 pricing window.

Hourly decisions allowed a full hour before entry. Holdings lasted one hour, except three hours for 1 and 9 and four for 11. The London trade entered five minutes after pricing.

Simultaneous trades counted once. Holdings never overlapped within a rule. Every trade used the requested market-order costs.

## Trying to break the best two

**2 — Small trades.** Just 36 moments on 34 days. Removing April 2021 cuts the gain from 53.8 to 31.7 bp. Removing contracts that died before 2023 leaves 35.9 bp. Removing ten winners makes it negative.

**9 — Trading dries up.** Its 644 moments cover 426 days. Removing contracts that died before 2023 turns 7.4 bp into **−1.4 bp**. Both earlier years lost money.

I independently rebuilt all 814 individual trades behind these two results. Every result matched. Neither required knowing a future price or delisting.

Minute prices allowed a two-minute execution delay check on only 11 and 108 complete moments respectively. Both improved slightly there, but that selected sample cannot establish achievable prices throughout.

**Data limitation.** `Panel.load()` ends on August 31, 2026. September 1–3 were unavailable. Later measurements therefore cover January 2025 through August 2026. No later rule returns or directional results were calculated. No files changed.

**NOTHING CLEARS THE BAR.**