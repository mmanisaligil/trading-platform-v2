**Five-line summary**

1. From one hour to three days, the published crypto effects are mostly old, gross of costs, or measured on illiquid coins. On liquid Binance books the remaining edges are a few basis points.
2. Minute lead-lag and order-book imbalance are real in older samples and fade inside one bar. Hourly bars cannot test them honestly.
3. A 5 to 10 bp gross edge is tradable only if passive fills are scored with a trade-through rule. Touch fills and ignored missed trades inflate the result. Live Binance fills lose money in the seconds after the fill.
4. The locked test is a 72-hour, cost-gated, dollar-neutral book on every perpetual that traded, scored with market-order costs. Passive fills are a side report.
5. For 2024–August 2026 I expect a gross edge near zero to a few bp a day, a negative net result, and a yearly net Sharpe below 0.5. The chance of passing is about 2%. The better use of the week is nothing further with this data.

I read paper excerpts, abstracts, and tables returned by search. I did not download every full PDF. Where a number comes only from an abstract or an author’s own summary, I say so. Platform results below are the locked tests in the brief, not my measurements.

## 1. Is there real predictability from one hour to three days?

**What “real” means here.** A pattern can be statistically real and still fail this platform. The pass mark needs a yearly Sharpe near 1.5 after costs, on both periods. Coins move together, so thousands of coin-hours are far fewer independent bets. Dead coins change the answer: Ammann, Burdorf, Liebi and Stöckl, in a 2022 preprint on 3,904 coins from 2014–2021, report an annualized survivorship gap of 0.93% value-weighted and 62.19% equal-weighted. After their delisting adjustment, one-week momentum is insignificant. I saw the abstract and a secondary summary of their tables.

**Short-term reversal.** Kozlowski, Puleo and Zhou, 2015–June 2019, 200 coins chosen at the end of 2014, equal-weighted quintiles: loser-minus-winner 7.37% a day. The excerpt I saw does not charge costs. Zaremba, Bilgin, Long, Mercik and Szczygielski, January 2015–March 2021, more than 3,600 coins: the equal-weighted long-short on yesterday’s return is −12.99% a day, value-weighted −2.96% a day. The reversal sits in illiquid coins. In the top 2% most liquid coins, about 23 names, the same sort is momentum of 0.31% a month value-weighted, gross. Bianchi, Babiak and Dickerson, March 2017–March 2022: equal-weighted daily reversal 2.2% a day gross and 1.68% after 30 bp long and 40 bp short. Value-weighted net is 0.058% a day and insignificant. On Binance USDT pairs, October 2018–March 2022, low-volume reversal is +0.187% a day gross equal-weighted and −0.213% net; value-weighted gross +0.059% and net −0.341%. Their cost is harsher than this platform’s 8–12 bp a side, so the Binance net figure is their result, not a replay at 8 bp. The platform’s own daily reversal on low volume already showed nothing after costs.

**Continuation and the 24-hour lag.** Liu, Tsyvinski and Wu, 2014–2018, coins above $1 million market cap: one-week momentum 2.7% a week, three-week 4.1% a week, gross. Dobrynskaya, about 2,000 coins, 2014–2020: one-week momentum about 40% a year and insignificant. Arefev, a September 2026 preprint, 832 Binance perpetuals including 31 later delisted, February 2020–July 2026: weekly momentum +0.573% a week gross, +0.173% net after 0.40 percentage points a week, and not distinguishable from zero on the preprint’s tests. Funding was left out. The excerpts I saw give no separate 2024–2026 split. Fracassi and Kogan, Coinbase, July 2015–December 2021: the current hour’s return is negatively related to the hourly return exactly 24 hours earlier. A 1% move in that lagged hour lines up with about −3.4 bp in the next hour. The long-short earns 538% a year and Sharpe 3.52 before costs, and the authors say it is unprofitable after typical fees and price impact. The sample ends in 2021.

**Lead from Bitcoin to other coins.** Guo, Sang, Tu and Wang, Binance minutes, 30 coins chosen by volume on 9 May 2020, spot sample 25 March 2019–30 April 2021: lagged returns of other coins predict a coin for up to ten minutes. A one-standard-deviation lagged Bitcoin return lines up with about 1.92 bp on another coin. They report 2.16% a day after a futures taker fee they put at 4 bp for the base tier. One excerpt gives a futures start date that cannot be right, so I do not use the futures window length. The fee is below the current 5 bp taker fee and leaves out slippage. Jia, Wu, Yan and coauthors, 22 coins, high frequency: large coins negatively predict other coins. The abstract says the LASSO book stays profitable after realistic costs. I did not see the bp figures or a 2024–2026 update. The two papers disagree on the sign, and both samples end before 2024. At one to three days, I found no peer-reviewed measurement that this lead survives.

**Taker flow, open interest, long/short ratios.** Szemerey and Szulyovszky, December 2026 working paper, Binance USDT perpetuals, June 2020–November 2026. The paper excerpts say the hourly and daily tests use the 100 most liquid contracts; the authors’ blog says 636 contracts. I treat that count as unsettled. The sample runs past the sealed date of 4 September 2026. On five-minute bars, top-of-book imbalance predicts the next five minutes with t = 21.4. Skip one bar and the authors’ blog says t falls from 21.6 to −0.9. The blog puts the predicted move at 0.77 bp against a 0.92 bp round-trip spread. On hourly bars, net taker buying has t = −6.0 without controls and −1.9 with them. The hourly change in open interest predicts lower returns, t = −8.7 at one hour and −5.4 at one day, same sign in both halves. The blog puts that move at 1.83 bp over one hour and 6.3 bp over 24 hours, against a 2.25 bp round-trip spread, 4 bp maker fees and 10 bp taker fees for a round trip. On daily bars, open interest in coins predicts Bitcoin-hedged returns, t = −3.92 at one day and −3.59 at three days. The blog’s out-of-sample daily composite, June 2023–November 2026, has net Sharpe 0.80 after 5 bp turnover cost, with a Sharpe standard error of 0.66. That Sharpe is the authors’ blog figure. I did not see it in the paper excerpts. A separate preprint, Nefedov, August 2026, abstract only: six factors on 137 Binance perpetuals, 2020–2024; none survives deflation, and four have negative out-of-sample Sharpe. The abstract does not name the four.

I found no peer-reviewed 2024–2026 study in which Binance long/short ratios predict returns after costs. Blog tests exist. I do not use their numbers.

**Funding times and hour of day.** Binance’s default funding times are 00:00, 08:00 and 16:00 UTC. Some contracts settle every four hours, and a contract can move to hourly settlement after a capped print. Hansen, Kim and Kimbrough, Journal of Financial Econometrics, 2024: Bitcoin and Ether volume and volatility spike at those hours. The paper measures activity. The excerpts I saw do not report a tradable return. Vojtkó and Javorská, Gemini Bitcoin, October 2015–June 2023: average return about 5.9 bp in the 22:00 UTC hour and 4.3 bp in the 23:00 hour. The excerpts I saw do not charge costs, and the sample ends in June 2023. This is one coin, not a cross-section.

**What faded, and what the platform already measured.** Weekly premium long-short: +83 bp a week after costs in 2020–23, −47 bp in 2024–August 2026. The cash-and-carry version: +15 bp a week, then −1.5 bp. Eight-week reversal, calm versus wild coins, the weekly 14-input model, daily low-volume reversal, and the 30-coin trend: nothing after costs, or no better than holding. Older papers report huge daily reversal on small coins. On Binance, the same idea is thin before costs and negative after the costs those authors used. The minute lead is a 2019–2021 result. The one 2020–2026 microstructure study finds hourly moves of a few bp, below taker costs.

| Study | Window | What was measured | Costs | Dead coins |
|---|---|---|---|---|
| Kozlowski et al. | 2015–2019 | Daily reversal 7.37% a day | Not in the excerpt | Fixed 2014 list |
| Zaremba et al. | 2015–2021 | Liquid coins: momentum 0.31% a month | Gross | Broad coin list |
| Bianchi et al., Binance | 2018–2022 | Low-volume reversal +18.7 bp a day gross, −21.3 bp net | 30/40 bp | Exchange pairs |
| Fracassi and Kogan | 2015–2021 | 24-hour lag, Sharpe 3.52 gross | Authors: unprofitable after fees | Coinbase list |
| Guo et al. | 2019–2021 | Lead lasts up to 10 minutes | 4 bp futures fee, no slippage stated | Top 30 by 2020 volume |
| Arefev | 2020–Jul 2026 | Weekly momentum +57.3 bp gross, +17.3 bp net | 40 bp a week | 31 delisted kept |
| Szemerey and Szulyovszky | 2020–Nov 2026 | Open-interest move 6.3 bp over 24 hours | Blog: below taker fees | Authors say point-in-time |
| Platform premium sort | 2020–23 vs 2024–26 | +83 bp a week, then −47 bp | Yes | Yes |

## 2. Can passive entries be tested honestly?

Yes, as a bound. A touch is not a fill. Lo, MacKinlay and Zhang, Journal of Financial Economics, 2002, US stocks: hypothetical fills from trade prints are poor stand-ins for real limit fills, because the print ignores queue position. The same limit applies to 1-minute bars. Aggregated trades are better, and still short of the book.

**Conservative fill rule, locked as a side test.**

1. At 01:00:30 UTC, the buy limit is the last aggregated-trade price at or before that time, rounded down to the tick. The sell limit is that price, rounded up. Without historical quotes, this is an assumption.
2. The order rests 15 minutes. Size is the intended order size.
3. A buy fills only when a sell-initiated aggregated trade prints at or below the limit minus one tick. A sell fills only when a buy-initiated trade prints at or above the limit plus one tick. Fill price is the limit. Quantity filled is the minimum of order size and the quantity that traded through the limit.
4. If the order is not filled in 15 minutes, cancel it. Do not replace it with a market order in the primary passive report. Count the missed trade as zero position.
5. Charge the maker fee of 2 bp on filled quantity. Charge the exit the same way, or with a market order at the horizon, stated in advance. The locked pass test uses market orders only.

Trade-through never awards a fill the queue might have denied. It also keeps the fills that ran through the limit, which are the worse fills. So a profit under this rule is a lower bound on fill quality and an upper bound on how often you trade. Report fill rate, and the return of intended trades that did not fill.

**Loss from being filled at the wrong moment.** On Binance Bitcoin perpetual, 12–19 February 2024, 232,897 minimum-size maker orders: expected return about −0.8 bp five seconds later, −0.3 bp after the best-tier rebate. A second week in August 2024 matched. Albers, Cucuringu, Howison and Shestopaloff, live Bybit Bitcoin perpetual, 8–13 July 2021: a round trip lost 4.47 bp before rebates. Both samples are short and are market-making quotes, held for seconds. I found no study that measures the same loss for a retail order rested 15 minutes and then held for one to three days.

**Is 5 to 10 bp gross tradable this way?** A round trip at 8 bp a side costs 16 bp with market orders. Maker fees are 2 bp a side, so 4 bp a round trip, plus adverse selection. A 5 bp gross edge does not clear 16 bp. A 10 bp gross edge clears maker fees only if the fill rule is honest and the loss after the fill stays near 1 bp. The measured hourly edges above are 2 to 6 bp, and they are gone or smaller once the next bar starts. So 5 to 10 bp gross is not a reliable tradable edge on this venue after an honest fill rule. It can look tradable if touches count as fills and missed winners are dropped.

## 3. Locked design

**Why 72 hours.** Minute and five-minute effects cannot be scored on hourly bars, and they die inside one bar. Hourly predicted moves in the 2026 microstructure paper are about 2 bp, below one market-order side. Daily reversal on Binance was already thin. Open interest still predicted Bitcoin-hedged returns at three days in that paper. A 72-hour hold cuts how often the book pays 16–24 bp. The trading interval is one day. The horizon is three days.

**Universe.** Every Binance USDT perpetual in the archive, including contracts that later died. On each decision day, keep a contract if it has at least 60 days of hourly bars and trailing 30-day median daily quote volume of at least $20 million, using only data before the decision. Stablecoin bases are out. A contract that stops trading is closed at its last price, and the exit cost is charged. Score a survivors-only twin as a diagnostic. The result that counts is the full archive.

**Decision time.** 01:00 UTC, after the 00:00 funding print. Features use bars and payments with timestamps strictly before 01:00. Open interest and ratios use the last 5-minute metrics stamp at or before 00:55.

**Target.** For each coin, the 72-hour perpetual return from the entry price, minus funding a long would pay over those 72 hours, minus the equal-weighted return of the eligible universe over the same window. Funding uses the actual payments in the hold. The model predicts this residual.

**Inputs, 25.** All returns are log returns of hourly closes.

| # | Input | Formula |
|---|---|---|
| 1 | 1-hour return | close(t) / close(t−1h) − 1, in logs |
| 2 | 4-hour return | log close(t) − log close(t−4h) |
| | 3 | 24-hour return | log close(t) − log close(t−24h) |
| 4 | 72-hour return | log close(t) − log close(t−72h) |
| 5 | 24-hour residual | input 3 minus Bitcoin’s 24-hour return |
| 6 | 72-hour residual | input 4 minus Bitcoin’s 72-hour return |
| 7 | 24-hour volatility | standard deviation of the last 24 hourly log returns |
| 8 | 72-hour volatility | standard deviation of the last 72 hourly log returns |
| 9 | Volume shock | log(quote volume over last 24h) − log(median daily quote volume over the prior 30 days) |
| 10 | 24-hour taker imbalance | (2 × taker-buy quote volume − quote volume) / quote volume, last 24h |
| 11 | 4-hour taker imbalance | same formula, last 4h |
| 12 | Premium | last hourly premium before 01:00 |
| 13 | 24-hour premium | mean hourly premium over the last 24h |
| 14 | 24-hour funding | sum of funding payments with settlement time in the last 24h |
| 15 | 72-hour funding | sum of funding payments in the last 72h |
| 16 | 24-hour open-interest change | log(open interest in coins at the last stamp) − log(open interest 24h earlier) |
| 17 | 72-hour open-interest change | same, 72h earlier |
| 18 | Crowd ratio | all-account long/short ratio, z-score versus that coin’s prior 30 days |
| 19 | Top-trader ratio | top-trader position long/short ratio, same z-score |
| 20 | Spot gap | 24-hour perpetual return minus 24-hour spot return, where a spot bar exists |
| 21 | Spot missing | 1 if input 20 is missing, else 0 |
| 22 | Illiquidity | mean over 24h of abs(hourly log return) / hourly quote volume |
| 23 | Distance from 72-hour high | log close(t) − log(highest high over the last 72h) |
| 24 | Trade-count shock | log(trade count over last 24h) − log(median daily trade count over the prior 30 days) |
| 25 | Metrics missing | 1 if open interest or either ratio is missing, else 0 |

If an input is missing, set it to the cross-sectional median that day and set the matching missing flag. Winsorize each input at the 1st and 99th percentile of the training window only.

**Training.** First period: 1 January 2021–31 December 2023. Second period: 1 January 2024–31 August 2026. Nothing from 4 September 2026 onward. Fit ridge and boosted trees on an expanding window, refit every 30 days, using only rows whose 72-hour target is fully known before the refit date. Choose ridge versus trees, and the penalty or tree settings, on 2021–2023 only, by net Sharpe of the book below. Freeze that choice before scoring 2024–August 2026. One score of the second period.

**Book.** Each day, rank coins by predicted residual return. A long candidate must have predicted residual above the round-trip cost. A short candidate must have predicted residual below minus that cost. Round-trip cost is 16 bp if trailing 30-day median quote volume is at least $100 million, else 24 bp. Add the absolute value of the last realized 72-hour funding if the position would pay it. If fewer than five longs or fewer than five shorts clear the hurdle, the new sleeve is cash. Otherwise take up to ten longs and ten shorts, equal weight, dollar-neutral. Each day’s sleeve is one third of capital and is held 72 hours, so three sleeves overlap. Cap any coin at 10% of capital. Gross exposure is at most 1.

**Execution for the pass test.** Market orders. Entry price is the volume-weighted price of aggregated trades from 01:01 to 01:05 UTC. Exit uses the same window 72 hours later. Charge 8 bp a side above $100 million a day and 12 bp below, matching the brief. Funding is the actual payment. The passive rule in section 2 is reported beside this test and cannot rescue a fail.

**Measure.** Daily net return on capital, including funding and costs. Yearly Sharpe = mean daily net return / standard deviation of daily net return × sqrt(365). The test passes only if the platform’s combined bar and the second-period bar are both met, net mean return is positive in both periods, and second-period net Sharpe beats both simpler rules below.

**Simpler rules it must beat.** Same universe, same costs, same 72-hour hold and daily sleeves. Rule A: 24-hour residual reversal, long the bottom quintile of input 5, short the top quintile, no model and no cost hurdle. Rule B: the same model book with the predicted ranks shuffled within each day, 200 shuffles, and the real book must beat the 95th percentile of those shuffles on second-period net Sharpe.

## 4. Honest expectations for 2024–August 2026

These are my expectations, not a measurement.

| | Expectation |
|---|---|
| Gross | 0 to 4 bp a day on capital |
| Net, market orders | −3 to −10 bp a day |
| Yearly net Sharpe | −0.8 to 0.3 |
| Chance of passing | about 2% |

The gross range sits on the recent measurements: a few bp over a day, and weekly effects that flipped sign after 2023. The net range follows from turnover. Even a 72-hour hold replaces about one third of the book each day. At 16 bp round trip, that is several bp a day of cost before any loss on the short leg or on funding. A yearly Sharpe of 1.5 over about 2.7 years is a high bar for a book whose gross edge is smaller than its costs.

The chance is below 3%. The better use of the same week is nothing with this data. The locked weekly tests already failed both periods, and the short-horizon literature does not show a cost-clearing edge on liquid Binance perpetuals in 2024–2026. If a file must be produced, write this specification down and stop. Leave the sealed window closed.

## 5. Three ways this test would fool us

**Dead coins dropped.** A universe built from contracts that still trade keeps the winners and drops the contracts that died on the short leg. Check: run the identical book on the full archive and on survivors only. If only the survivor book passes, the result is rejected.

**Fills that never happened.** Counting a touch as a fill, or dropping unfilled orders and keeping the filled winners, creates a passive edge. Check: the pass test uses market orders. The passive side report uses the trade-through rule, reports fill rate, and reports the later return of orders that did not fill. If the edge exists only under touch fills, it is rejected.

**Too many looks, and clocks that leak.** Coin-days are not independent, and open-interest stamps can be labeled after the fact. Check: the Sharpe uses daily portfolio returns, and a block bootstrap by week. Shift every metrics stamp back by one 5-minute bar and rescore. If the second-period result needs the unshifted stamp, or fails the shuffled-rank rule, it is rejected. One score of 2024–August 2026, after the design is frozen.