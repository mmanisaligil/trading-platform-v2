# T31 prosecution — don't lock

**The effect looks real in training. The executable profit is considerably less certain.** My estimated chance of passing all three marks is **3–4%**, even granting the proposed 2 bp cost.

I independently rebuilt the rankings and matched all 63,300 training selections. I obtained **5.96 bp gross per day**, t = 5.40, across 633 days. The 95% block-bootstrap interval is 3.77–8.13 bp. This is slightly below the figure in `tug.js`.

## 1. Look-ahead

The signals, volatility groups, $5 filter and short-sale screen use closed sessions. The overnight calculation correctly removes most corporate actions. For example, FRO's five-for-one reverse split becomes a 3.3% overnight gain instead of 417%.

Three weaknesses remain.

- `fetch-auctions.js:22` samples the universe every fifth session. A later appearance can determine whether earlier auction history exists. Restricting eligibility to stocks already observed on that year's sampled lists affected 108 selections outside the five year-opening sessions. On 628 comparable days, gross changed from 6.06 to 6.08 bp.
- The dollar-volume file filter uses an eventual $5 million threshold calculated from adjusted history. Another 238 selections had not yet crossed it. Removing them leaves 5.96 bp.
- Tickers are retrospective. META appears on 105 training trades when the actual ticker was FB. The five-bar duplicate check cannot establish historical identity. Some funds also slip through.

`held()` assumes yesterday's adjustment factor still applies when the closing auction is missing. A split or distribution can break that assumption. Eight training exits used this fallback, contributing less than 0.001 bp.

The short-sale screen also left only 49 shorts on March 17, 2020.

## 2. Are the prints manufacturing the gain?

| Training experiment | Gross bp/day | Block t |
|---|---:|---:|
| Original | 5.96 | 5.40 |
| Remove largest 1% of absolute moves | 5.93 | 6.05 |
| Price above $10 | 6.26 | 5.92 |
| Price above $20 | 5.96 | 5.96 |
| Opening auction above $100,000 | 6.71 | 5.55 |
| Exclude biotech and least-liquid quarter | 5.34 | 5.16 |
| Busiest 1,000 | 3.58 | 3.76 |

I reranked eligible stocks for the price, industry and liquidity experiments. Industry names and liquidity substitute for unavailable historical sector and capitalization classifications. Auction size is an after-the-fact diagnostic.

Only one training opening print was more than 1% outside the daily range. Using daily bars gives 6.32 bp.

**The dangerous result is the five-minute delay.** Among 17,178 matched trades, predominantly large stocks, auction entry earns 2.22 bp. Entry at 09:35 earns **−0.61 bp**. The paired deterioration is 2.83 ± 0.53 bp. This cannot establish what happens among smaller stocks.

The fetcher also takes the largest auction across exchanges without verifying that an ordinary broker routes there.

## 3. Known exposures

Regressing daily returns on the eligible-stock average, liquidity, volatility, yesterday's reversal, small-minus-large ETFs and sector ETF returns leaves **5.32 bp gross alpha**, block error 0.97 bp. Together they explain 8.9% of daily variation. Reversal contributes, but explains little of the profit.

## 4. Short availability

Shorts contribute **5.00 of the 5.96 bp**. Frequent names include HCR (210 days), SKM (155), EMBJ (153), BX (144) and AMZN (129).

I flagged the least-liquid quarter, daily volatility above 3%, a 20-session rise above 20%, or yesterday's dollar volume exceeding three times normal.

- At least one flag covers 37% of shorts and 55% of short profits.
- Two flags cover 7.7% and 16.7%, respectively. INSY and AKAO stand out.
- Excluding all flagged shorts and reweighting leaves 4.43 bp gross.

Historical easy-to-borrow lists are unavailable. Large ordinary names are plausible locates. The speculative names cannot be assumed available.

Longs against the average eligible stock earn **2.28 bp** at equal half-book weights, leaving just 0.28 bp after costs.

## 5. Costs

Whole shares rounded down using yesterday's auction close give the following training estimates.

| Account | Capital deployed | Gross bp | $0.005/share each way, bp of capital |
|---|---:|---:|---:|
| $5,000 | 49% | 4.02 | 2.72 |
| $25,000 | 89% | 5.57 | 3.53 |
| $100,000 | 97% | 5.91 | 3.68 |

The $0.35 minimum commission schedule in `round18b-grok.md` costs approximately 86, 28 and 7 bp respectively. The $5,000 account also faces US pattern-day-trading restrictions under the historical margin regime.

At $100,000, 18% of orders exceed 1% of opening auction volume. A crowded-side order can move the clearing price against itself. One adverse cent costs approximately 3.68 bp across that book. **Two bp requires genuinely free auctions and negligible impact.**

## 6. Decay and probability

Training years earned 5.66, 5.26 and 6.82 bp. No sustained weakening.

My forecast shrinks gross halfway toward the published midpoint estimate of 3.4 bp each period.

- 2019–2021: (5.96 + 3.40)/2 − 2 = **2.68 bp net**.
- 2022–2024: (4.68 + 3.40)/2 − 2 = **2.04 bp net**.

All auction years finished downloading. Using unsigned block differences, estimated errors are 1.97, 1.54 and 1.25 bp pooled. Training-calibrated critical values imply hurdles of 3.31, 4.07 and 3.80 bp. Across 500,000 simulated pairs, **3.4%** clear all three. Even unchanged training profitability gives only 29.6%.

These are forecasts. I calculated no test-period average or direction.

**Verdict — don't lock.** Establish executable auction charges, routing and short availability before spending another counted test.