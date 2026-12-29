# Round 2 theories: what still deserves a test

Most chart, carry, listing, liquidation, and calendar ideas fail once costs, delistings, and 2024–2026 are counted.  
Five theories still deserve one locked test each. None has a high chance of clearing costs and a strict p-value.  
The best candidate is a weekly long-short on the perpetual premium, because funding is built to pull that gap closed.  
Eight-week reversal and low volatility come next. Both can die on turnover, funding, or a short sample.  
I would test the premium book first, and stop if the gross weekly spread cannot pay the round trip.

Assumptions used below. Stock prices from 2025-01-01 and crypto prices from 2026-09-04 stay sealed. A stock test “from 2024 on” therefore has only 2024 until that seal lifts. Binance stock perpetuals start on 28 January 2026, so their usable history before the crypto seal is about seven months. I searched and did not open full pages. Where I only saw an abstract or a search snippet, I say so. Probabilities are my judgment, after a McLean and Pontiff haircut: across 97 published stock predictors, returns were 58% lower after publication ([Journal of Finance, 2016](https://onlinelibrary.wiley.com/doi/10.1111/jofi.12365)).

Usable crypto window from 2024-01-01 to 2026-09-03: about 976 days, about 139 weeks. I calculated those counts from the dates.

---

## 1. Low perpetual premium, long; high premium, short

**Reason.** Leveraged buyers push a perpetual above its index and then pay funding. Cash-and-carry traders sell the rich contract. The loser is the crowded long who pays to stay in a contract that is already expensive.

**Evidence.**

| Source | What it measured | Sample | After costs? | Held later? |
| --- | --- | --- | --- | --- |
| [PERP3, International Review of Economics and Finance, Oct 2026](https://doi.org/10.1016/j.iref.2026.105967) | Basis is the dominant negative pricing characteristic. Low-basis contracts earn higher future returns. Nine of ten basis signals kept the same sign out of sample. Momentum and size did not pass the out-of-sample screen. | Binance USDT perpetuals, about 2019–2026. I saw the abstract and a results snippet, not the full tables. | No trading-cost Sharpe in what I saw. | The out-of-sample split is inside a sample that overlaps 2024–2026. |
| [Cao, Luo, Cheng, Dong, SSRN, Mar 2026](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6365329) | 170 predictors. 63 sorts had significant total returns, price plus funding. A log-basis factor plus a price-volume factor explained those 63. | Abstract only. | Not stated in the abstract. | Preprint. Overlaps our years. |
| [Chi, Journal of Futures Markets, 2023](https://onlinelibrary.wiley.com/doi/full/10.1002/fut.22425) | Basis was the strongest cross-sectional signal in crypto futures. Daily factor returns were stronger than weekly. | 2017–2021. Snippet. | Not stated in the snippet. | Ends before 2024. |
| [Bryan Vine, June 2026](https://bryanvine.github.io/alpha-research/paper2.html) | Long low trailing funding, short high trailing funding, 30 coins. In-sample net Sharpe 0.71. Purged walk-forward Sharpe 0.39. Drawdown −35%. Level carry decayed to about +5.6% a year and then toward zero. | 2023–2026. Snippet of a practitioner note. | Yes, about 6 bp a side, swept to 15 bp. | Overlaps 2024–2026. Probability of backtest overfitting 0.81. Weak source: one author, many settings. |

What I think: premium and funding are close cousins. The academic snippets name the premium. The only after-cost number I saw is the practitioner funding sort, and that edge is thin. Late-2026 posts put BTC funding near a few basis points per day, close to cash ([X, 29 Dec 2026](https://x.com/aitradebotx/status/2137752083206164901)). Dispersion across coins can still exist when the average rate is small ([X, 23 Dec 2026](https://x.com/i/status/2135790387734184206)). Those posts are snapshots, not backtests.

**Exact rule.**

- Universe at Monday 00:00 UTC: every Binance USDT perpetual that has at least 30 days of klines, is not a stablecoin contract, and whose median daily quote volume over the prior 30 days is at least $20 million. Include contracts that later delist. Drop a contract on the day it stops trading, at its last price.
- Signal: mean of the premium-index close over the prior 7 days, using only bars that close by Sunday 23:59 UTC.
- Rank low to high. Long the bottom quintile, short the top quintile. Equal weight inside each leg. Long notional equals short notional. Gross exposure 1.0.
- Enter at the Monday 00:00 UTC open. Exit and reform the next Monday.
- Costs: 8 bp per side on every change in notional, so 16 bp for a full round trip. Add every funding payment during the hold. A long pays when funding is positive.
- Primary measure: mean weekly net return of the long-short book.

**Observations.** About 139 weekly returns from 2024 to the seal. Coins in the same week are not independent. The smallest mean this sample can detect is about 2.8 times the weekly standard deviation divided by the square root of 139, and the core’s p-value bar is stricter than 5%. I have not measured that standard deviation. A weekly edge of a few tenths of a percent may be invisible here.

**What kills it cheaply.** Compute the gross weekly spread, before costs and funding. If that mean is below 0.20% a week, stop. Costs alone are in that neighbourhood once turnover is counted.

**Probability: 24%.** The mechanism is built into the contract, and two 2026 papers point at the same characteristic. It is not higher because I saw no after-cost Sharpe in those papers, the practitioner Sharpe is about 0.4, funding dispersion may have shrunk, and the samples overlap the years we care about. The nine-coin level carry already earned nothing after mid-2024. This test is the cross-section, which is a different claim.

---

## 2. Eight-week loser-minus-winner reversal

**Reason.** After a multi-week rally, token treasuries and late buyers sell into strength. Liquidity providers who absorbed the move get paid when the price comes back. The loser is the holder who bought the eight-week winner.

**Evidence.**

| Source | What it measured | Sample | After costs? | Held later? |
| --- | --- | --- | --- | --- |
| [Kiefer and Nowotny, SSRN, May 2026](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6703978) | Eight- to ten-week reversal. Loser-minus-winner: 39.6% a year, Sharpe 0.96, Newey-West t = 2.10. High-volatility half: Sharpe 1.37. | 70 Binance USDT spot pairs, Jan 2021–Mar 2026. Abstract and author note. | Author note: at 25 bp round trip, the high-volatility Sharpe is 1.08. A replication page says the plain Sharpe falls to 0.67 at 20 bp. | Sample includes 2024 through March 2026. Overlaps our window. |
| [Zaremba et al., Applied Economics Letters, 2020](https://doi.org/10.1080/13504851.2020.1784831) | Weekly loser-minus-winner spread 10.03% (t = 7.03). | 200 coins, 2015–June 2019. | No. | Published. Sample ends in 2019. |
| [Dobrynskaya, Journal of Alternative Investments, 2023](https://doi.org/10.3905/jai.2023.1.189) | Momentum over 1–4 weeks, reversal beyond about one month. One-week momentum returns were insignificant. | About 2,000 coins, 2014–2020. | No, in the snippet. | Ends in 2020. |
| [Fičura and Colak, replication note](https://paperswithbacktest.com/strategies/impact-of-size-and-volume-on-cryptocurrency-momentum-and-reversal) | Weekly reversal in small illiquid coins (t = −7.31). Large liquid coins showed weekly momentum (t = 2.33). | June 2017–Dec 2022. | No costs in the note. | Ends in 2022. |

Practitioner posts in 2025–2026 say plain short-term reversal dies within hours once costs are charged ([X summary](https://x.com/PerpsWatchdog/status/2121936500384231672)). That is a different horizon from eight weeks. I treat those posts as weak: no full method in the search result.

What I think: the eight-week result is the only recent reversal claim with a cost number. It was measured on spot, on a fixed list of 70 names, and inside the years we would test. Perpetual funding can reverse the sign of a short-winner leg.

**Exact rule.**

- Same point-in-time universe and volume filter as theory 1.
- Signal, known Sunday 23:59 UTC: return from the close nine weeks earlier to the close one week earlier. The latest week is skipped.
- Long the lowest quintile, short the highest quintile. Equal weight. Dollar neutral. Gross 1.0.
- Hold one week, Monday open to next Monday open.
- Costs 8 bp per side, plus funding.
- Primary measure: mean weekly net return.

**Observations.** About 139 weeks. The signal uses eight weeks of returns, so neighbouring weeks are dependent. Independent blocks are closer to 139 / 8, about 17, if one counts non-overlapping formation windows. That is a small sample. A real edge has to be large to show up.

**What kills it cheaply.** On the same universe, the gross loser-minus-winner spread from 2024 to the seal. If the mean is below 0.25% a week, stop. Also check that the result is not one coin: drop the single largest weekly contributor and recompute the mean.

**Probability: 17%.** The gross effect is large in the 2026 paper, and turnover is lower than in a one-week reversal. It is not higher because the paper’s own sample overlaps 2024–2026, the universe was spot pairs chosen with hindsight risk, liquid coins have shown weekly momentum rather than reversal, and 17 independent blocks cannot confirm a modest edge.

---

## 3. Low realized volatility, long; high realized volatility, short

**Reason.** Buyers overpay for coins that can jump. Those coins then earn less. On perpetuals the short leg also tends to pay or receive extreme funding, so the trade has to be scored after that payment.

**Evidence.**

| Source | What it measured | Sample | After costs? | Held later? |
| --- | --- | --- | --- | --- |
| [Burggraf and Rudolf, Finance Research Letters, 2021](https://ideas.repec.org/a/eee/finlet/v40y2021ics154461232030667x.html) | No significant low-volatility premium. | About 1,000 coins, Apr 2013–Nov 2019. Abstract. | Not the question. | Early market. |
| [Pyo and Jang, Finance Research Letters, 2026](https://doi.org/10.1016/j.frl.2026.109851) | Low realized-volatility coins beat high-volatility coins after 2017. The gap is wider in later subperiods. | Abstract. A secondary note says 432 Binance spot assets, 2018–2025. I did not see the portfolio returns. | Not stated in the abstract. | Overlaps 2024–2025. |
| [Liu, SSRN, Nov 2026](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7736138) | Funding costs a low-volatility perpetual strategy 0.24 to 0.32 percentage points a week. | Abstract snippet. 30 Binance perpetuals in a secondary summary. | Funding, not full trading costs. | Overlaps recent years. |

What I think: the sign flipped between the 2019 sample and the 2026 paper. A sign that depends on the era is a weak base for a live trade. Funding of 0.24–0.32% a week is larger than a 16 bp round trip.

**Exact rule.**

- Same universe as theory 1.
- Signal: standard deviation of daily log returns over the prior 30 days, known Sunday 23:59 UTC.
- Long the lowest-volatility quintile, short the highest. Equal weight. Dollar neutral. Gross 1.0.
- Rebalance weekly, Monday open.
- Costs 8 bp per side, plus funding.
- Primary measure: mean weekly net return.

**Observations.** About 139 weeks. Volatility ranks change slowly, so the independent count is well below 139. I would treat a quarter, about 13 weeks, as one slow observation, which leaves roughly 11 independent quarters. That sample cannot detect a small premium.

**What kills it cheaply.** Run the gross sort, then subtract realized funding only. If the funding-adjusted mean is already negative, stop before a full cost model.

**Probability: 13%.** The 2026 spot paper is recent, and weekly turnover should be modest. It is not higher because the earlier decade showed no premium, the published numbers I saw omit costs, funding eats a large slice, and eleven quarters are too few for the core’s bar.

---

## 4. Extreme negative Bitcoin funding, then a one-day long

**Reason.** When shorts are crowded enough to pay a large funding fee, some of them cover. The next day can bounce. The loser is the short who pays the fee and then covers into the bounce. This is a timing claim, separate from the failed level carry.

**Evidence.**

| Source | What it measured | Sample | After costs? | Held later? |
| --- | --- | --- | --- | --- |
| [“Extreme Perpetual Futures Funding and Subsequent Bitcoin Returns,” 2026](https://doi.org/10.62127/aijmr.2026.v04i04.1493) | Bottom-decile funding, ranked inside the prior 180 days, was followed by a mean 24-hour BTC return of +0.506%. Top-decile funding had no comparable 24-hour effect. The linear link from the funding level to the next return was unstable. | Binance BTCUSDT, 10 Sep 2019–10 Aug 2026. 7,255 classified settlements. Snippet. | No. | Sample runs through Aug 2026, just before the seal. Overlaps 2024–2026. |
| [Conditional funding reversals, SSRN](https://doi.org/10.2139/ssrn.7520320) | Extreme negative funding reversed only in some market states: about +1.88% over 24 hours on up days and −1.74% on down days. | 274 events on BTC, ETH, and SOL. Abstract snippet. | Not stated. | Recent preprint. |

What I think: +0.51% is larger than a 10–16 bp round trip, so costs are not the first objection. State dependence is. A rule that ignores the prior day’s direction can mix a bounce with a continued fall.

**Exact rule.**

- Market: BTCUSDT perpetual only.
- After each funding settlement, compare that settled rate with the prior 180 days of settled rates. Trade only if it is in the bottom decile and at least 300 prior settlements exist.
- Enter long at the open of the next 15-minute bar. Exit 24 hours later.
- If a new signal arrives while a trade is open, ignore it.
- Costs: 5 bp per side, 10 bp round trip, because this is a liquid contract. Add funding during the hold. The long receives funding when the rate is negative.
- Primary measure: mean net return per trade.

**Observations.** About 2,900 BTC settlements from 2024 to the seal, if funding is every eight hours. A bottom decile is about 290 events, but they cluster. Non-overlapping 24-hour trades might number around 80 to 150. I have not counted them. With 100 trades and a 24-hour standard deviation near a few percent, only an edge of several tenths of a percent is detectable. The published +0.51% is inside that range, before the stricter p-value.

**What kills it cheaply.** Count non-overlapping events from 2024 to the seal. If there are fewer than 40, stop. If the mean gross 24-hour return is below 0.20%, stop.

**Probability: 12%.** The published 24-hour mean clears costs on paper. It is not higher because the sample overlaps our test years, the effect is conditional in a second paper, events cluster, and a one-coin rule has no cross-section to diversify a bad year.

---

## 5. Fade a large last-half-hour stock move into the next open

**Reason.** Leveraged funds and closing-auction traders must finish near the close. Their flow pushes the last half hour in the direction of the day. The next morning, other traders fade that push. The loser is the fund that has to trade at the close.

**Evidence.**

| Source | What it measured | Sample | After costs? | Held later? |
| --- | --- | --- | --- | --- |
| [Tuzun, Federal Reserve, 2013](https://www.federalreserve.gov/pubs/feds/2013/201348/201348pap.pdf) | Leveraged-ETF rebalancing moves late-day prices, and the next day’s return reverses. Coefficients stay negative in 2010–2011. | US stocks, about 2006–2011. Snippet. | No. | Old sample. |
| [Barbon, Beckmeyer, Buraschi, Moerke](https://www.abarbon.com/assets/Liquidity_Provision_to_Rebalancing_Flows_from_Leveraged_ETFs_and_Equity_Options.pdf) | A one-standard-deviation rise in leveraged-ETF rebalancing flow raises the last-half-hour return. The overnight coefficient is −70.95 (t = −3.38). The effect had shrunk by the end of the sample. | Jan 2012–Dec 2019. | No. | Ends in 2019. Authors say the leveraged-ETF effect decreased over time. |
| [Ivanov and Lenkey, Journal of Financial Markets, 2018](https://ideas.repec.org/a/eee/finmar/v41y2018icp36-56.html) | After capital flows, the late-day impact is economically insignificant. | US equity ETFs, 2006–2014. Abstract. | No. | Contradicts a large tradable impact. |
| [Bogousslavsky and Muravyev](https://www.aeaweb.org/conference/2021/preliminary/paper/H9T4hef7) | Closing prices deviate from the 4 pm midpoint by 8.12 bp on average, and by 2.66 bp for large stocks. The deviation mostly reverses overnight. | US stocks through 2018. Snippet. | No. | Large-stock deviation is already below our round-trip cost. |

Street posts in 2025–2026 say leveraged-ETF rebalancing is now large in dollars, on the order of several billion per 1% index move, and larger in single stocks ([X, Oct 2025](https://x.com/dampedspring/status/1982869940865507543); [X, Dec 2026](https://x.com/neilsethinew/status/2131735832234979581)). Those are flow estimates, not after-cost returns.

What I think: the mechanism is real. On the 60 liquid stocks, the average close distortion is a few basis points, and our round trip is 10 to 16 bp. A trade needs the large-move days only. Free leveraged-ETF holdings are not in the data list, so the rule below uses price as a stand-in.

**Exact rule.**

- Universe: the 60 stock perpetuals, from each contract’s first trading day. Cash prices are used only to build the signal, and only through 2024-12-31 while later cash prices are sealed.
- Signal, known at 15:30 New York time: the stock’s cash return from the prior close to 15:30. Trade only if the absolute value of that return is at least 1.5%.
- If the return to 15:30 is positive, short the perpetual at 15:30. If negative, go long. This fades the expected close pressure.
- Exit at 10:00 New York time the next trading day.
- One position per name per day. Equal dollars across names that signal. Cap gross exposure at 1.0. If more names signal than fit, keep the largest absolute moves.
- Costs: 8 bp per side. Funding on stock perpetuals is included once those contracts exist. Before 28 January 2026 the cash rule can be scored on Alpaca prices, with the same cost.
- Primary measure: mean net return per trade.

**Observations.** In 2024, about 250 sessions. A 1.5% move will not fire every day. Independent days might be a few dozen. After the seal lifts, 2025–2026 add more days, but stock perpetuals themselves only exist from 2026. This test is under-powered on the data the core can use now.

**What kills it cheaply.** On 2024 cash bars, measure the mean return from 15:30 to the next 10:00, in the fade direction, on days with a move of at least 1.5% to 15:30. If that gross mean is below 0.16%, stop.

**Probability: 10%.** The reversal is documented, and large days are the only days with a chance of clearing costs. It is not higher because large-stock close distortions are smaller than our fees, the leveraged-ETF effect was already fading by 2019, the free data lack the actual rebalance flow, and 2024 alone is a short confirmatory window.

---

## Popular ideas to skip

| Idea | Why skip | Source |
| --- | --- | --- |
| Chart rules, hour-of-day, weekend returns | Already failed here. Calendar return effects do not persist. Weekend volume is lower; weekend average returns are not reliably different. | [Baur et al., 2019](https://ideas.repec.org/a/eee/finlet/v31y2019icp78-92.html); [weekend study, 2014–2024](https://doi.org/10.26689/pbes.v8i5.11691) |
| Nine-coin or broad momentum | Already failed here. A 2020–2026 perpetual replication found a gross weekly spread of +0.573% and +0.173% after 0.40 percentage points of weekly cost, indistinguishable from zero. | [SSRN net-of-costs replication](https://doi.org/10.2139/ssrn.7404139); [Grobys et al., 2025](https://doi.org/10.1007/s11408-025-00474-9) |
| One-week reversal | Gross spreads are eaten by weekly turnover. On large coins the weekly sign has been momentum. | [Fičura and Colak note](https://paperswithbacktest.com/strategies/impact-of-size-and-volume-on-cryptocurrency-momentum-and-reversal) |
| Level funding carry, long spot and short perpetual | Already failed after mid-2024. A 2023–2026 note puts net level carry near +5.6% a year and decaying. Late-2026 BTC funding is a few percent a year. | [Vine, June 2026](https://bryanvine.github.io/alpha-research/paper2.html); [X, Dec 2026](https://x.com/ThetaPrimeCap/status/2137481861941362933) |
| Funding clip around the settlement minute | The price moves against the receiver by about the size of the payment. Net results were negative after costs. | [Maza, 2022–Sep 2026](https://maza.trade/research/funding-rate-timing-arbitrage/) |
| Small-coin size premium | The premium sits in microcaps. In investable universes the sign is often negative after 2018. | [Fieberg, Liedtke, Zaremba, 2024](https://ideas.repec.org/a/eee/finana/v94y2024ics1057521924001509.html) |
| Short new perpetual listings | 348 Binance listings from Jan 2024: short from 24 hours to day 7 averaged +0.61% after costs, t = 0.24. A few squeezes erase the typical win. | [Edge or Not, Oct 2026](https://edgeornot.com/research/do-new-crypto-listings-dump) |
| Buy the end of a liquidation cascade | 7,975 Binance cascades, Sep 2024–Sep 2026: rebound rate 48.1%, typical long −1.65% after costs. The deep-cascade profit was mostly 10–11 Oct 2025. | [EdgeDepth, Sep 2026](https://edgedepth.com/blog/cascades-do-not-rebound) |
| Fade a premium z-score on BTC alone | A 1,819-trade test lost, Sharpe −0.87, and lost in six of seven years. Extreme premium marked ongoing flow. | [Stratmill note](https://stratmill.com/research/nb/strategies/dd98a52d-09d4-4dd1-a89f-aae74f9d998e) |
| Long/short account ratios | A 42,420-day test of “follow top traders” had intervals that included zero. A 1-million coin-hour test found an 8.8 bp gap, smaller than a round trip. | [Deanding, Dec 2026](https://deanding.substack.com/p/how-to-read-the-longshort-ratio-in); [TerminalGremlin](https://terminalgremlin.com/lab/s3/) |
| Open-interest rise as a one-day trade | The 24-hour predicted move was 6.3 bp, against a spread the authors put near 2.25 bp. Our round trip is 10–16 bp. | [Szemerey and Szulyovszky, Dec 2026](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7780918) |
| Hold stocks only overnight | SPY overnight averages about 3 to 4 bp a day. A daily round trip at our cost is larger than that. | [Finance Paper Mill replication, 1993–2026](https://financepapermill.com/research/overnight-vs-intraday-returns-spy-knuteson-replication); [Alpha Architect](https://alphaarchitect.com/trading-costs-wipe-out-the-overnight-return-anomaly/) |
| Post-earnings drift on the 60 stocks | The drift is still visible in event time. Calendar-time alphas in a 2018–2024 study were insignificant. Costs finish the trade. Round 1 already covers stock-specific shocks. | [2018–2024 PEAD note](https://osmanzeinu.com/Osman-Idris-Zeinu-Capstone-Presentation.pdf) |
| FINRA short-volume ratio on large caps | In 2010–2015 the large-stock gap was 1.3 to 2.2 bp a day. A 2016–2019 follow-up found the value-weighted effect barely significant. | [Wang, Yan, Zheng, JFE 2020](https://www.lehigh.edu/~xuy219/research/Short_Final_Version.pdf); [Aalto thesis](https://aaltodoc.aalto.fi/handle/123456789/107484) |
| Weekend stock-perpetual price as a Monday forecast | Saturday and Sunday prices barely predict the Monday open. Accuracy rises only after US futures reopen. Stock perpetuals also start in 2026, and 2026 cash prices are sealed. | [Kumo, Apr–Nov 2026](https://www.kumocast.io/research/stock-perps-weekend-monday-open) |
| Delisting short | Median drops are large, but the listed free datasets do not include announcement timestamps. A late entry faces a gap, a thin book, and a squeeze. | [Getcoinsight](https://getcoinsight.com/en/research/binance-delisting-price); [Hedonist note](https://intel.hedonist.trading/research/delisting-auto-short-binance-announcements/) |
| DVOL as a direction signal | DVOL forecasts volatility. Directional information coefficients were below 0.05, and fading spikes lost money after costs. | [Vine implied-vol note](https://bryanvine.github.io/jepa-trader/paper3.html) |
| Stablecoin issuance as a buy signal | Recent daily data find crypto returns leading stablecoin supply. The reverse link is small. | [Wei, Economics Letters, 2018](https://ideas.repec.org/a/eee/ecolet/v171y2018icp19-22.html); [Kauser and Haseen, 2026](https://www.saudijournals.com/articles/13289/) |

---

## Test first

Test the low-premium cross-section first.

It uses the Binance archive, including contracts that later delist. It does not reuse a failed chart rule, the nine-coin momentum rank, or the nine-coin level carry. The payment that creates the gap is visible in the same archive, so funding can be charged trade by trade. About 139 weeks is still a short sample, and the honest chance is about one in four. That is enough to spend the first test, and not enough to expect a profit.

If the gross weekly spread from 2024 to 3 September 2026 is below 0.20%, stop and do not tune the lookback. If it clears that cheap check, run the locked rule once.