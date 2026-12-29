# Cheap-market effects: evidence, rules, and what to test

The only rule here with a published net Sharpe above 1.2 is the SPY noise-band breakout. That 1.33 covers May 2007–April 2024, so 2016–2024 sits inside the design sample.
The two older last-half-hour rules were real in their own samples. After publication, the first-half-hour rule looks gone. I found no peer-reviewed 2022–2024 net Sharpe for the rest-of-day rule.
Month-end TLT, overnight holding, and cross-asset trend each have a payer. None has a published 2022–2024 net Sharpe near 1.2.
I rank the frozen noise-band rule first. My chance that it clears Sharpe 1.2 on both 2016–2021 and 2022–2024 is about 30%.
Do not test tuned noise-band variants, gamma filters, or same-index pairs. Those are fitted, or they need quotes and options data this setup does not have.

Assumption: base cost is 2 bp per round trip, the middle of the 1–3 bp range, with 3 bp as a stress. Sharpe uses daily returns and a 252-day year. I read extracts of the papers and of later notes. Where I only saw a summary, I say so. Figures marked “calculated” are mine.

## 1. Intraday momentum in index funds

### First half hour predicts the last half hour

Gao, Han, Li and Zhou, *Journal of Financial Economics*, 2018. SPY trades from TAQ, 1 February 1993–31 December 2013. The first return runs from the prior 16:00 close to 10:00, so it includes the overnight move. The last return runs from 15:30 to 16:00.

What they measured: the slope of the last half hour on the first is 6.94, with R² of 1.6%. In the crisis window, December 2007–June 2009, R² is 4.1%. Outside it, R² is 0.8%. Table 15 splits the predictor. For SPY, the overnight piece has slope 7.78 (t = 4.66). The 9:30–10:00 piece has slope 2.36 (t = 0.63). The paper says the prediction comes largely from the overnight return.

The timing rule buys SPY at 15:30 if the first return is positive, shorts if it is not, and exits at 16:00. Gross, 1993–2013: 6.67% a year, volatility 6.19%, Sharpe 1.08. Always-long in that half hour has Sharpe −0.18. Buy-and-hold has Sharpe 0.29. After the 15:30 spread, from July 2001, the working-paper table reports 4.46% and volatility 6.10%. I calculate a Sharpe of about 0.73 from those two numbers. The close is charged no spread. After 2005 the same note reports 6.52% net versus 7.96% gross, and a spread near 1.2 bp. I did not see a 2016–2024 Sharpe in the paper. The sample ends in 2013.

Rosa, *Journal of Futures Markets*, 2022, tests the overnight return as the predictor of the last half hour on E-mini S&P futures, September 1997–December 2020. The abstract says predictability disappears out of sample. A high-predictability state shows up mainly in March–December 2020. I did not see the paywalled Sharpe tables.

Later checks, all secondary, and I saw excerpts only. One note on SPY 1-minute bars, August 2000–December 2019, reports slope 0.053 in 2000–2007 (t = 3.31), 0.091 in 2008–2012 (t = 2.64), and 0.003 in 2013–2019 (t = 0.20). Another note on index CFDs, 2015–2026, reports a SPX slope of −0.013 (t = −1.7) and a negative slope in 2021–2026. A third note says the effect is flat on SPY, QQQ and IWM after publication. One of those notes defines the first half hour as 9:30–10:00. That is not the paper’s window, so I do not treat its basis-point figures as a Gao replication. I found no peer-reviewed net Sharpe for 2022–2024.

### Hedging demand near the close

Baltussen, Da, Lammers and Martens, *Journal of Financial Economics*, 2021. More than 60 futures, December 1974–May 2020. The predictor is the rest-of-day return: prior close to 30 minutes before the close. The target is the last 30 minutes.

What they measured: for equity-index futures, the rest-of-day slope is 5.96 (t = 4.80) in 1974–1999 and 3.98 (t = 6.65) in 2000–2020. The timing rule is long the last half hour if the rest-of-day return is positive, short otherwise. Before costs, the equity-futures basket earns 6.86% a year, volatility 3.96%, Sharpe 1.73, hit rate 0.55. Always-long in the last half hour has Sharpe 0.11. Buy-and-hold has Sharpe 0.51. Bond futures: Sharpe 1.62. The paper says it ignores costs, and that S&P 500 futures keep a positive net Sharpe after one tick. It does not print that net Sharpe. The mechanism is short-gamma hedging by option market makers and leveraged-ETF rebalancing. Leveraged-ETF assets and option open interest are the discriminating data. This setup has neither.

I found no peer-reviewed SPY Sharpe for 2022–2024. Secondary excerpts only: one SPX note, April 2022–August 2026, reports a rest-of-day slope of 0.006 (t = 0.6), and yearly slopes near zero in 2022, 2023 and 2024. That note measures the day from the open, so it drops the overnight piece. Another note reports −2.65 bp per trade on an SPX holdout, 2023 to June 2026. Treat both as unverified here.

### Noise-band breakout

Zarattini, Aziz and Barbon, Swiss Finance Institute paper 24-97, first posted 10 May 2024, revised 22 September 2025. SPY 1-minute bars, May 2007–April 2024. The paper studies SPY. QQQ is a later transfer, not the published test.

What they measured, net of $0.0035 commission and $0.001 slippage per share: the headline rule, current band plus VWAP stop and volatility sizing, returns 1,985% in total, 19.6% a year, volatility 14.3%, Sharpe 1.33, hit rate 43%, max drawdown 25%. The same stop at 100% size has Sharpe 1.24. The opposite-band stop has Sharpe 0.61. SPY buy-and-hold has Sharpe 0.45. With a market-impact model, the paper reports Sharpe 1.17. I saw that impact figure in an extract of the cost section.

The authors’ yearly returns, net, include 2016 −12.8%, 2017 −6.9%, 2018 +61.1%, 2019 +6.9%, 2020 +26.8%, 2021 +34.8%, 2022 +24.4%, 2023 +37.2%. The later FAQ puts full-year 2024 at +32.2%. The paper does not publish yearly Sharpe ratios.

Independent checks:

| Source | Window | What was reported |
| --- | --- | --- |
| Paz Serpa, SSRN, June 2026 | 2015–April 2024 | Sharpe 1.34, matching 1.33 |
| Same | May 2024–March 2026 | Sharpe 0.39; SPY buy-and-hold Sharpe 0.91 |
| Same, yearly Sharpe | 2016 to 2024 | −0.86, −0.73, 2.70, 0.77, 1.60, 1.97, 1.55, 2.56, 1.91 |
| Delgado, SSRN, August 2026 | May 2007–April 2024 | Sharpe 1.317; total return 1,989% |
| Same | Before the paper window | Sharpe 0.53 |
| Same | QQQ, base rule | Sharpe 0.987 |
| Same | IWM, base rule | Sharpe 0.450, called adverse |

Paz’s 2016–2024 window overlaps the paper. The 2022–2024 yearly Sharpes are strong, and they are still inside or beside the design sample. Delgado matches the paper only after two code details: typical-price VWAP, and VWAP confirmation at entry. A band-only reading of the text missed the published Sharpe. CXO Advisory, May 2024, described the rule and the 1.33 Sharpe. I saw the summary, not a full independent backtest from that review. Larry Swedroe, October 2026, reviewed the Paz paper. I saw an excerpt.

2025 onward is outside this test window. Paz reports 2025 Sharpe −0.10. Delgado reports Sharpe −0.46 from September 2025 to August 2026. Those figures matter for a live rule. They are not part of the 2016–2024 test.

## 2. Exact rule of the strongest candidate

Trade SPY only. Regular session, New York time. This rule is flat at the close.

**Bands.** For each clock time HH:MM, the move on a past day is the absolute percent change from that day’s 9:30 open to the close of the minute that ends at HH:MM. Sigma is the average of that move over the previous 14 full sessions. Let yesterday’s close be the prior 16:00 price minus today’s cash dividend. Upper band = max(today’s open, that close) × (1 + sigma). Lower band = min(today’s open, that close) × (1 − sigma).

**VWAP.** From 9:30, cumulative typical price, (high + low + close) / 3, weighted by volume. The paper text I saw does not spell out this formula. The authors’ public code note does. Use typical price.

**Decisions.** Only at 10:00, 10:30, …, 15:30. Use the close of the minute that ends at that time. Fill at the open of the next minute. This fill is my reading. The paper says decisions are taken at the half hour. A same-bar fill would use a price from inside the signal bar.

**Entry.** Long only if price is above both the upper band and VWAP. Short only if price is below both the lower band and VWAP. Otherwise stay flat. The paper’s prose says long above the noise area. The published Sharpe matches the code that also requires VWAP. Use the code reading.

**Exit.** At each later check, close a long if price is below max(upper band, VWAP). Close a short if price is above min(lower band, VWAP). If the opposite entry condition is true, reverse. Re-entry later the same day is allowed. Close everything at the 16:00 close. Stops are checked only at the half hour.

**Size.** Leverage = min(4, 0.02 / s), where s is the standard deviation of the previous 14 daily close-to-close returns. Shares = prior-day equity × leverage / today’s 9:30 open. Hold that share count until the next decision. The 2% and 4× figures are in the paper’s results table and in the replications. I did not see the algebra in the prose extract.

**Costs, dividends, shorts.** Charge 2 bp of notional per round trip, and rerun at 3 bp. The paper’s per-share costs are smaller than 1 bp at recent SPY prices. Do not use the paper’s cost as the pass test. The strategy is flat overnight, so it does not collect the dividend. Subtract the dividend only from the prior close used in the band. Shorts are allowed. Assume the shares can be borrowed, and put any borrow fee inside the cost stress. Skip sessions that close before 16:00, and leave them out of the 14-day averages. The paper extract I saw does not settle half days. This is my choice.

**Places the paper leaves room.** VWAP formula. Whether entry needs VWAP. Whether the fill is the decision-minute price or the next open. Whether size uses the open or the fill price. Whether sigma uses 14 calendar sessions or 14 full sessions. Dividend adjustment: Delgado matched 1,985% more closely without it. Half days. Borrow fees. Risk-free rate inside the Sharpe. I did not verify the paper’s Sharpe convention.

## 3. Three other candidates

### Month-end TLT

Who pays: index and insurer buyers of Treasuries into month-end. Hartley and Schwarz, November 2019, January 1990–2018, zero-coupon Treasuries. A long position over the last few days of the month has Sharpe around 1. For the 10-year note, last 3 days, Sharpe 0.88. Other days are near zero. They link the pattern to insurer buying on rebalancing dates.

Rule, overnight: buy TLT at the close of the sixth-to-last trading day. Sell at the last close of the month. Hold cash otherwise. Cash earns the T-bill rate. Cost 2 bp per side. Use dividend-adjusted prices. No short.

I found no peer-reviewed TLT Sharpe for 2022–2024. Secondary excerpts: one note reports net Sharpe 0.83 for 2002–2019 and 0.55 for 2020–2026, t = 1.4, at 2 bp per side. Another reports Sharpe 0.72 for July 2002–September 2026. My expectation for 2022–2024 net Sharpe is about 0.4 to 0.7. That is my judgment, below the 1.2 bar.

### Overnight hold of SPY

Who pays: the overnight equity premium. Lou, Polk and Skouras, *Journal of Financial Economics*, 2019, is mostly a stock-level paper. Their market split uses the first-half-hour VWAP as the open. Secondary SPY splits, excerpts only, find the overnight leg positive and the cash session near zero over long samples. One 1993–2026 split reports overnight Sharpe about 0.95 and cash-session Sharpe about 0.13, before costs. Another reports that 1 bp per trade cuts the overnight Sharpe to about 0.04 over 2000–2026.

Rule, overnight: buy SPY at the close, sell at the next open. About 252 round trips a year. At 2 bp a round trip, costs are about 5% a year. Calculated: 252 × 0.02%. Dividends belong to the overnight leg. Use a consistent open and close.

Expected net Sharpe in 2022–2024: about 0 to 0.3. My judgment. I did not find a published net Sharpe for that window alone.

### Long-only trend across funds

Who pays: hedgers who want insurance, and slow investors who underreact. Moskowitz, Ooi and Pedersen, *Journal of Financial Economics*, 2012, 58 futures, 1985–2009. Twelve-month trend, one-month hold, volatility-scaled. Gross Sharpe above 1. The 1966–1985 check has Sharpe 1.1. That result is futures, gross.

Rule, overnight: at each month-end close, for SPY, QQQ, IWM, EFA, TLT, IEF and GLD, hold the fund next month only if its 12-month total return is positive. Equal-weight the funds that qualify. Otherwise hold T-bills. Cost 2 bp per side on turnover. No short. No leverage.

A 2026 ETF note, excerpt only, reports long-short 12-month net Sharpe 0.25 and a long-only multi-horizon net Sharpe 0.58 over April 2007–October 2026. That window includes 2022–2024 and is not that window alone. Expected net Sharpe in 2022–2024: about 0.3 to 0.6. My judgment.

## 4. Benchmarks

| Rule | Benchmark it must beat |
| --- | --- |
| Noise-band SPY | SPY buy-and-hold over the same dates. Also always-long SPY from 10:00 to 16:00, and a coin-flip long or short at the same entry times, same size, same costs. |
| Month-end TLT | Hold TLT on every day. Also hold TLT on 12 random five-day windows a year, same costs. |
| Overnight SPY | SPY buy-and-hold. Also hold SPY only from open to close, same costs. |
| Long-only trend | Equal-weight buy-and-hold of the same seven funds. Also a 60/40 SPY/TLT mix, rebalanced monthly. |

A rule shows skill only if its net Sharpe beats its benchmark on both 2016–2021 and 2022–2024, and clears about 1.2.

## 5. Ranking

Probabilities are my judgment that the frozen rule passes both periods after 2 bp costs.

| Rank | Rule | Chance of passing both periods | Why |
| --- | --- | --- | --- |
| 1 | Noise-band SPY, rule in section 2 | 30% | Only candidate with published net Sharpe above 1.2. 2022–2024 yearly Sharpes in the Paz extract are 1.55, 2.56 and 1.91. 2016 and 2017 lost money. Both test windows sit inside the design sample. |
| 2 | Month-end TLT | 8% | Flow is real. Recent net Sharpe looks nearer 0.5 than 1.2. |
| 3 | Long-only trend | 5% | Payer is real. ETF net Sharpe looks nearer 0.5. |
| 4 | Overnight SPY | 3% | Gross premium is real. Daily costs eat it. |

Do not test these:

- Gao first-to-last half hour, and Baltussen rest-of-day last half hour. Rosa finds the first gone out of sample. Later excerpts agree. A fresh test spends a scarce look.
- Gamma or leveraged-ETF filters. They need option quotes or fund assets this setup does not have.
- SPY versus IVV or VOO pairs. Marshall, Nguyen and Visaltanachoti, 2001–2010, used minute quotes and a 0.2% gap. The gaps close in minutes. One-minute bars without quotes cannot test that trade. Market makers already do it.
- Noise-band variants: 90-day lookback, 1.5 band, long-only, QQQ retune, asymmetric shorts. The authors’ FAQ says a longer lookback and a wider band look better in hindsight. Delgado searched many overlays. Those are fitted.
- Rosa’s threshold rule. It was built after the base rule failed out of sample.
- Turn of the month. Already failed here. A later excerpt says the equity version faded after 2008.
- Option-expiry week rules. The sign flips by decade in the excerpts I saw. Quarterly SPY expiry is also the ex-dividend date.
- Volatility-managed SPY. Moreira and Muir, 1926–2015, raise market Sharpe from about 0.42 to about 0.51. Cederburg, O’Doherty, Wang and Yan, 2020, find the real-time market version does not beat buy-and-hold: Sharpe 0.42 versus 0.46 in their base out-of-sample comparison.

McLean and Pontiff, *Journal of Finance*, 2016, find published cross-sectional predictors earn 58% less after publication. That is a cross-section result. It is a reason to haircut every published Sharpe above, not a forecast for these four rules.

## 6. Three ways a 1-minute index-fund test fools people

**The signal uses a price the fill could not get.** A bar stamped 10:00 may close at 10:01. Trading that close at 10:00 is look-ahead. Check: build the signal from bars that have finished, fill at the next bar’s open, and shift the signal by one bar. If the Sharpe collapses, the first result was look-ahead.

**The fill is free, or the session is incomplete.** Mid-price fills, skipped half days, and missing minutes all flatter an intraday rule. Split-adjusted bars also hide the dividend gap that the band uses. Check: charge 2 bp and 3 bp per round trip; drop or flatten early closes; list every session with a missing 9:30, 15:30 or 16:00 bar; subtract the cash dividend from the prior close before measuring the gap.

**The rule was chosen on the years that later “confirm” it.** The noise-band paper’s sample runs through April 2024. A pass on 2016–2024 repeats the design sample. Check: freeze the section 2 rule in writing before running it; count every variant as a trial; require the same rule to beat the section 4 benchmark on both periods; do not retune after seeing 2022–2024.