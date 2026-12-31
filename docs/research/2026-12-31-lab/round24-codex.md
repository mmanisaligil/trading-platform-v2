**All four versions lost money after costs in training.** The best earned 0.43 basis points (bp) a day before costs, against a cost of 1.66 bp. The same stocks did better three weeks earlier.

## 1. Predicting the date

I used the first trading session whose close followed the SEC filing. I ignored filings within 30 days of the preceding filing when making forecasts.

The prediction was 52 weeks after the fourth-most-recent qualifying filing, provided the three intervening gaps were each 70–112 days and the prediction was 60–120 days ahead. Otherwise, I used 13 weeks after the latest filing. Holidays moved the prediction forward.

`results.json` actually starts in October 2015, as specified in `build-sec.js:69`. This limits 2016.

The following percentages cover the busiest 2,000 stocks. Errors are absolute, in trading sessions. Catch rates assume purchase ten sessions beforehand. They count any results filing while invested.

| Year | Forecasts | Exact | 1 | 2 | 3–5 | >5 | Caught −1 | −2 | −3 | −5 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|2016|5,854|33.1|12.7|7.5|19.7|26.9|22.3|16.8|13.5|8.9|
|2017|7,941|35.7|13.8|8.2|18.3|24.0|15.1|9.3|6.6|3.1|
|2018|7,913|38.1|13.2|6.2|17.8|24.7|15.8|10.2|7.7|4.0|
|2019|7,925|37.6|13.9|6.6|17.9|24.0|15.1|9.6|7.1|3.9|
|2020|7,952|29.0|11.9|7.6|20.8|30.7|14.5|9.9|7.6|4.5|
|2021|7,833|35.3|12.4|7.4|18.4|26.4|18.2|12.3|9.1|5.2|
|2022|7,917|41.6|13.9|6.3|15.6|22.5|15.3|9.5|7.2|3.8|
|2023|7,947|42.5|13.2|6.7|16.0|21.6|14.2|9.0|6.4|3.1|
|2024|7,985|36.7|13.0|6.6|20.6|23.0|12.6|7.5|5.6|3.1|

Of 69,267 forecasts, 367 lacked a subsequent observable reaction. They remain in the trading book and catch-rate denominator, excluded only from date-error percentages.

## 2. Four versions fixed before measuring returns

Buy at the open ten sessions before prediction. Sell at the close one or five sessions beforehand. Short equal dollars of SPY at identical times.

Rank by the preceding 60 sessions’ dollar volume, including subsequently dead companies. Each opening day's purchases share 1/10 or 1/6 of capital respectively. Unused money stays idle. Earlier-than-expected announcements never cancel trades.

| Version | Busiest stocks | Exit |
|---|---:|---:|
| A | 1,000 | −1 |
| B | 1,000 | −5 |
| C | 2,000 | −1 |
| D | 2,000 | −5 |

## 3. Training results, 2016–2018

Whole-book bp per trading day. All versions cover 694 sessions after the volume warm-up. Errors use overlapping circular blocks of 63 sessions.

| | Events | Gross ± error | Cost | Net | 2016 | 2017 | 2018 |
|---|---:|---:|---:|---:|---:|---:|---:|
| A |10,944|0.15 ± 1.61|0.99|−0.84|3.76|0.26|−2.71|
| B |10,961|0.43 ± 1.36|1.66|−1.23|3.41|1.12|−2.54|
| C |21,718|−0.23 ± 2.07|1.32|−1.55|4.81|−2.79|−1.54|
| D |21,744|−0.14 ± 1.62|2.21|−2.35|5.11|−1.80|−2.48|

Costs include the requested 10 or 16 bp round trip plus 1 bp for SPY.

| | Long | SPY | Without best 10 days | Caught | Without caught | 21 sessions earlier |
|---|---:|---:|---:|---:|---:|---:|
| A |3.38|3.23|−1.99|1,898|−0.13|1.89|
| B |3.16|2.73|−1.95|571|0.83|2.15|
| C |3.17|3.41|−2.78|3,759|−0.34|2.86|
| D |2.90|3.04|−2.67|1,081|0.42|1.77|

Excluding caught trades leaves their money idle. The earlier comparison uses identical stocks and weights. Every version underperformed that comparison.

## 4. Required retention

Later periods supplied only trading counts, costs and scatter with the average removed. The table uses each period’s turnover costs and the specified error multipliers.

| | 2019–21 error | Required | 2022–24 error | Required |
|---|---:|---:|---:|---:|
| A |3.12|4,064%|2.15|4,305%|
| B |3.71|1,825%|2.80|2,069%|
| C |3.70|Impossible|2.59|Impossible|
| D |3.91|Impossible|2.97|Impossible|

Negative training gains cannot clear the bar. Version B needs 8.85 bp daily in the second period, against 0.428 earned in training.

## 5. Attacking version B

- **Timing.** All forecasting inputs preceded purchase by at least 42 days. In 1,172 trades the next filing had already arrived before purchase. Keeping those trades was mandatory. SEC acceptance can follow public release, so actual exposure may be higher.
- **Dead companies.** Excluding 677 trades in tickers that disappeared by training's end leaves 0.31 bp. Treating all twelve missing exit prices as total losses gives −0.73 bp.
- **Concentration.** Removing 2016’s second quarter gives −0.28 bp. Removing Micron alone gives −0.16 bp.
- **Industry.** Removing the strongest group, software, gives −0.22 bp. Industry membership was estimated from prior price movements against 49 industry portfolios.
- **Cheap shares.** Requiring a verified preceding auction price of at least $10 leaves 0.94 bp gross and −0.62 bp net.

I independently reconciled individual trades, daily totals and block errors. No files were changed.

**NOTHING CLEARS THE BAR.**