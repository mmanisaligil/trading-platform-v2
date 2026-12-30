# T29 — The prosecution’s case

**The historical edge was real. The evidence that it remains profitable is weak.** I give T29 a **40% probability of beating Treasury bills over the next two years** on the whole account.

The most damaging finding is that funding receipts explain **94% of the profits since January 2025**.

## 1. Are the prices false?

I reproduced both supplied scripts and independently checked the 30 largest winners and 30 largest losers.

- All 60 matched minute-level entry lows, preceding closes and exit prices or last-price fallbacks. Hourly OHLC and volume reconciled. No contract-unit discontinuity explained an extreme result.
- Only 13 had corresponding spot histories. Twelve also penetrated the equivalent spot order. The other 47 lack that independent check.
- All 199 funding observations reconciled. Extraordinary payments are genuine archive records. ALPACA paid away 23.87% of entry notional during one winning trade. MYX earned 13.77% on another.
- Across all 5,185 fills, 5,182 had minute coverage. Every available entry crossed the threshold. Three December 2020 files were empty.

**One demonstrably invalid fill:** HIFI crossed at 08:54 UTC on October 3, 2025. Binance prohibited opening positions from 08:30. Removing it reduces confirmation by just 0.005 bp/day. [Exchange notice](https://www.binance.com/en/support/announcement/detail/82df1b55a0d84c288fa396d5a5cead48)

LUNA, FTT, HIFI and AIA use last-price fallbacks. Actual settlement uses an index average. Even assigning zero exit value to all four leaves confirmation at +6.44 bp/day. [Settlement rules](https://www.binance.com/en/support/faq/detail/dd60dfbf654d4055aa6b217ea6d5ddba)

## 2. Look-ahead and selection

A continuous replay requiring positive preceding-hour trades reproduced every locked fill. Resetting age after every 24-hour interruption changed none. Removing the funding eligibility condition changed 371 daily lists but increased cumulative profit by only 1.02 percentage points.

There are genuine defects:

- `not-coins.js` excludes historical coin contracts ANT, MDT and NU. Restoring them changed 36 lists and zero fills.
- GAIB has 871 funding records and no hourly price file. `fetch-archive.js:42` excludes non-ASCII contracts such as [币安人生USDT](https://www.binance.com/en/support/announcement/detail/a6aeec228c6a403da616e873011317ea). Their impact remains unknown.
- AIA’s relaunch escapes the unit-change heuristic. Its 29-hour simulated holding ended economically after 75 minutes.
- The last included day is August 29. Restoring available boundary trades and carrying continuously reduces cumulative profit by 0.92 percentage points.

I found no consequential timing leak.

## 3. Is it merely market exposure?

Returns in bp per fill, with the same exit and funding for the close-entry comparison.

| | 2020–24 | 2025–26 |
|---|---:|---:|
| Locked | +366 | +37 |
| Buy at crash-hour close, market costs | +116 | −20 |
| Ordinary five-hour return, same coins, gross | +2 | +5 |
| Fills | 3,070 | 2,115 |

The ordinary return weights coins by their actual fill counts. The resting order genuinely captured a rebound unavailable to someone waiting for the close.

## 4. The judge is fragile

Confirmation’s one-sided bootstrap results, 320,000 draws:

| Block | p |
|---|---:|
| 14 days | .00143 |
| 30 days | .00164 |
| 90 days | **.00708** |

The required mark is .00625. Quarterly-length blocks fail.

Removing seven-day windows around every hour with at least ten fills leaves confirmation at **+1.74 bp/day, p=.108**, across 840 days. Removing seven historically prominent crash weeks instead leaves +7.85.

The earlier result survives even removing all of 2021, earning +7.99 bp/day, quarterly-block p=.00010.

## 5. What the account actually faces

**October 10, 2025, 21:20 UTC.** All 50 positions filled. Simultaneous minute closes showed **−51.7%** open loss. May 19, 2021 reached −40.5%.

At twice the actual exposure, October would exhaust equity at those prices. Binance liquidates against marks, which the archive cannot reconstruct exactly. At 1×, outstanding orders also reserve margin, leaving virtually no headroom. [Margin](https://www.binance.com/en-AE/support/faq/detail/4f83b65d83654b5e933f85ef12bf769d) · [Liquidation](https://www.binance.com/en/support/faq/detail/360033525271)

Fixed-capital dollar profits, allowing for BTC/ETH quantity rounding and minimums, excluding HIFI:

| Year | $1,000 | $10,000 |
|---|---:|---:|
| 2020 | 207 | 2,077 |
| 2021 | 1,127 | 11,369 |
| 2022 | 57 | 572 |
| 2023 | 338 | 3,395 |
| 2024 | 502 | 5,051 |
| 2025 | 100 | 1,015 |
| 2026 through August | 53 | 526 |

Other historical lot filters remain unverified. A $20 slot cannot accommodate BTC and generally cannot accommodate ETH after rounding. [Trading rules](https://www.binance.com/en-BH/futures/trading-parameters)

## 6. The break

Scanning monthly break dates and permuting three-month blocks gives **January 2025 as the strongest per-fill break, p=.010**. The corresponding whole-account break is inconclusive after searching dates.

The explanation is changing opportunities:

- Hours filling five or more coins supplied 77% of earlier fills versus 13% recently. Their contribution collapsed from 11.05 to 1.14 bp/day.
- Recent net earnings are 2.56 bp/day, including 2.42 from funding. Without funding, **+0.14**. In 2026 alone, price returns after costs lost 3.93% of capital.
- Just 396 shallow penetrations contributed +5.49 bp/day. The remaining 1,719 fills lost 2.93.

Funding uses trade opens instead of marks, and settlement timing can vary by 15 seconds. [Binance funding rules](https://www.binance.com/en-TR/support/faq/detail/360033525031)

## Verdict and single decisive test

**2020–24 passes my historical credibility test.** The overlapping AlgoLab evidence prevents calling it independent discovery.

My 40% forecast assumes 4% annual bills. Resampling recent 90-day blocks with a six-month recency half-life gives approximately 63% success unchanged, 39% with funding receipts halved. I favor the latter given the changing opportunity mix.

**Preregister January 2027–December 2028 forward execution**, unchanged parameters, $10,000 reference capital, exchange-valid shadow orders, recorded queue penetration, executable exits, actual funding and margin restrictions. Include rejected orders and idle cash. One endpoint only: terminal whole-account wealth exceeding rolling 13-week Treasury bills. No interim changes or early declaration of victory.

Repository untouched.