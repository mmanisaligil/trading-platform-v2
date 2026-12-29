# Round 4: what to test

**Summary**
- After costs, the edges that still look real are contractual payments and a few forced flows. Chart rules, headline index effects, and most published stock sorts are fantasy for this account.
- The best first test is Bitcoin and Ether cash-and-carry, long spot and short the perpetual, entered only when recent funding clears the round-trip cost.
- The best stock test is drift after earnings filings in dollar-volume ranks 200 to 2,000, using the filing time and the first price reaction. The chance it survives 2022–2024 after costs is low.
- Lock those two together. They use different markets and different losers.
- Tax-loss rebounds, tender offers, closed-end discounts, new-coin shorts, and index timing should wait or be skipped. Three stock years cannot confirm a once-a-year effect.

Assumptions: the pass mark is one-sided, 5% divided by about 16 tests, so about 0.31%, or a normal score near 2.73. With 80% power the smallest detectable mean is about 3.6 standard errors. Stock costs for ranks 200–2,000 are charged at 10 basis points a round trip, the top of the large-name band. Spot crypto costs are not in the brief; I charge 10 basis points a round trip on spot. I did not run the platform’s data. Numbers below are from the cited sources, or marked as my calculation or my judgment.

## 1. Frank view

For one PC, a tiny account, and these costs, a real edge from one day to three months has to come from someone who must trade, or who pays a contractual fee. It cannot come from a pattern that a fund can copy in size.

**Still plausible, and only barely.** Leveraged crypto longs pay funding to shorts. That payment is written into the contract. He, Manela, Ross and von Wachter, in the September 2026 arXiv draft of “Fundamentals of Perpetual Futures,” report that the average perpetual deviation from their no-arbitrage price fell by almost 80% after 2022. In their Table 4, the Bitcoin mean deviation is 0.69 before 2022 and 0.17 after. I saw that table in a search extract, not a full reading. Carry can still be positive and yet too small, after two legs of cost, to clear a strict bar in 2024–August 2026.

Forced selling with a public clock can still move a price: index reconstitution in smaller stocks, spin-off children that some holders must dump, scheduled token unlocks. Dimensional’s 2024 note, which I saw as a search extract, reports that across ten US indices in 2014–2023, additions and deletions moved about 4% against the index in the 20 days before reconstitution and reversed about 5.7% in the next month. That is a cost to index funds. It is not yet a locked retail rule, and the membership lists are not on disk.

Insider purchases and earnings drift are information stories. They were real in older samples. The tradable remainder, after the filing is public and after costs, is the open question. McLean and Pontiff, Journal of Finance 2016, studied 97 published predictors and found portfolio returns 26% lower out of sample and 58% lower after publication. Chen and Velikov, September 2019 draft, found that the average equal-weighted long-short among 120 anomalies earned 66 basis points a month gross in sample and −3 basis points a month after publication and after spread costs. I saw the draft’s opening pages.

**Fantasy, for this setup.** Same-day chart rules, daily reversal, and weekly coin sorts have already failed here after costs. The S&P 500 inclusion effect is gone: Greenwood and Sammon, NBER working paper 30748, put the addition effect at 7.6% in the 1990s and 0.8% over the following decade, with deletions at −0.6% from 2010 to 2020. Timing the index with volatility or a moving average can cut drawdowns. Beating the same average exposure, after costs, is a different claim, and the real-time evidence is poor. Cross-exchange gaps that a US retail account can reach were already small inside one country. Makarov and Schoar, Journal of Financial Economics 2019, found same-country Bitcoin gaps typically within 1% in 2017–2018, while cross-country gaps were large because capital could not move. Shorting new listings, reverse splits, or delistings for the median decline ignores squeezes, borrow, and tails.

**Holding period.** Intraday edges must clear costs on every trade. Days to a few weeks can work only if the gross move is well above 10–20 basis points and the events are numerous. One to three months lowers the cost hurdle and raises the sample hurdle. A three-year stock holdout, 2022–2024, has 36 months, 12 earnings seasons, and 3 Decembers. My calculation: if a monthly spread has a standard deviation of 4%, the holdout standard error is about 0.67%, and the 80% detection hurdle is about 2.4% a month. A real drift of a few tens of basis points will usually fail the formal bar on the second period alone. Survival should still be judged on sign, size after costs, and whether the first period agrees. The formal bar remains the platform’s rule.

The two ranking models now open should finish before another stock cross-section model is added. The tests below are event rules, not new ranking models.

## 2. Six theories

Ranked by my probability that the locked rule is positive after costs in the second period: stocks 2022–2024, crypto 2024–August 2026. None is above one in three.

### 1. Crypto cash-and-carry, only when funding clears costs — 25%

**Who loses.** Traders who want leveraged upside and will pay funding to keep it. They keep losing while that demand exceeds the capital willing to hold spot and short the perpetual. The loser is not a forecasting error. It is a fee.

**Sources.** Schmeling, Schrimpf and Todorov, BIS Working Paper 1087, March 2023 draft: Bitcoin and Ether futures basis averaged about 10% a year from April 2019 to January 2022, before trading costs. That sample ends before the holdout. Christin, Routledge, Soska and Zetlin-Jones, “The Crypto Carry Trade,” 18 August 2023 draft: Binance, 18 coins, 11 August 2020 to 23 June 2023. They report a Bitcoin Tether-contract carry Sharpe ratio of 8.76. The extract I saw does not say that figure is after costs, and they write that Sharpe ratios were smaller later in the sample, around the FTX failure. He, Manela, Ross and von Wachter, cited above, say deviations shrank after 2022 and that a simple strategy still had high Sharpe ratios even at Binance’s highest fees. I did not see their holdout-period net return. The platform’s own premium long-short already failed in 2024–August 2026. That was a cross-section of coins, not this hedge. It still warns that the later crypto sample is hostile.

**Locked rule.** Universe: Bitcoin and Ether USDT perpetuals only. Alts stay out, because spot is thinner and the broad premium test already failed. If the stored premium is the perpetual premium to spot, use it for the basis. If not, fetch spot. Signal, known at each funding time: the sum of the last 9 funding settlements. Enter long spot and short the perpetual, equal notional, when that sum exceeds 26 basis points, my assumed round trip for both legs. Exit when the same sum falls below 13 basis points. Capital is the sum of both legs. Charge 16 basis points on the perpetual round trip, 10 on spot, and realized funding and basis change. Primary measure: mean monthly after-cost return on that capital, 2024-01-01 to 2026-08-31. It must beat zero, and it must beat the same hedge held the whole time with no funding filter.

**Observations.** The holdout is 32 months. Funding prints are not independent. Months are the honest count. My calculation: if monthly hedged volatility is 0.5%, the standard error is about 0.09% a month, and the detection hurdle is about 0.3% a month, near 4% a year. A true net carry of 1–2% a year would not clear the formal bar.

**Cheapest check.** Bitcoin and Ether only, always on, from 2024-01-01 to 2026-08-31: funding received, minus basis change, minus one entry and one exit. If that is negative, stop. Do not add coins, filters, or venues.

**Why not higher.** The fee shrank after 2022. Both legs cost money. Exchange failure can wipe the account. The published Sharpe ratios come from the fat years.

### 2. Earnings drift, ranks 200–2,000, filing time and first reaction — 18%

**Who loses.** Holders who are slow to finish reading a filing, and investors who cannot hold small residual risk. They keep losing only if prices still move after the first full session. In large stocks, that delay has mostly disappeared.

**Sources.** Martineau, Critical Finance Review 2022: for stocks above the NYSE 20th percentile, analyst surprises did not predict 60-day returns after 2006; for microcaps, not after 2016, except a drift of a few days. The sample I saw runs through 2019. Chordia, Goyal, Sadka, Sadka and Shivakumar, Financial Analysts Journal 2009: costs ate 70–100% of the paper profits. Brandt, Kishore, Santa-Clara and Venkatachalam, January 2008 draft: a long-short on the three-day earnings announcement return earned about 7.55% a year, 1987–2004, with no costs in the abstract I saw. That design is close to this test, and it is old. Noronha, SSRN, August 2026, abstract only: a long-only price-reaction rule in micro and small caps, 2015–2024, reported 8.9% and 12.2% after a default fee model. I did not read the paper. It is not peer reviewed. Ranks 200–2,000 by dollar volume are mostly not microcaps, so Martineau is the more relevant warning.

**Locked rule.** On each date, US common stocks with a daily bar, price at least $5, ranked 200 to 2,000 by median dollar volume over the prior 60 sessions. Dead names stay if they traded then. Event: Form 8-K item 2.02, using the EDGAR acceptance time. If acceptance is before 09:30 New York, the reaction session is that day. If acceptance is during or after the session, the reaction session is the next session. Surprise: that session’s close-to-close return minus SPY. Known at that close. Entry: the next open. Exit: the close 20 sessions later. Each week, equal-weight the top quintile of surprise and short the bottom quintile, among names whose reaction session fell in that week. Dollar neutral. Charge 10 basis points a round trip, and do not assume the short is free: if borrow cannot be shown, the long-only excess over SPY is reported beside the primary, and a fail on the long-only leg kills the trade even if the spread is positive. Primary measure: mean after-cost return per event. It must beat zero, and it must beat the same trades with the surprise sign shuffled within the reaction date.

**Observations.** My calculation: about 1,800 names, four reports a year, three holdout years, about 20,000 events. Those events bunch in earnings weeks. The independent count is closer to 12 seasons, or 36 monthly portfolio returns. A modest drift will not clear a 0.31% bar on that holdout.

**Cheapest check.** On 2016–2021 only, compute the gross 20-session spread. If it is under 20 basis points, costs will finish it. Do not open 2022–2024 for this screen.

**Why not higher.** The published drift died first where trading is cheap. This universe is the cheap part of the small-stock market. Filing timestamps fix look-ahead. They do not create a drift.

### 3. Clustered insider purchases — 14%

**Who loses.** Sellers who treat a public Form 4 as noise, mostly in smaller firms. After the two-day filing rule, much of the information is in the price by the time an outsider can buy.

**Sources.** Lakonishok and Lee, Review of Financial Studies 2001: NYSE, AMEX and Nasdaq, 1975–1995. Purchases predicted returns, sales did not, and the purchase result was stronger in smaller firms. Jeng, Metrick and Zeckhauser, Review of Economics and Statistics 2003: insider purchase portfolios, 1975–1996, earned abnormal returns above 6% a year; about half of that accrued within a month. Cohen, Malloy and Pomorski, Journal of Finance 2012: 1986–2007. Opportunistic long-short earned 82 basis points a month value-weighted. Those figures are before the costs of copying the insider, and the samples end before or around publication. Brochet, Accounting Review 2010, as quoted in a search extract of the paper: after the faster filing rule, the three-day abnormal return after purchase filings was 1.89%, against 0.59% before. That is a filing-window reaction, not a later drift. Recent after-cost notes I saw are blogs, not papers, and I do not use their figures as evidence.

**Locked rule.** Form 4, transaction code P, open-market purchase, officer or director. A cluster is two or more distinct such insiders in the same stock within 10 calendar days. It is known when the second filing is accepted. Drop an insider who bought in the same calendar month in each of the prior two years. Universe: the same rank 200–2,000 and $5 price screen, on the acceptance date. Entry: the next open. Exit: the close 21 sessions later. Long only. Hedge with SPY. Charge 10 basis points. Primary measure: mean after-cost return minus SPY. It must beat zero, and it must beat single-insider purchases under the same entry, exit, and screen.

**Observations.** I do not have a verified cluster count. The holdout has 36 months. If clusters arrive in bursts, months are the independent unit. A 50 basis point average excess, if real, can be visible in the mean and still miss the formal bar.

**Cheapest check.** Count clusters in 2016–2021 after the filters. If fewer than 100, the test cannot support a claim. If the 2016–2021 gross excess is under 20 basis points, stop.

**Why not higher.** The classic samples are old. The filing-day jump is not ours to capture if we enter the next open. Rank 200–2,000 may exclude the smaller names where the literature found the effect.

### 4. Buy the spin-off child after the first month — 10%

**Who loses.** Index funds and mandate-bound holders who receive a child they cannot keep, and who sell on a clock. They keep losing only if that selling pushes the price below the later clearing price.

**Sources.** Cusatis, Miles and Woolridge, Journal of Financial Economics 1993: 1965–1988. Spin-offs and parents had positive later abnormal returns, and the paper ties that to takeovers. That is not a one-month reversal rule. An S&P Global note, which I saw as a table extract: 516 US spin-offs, 1989–2015. Children lagged their industry by 2.28% over the first 30 days, then showed +8.39% over one year. Industry research, not a costed trading test. Abarbanell, Bushee and Raedy, Journal of Business 2003: 169 spin-offs, 1980–1996. Institutional buying and selling mostly matched, and they found little support for the claim that fiduciary selling caused the early drop. Goldman Sachs, in a note I saw as a table: completed US spin-offs above $1 billion numbered 7 in 2022, 12 in 2023, and 6 in 2024. Broader counts use a wider definition. I did not reconcile them.

**Locked rule.** US spin-off children that list and have daily bars. The event list must come from filings, with the first trading date taken from prices, not from a later vendor file. Entry: the open of session 21 after the first trading day. Exit: the close 63 sessions later. Long the child, subtract SPY. Charge 20 basis points, because a new listing is not a large-name stock. Primary measure: mean after-cost excess return. It must beat zero, and it must beat buying the same child at the first close and holding the same 63 sessions.

**Observations.** The holdout may contain only a few dozen usable children. That is the binding limit. A 2% effect with a 10% event standard deviation needs on the order of 300 events for this bar. My calculation, and the sample is not that large.

**Cheapest check.** Count children in 2016–2024 with a clean first trade and 84 later sessions. If the count is under 40, do not spend a test.

**Why not higher.** The forced-selling story is disputed. The event count is small. One-year spin-off returns are a different claim from a three-month trade.

### 5. Short a coin around a large scheduled unlock — 8%

**Who loses.** Early holders who receive unlocked tokens and sell, and buyers who ignore a public schedule. They keep losing only if the sale is larger than the market has already priced.

**Sources.** An EPFL doctoral thesis, which I saw only as a search extract: 850 unlocks of the top 500 tokens, 2019–2024. Price fell about 2–3% relative to a crypto index over 14 days either side, and about 1% of that came before the unlock. First unlocks were worse, about 2–4%. I did not read the thesis, and I do not have the author’s name from a page I trust. Other unlock notes in the search results were smaller samples or industry posts. I do not use their larger percentages. Unlock calendars are not on disk. I have not confirmed a free source that needs no account.

**Locked rule, only if dates can be fetched and checked against filings or project documents.** Universe: coins that have a perpetual in the hourly file, including coins that later died. Event: a cliff unlock of at least 1% of circulating supply, date known at least 14 days ahead. Entry: short the perpetual at the close 7 days before the unlock. Exit: the close 7 days after. Charge 16 basis points and realized funding. Subtract Bitcoin over the same hours. Primary measure: mean after-cost hedged return. It must beat zero, and it must beat shorting the same coin on 20 random dates with no unlock in the window.

**Observations.** The thesis count, 850 over six years, is large enough if the dates are real. Unlocks of one project overlap, so the independent count is projects, not rows. The holdout is 2024–August 2026, a subset.

**Cheapest check.** Before any return is computed, try to build the date list. If a free, account-free source cannot be checked, stop. If the 2019–2023 gross hedged move is under 40 basis points, stop.

**Why not higher.** The measured effect is a few percent and partly early. Shorts can squeeze. Funding on a falling new coin can be expensive. The data path is not yet confirmed.

### 6. Index trend, judged against the same average exposure — 7%

**Who loses.** Investors who stay fully invested through long declines, if volatility and trend really forecast the next month. The published case is mostly smaller crashes, not a higher average return.

**Sources.** Faber, “A Quantitative Approach to Tactical Asset Allocation,” 2013 update: a 10-month average rule, monthly, cash when price is below the average. The update I saw excludes taxes, commissions, and slippage, and reports lower volatility and drawdowns through 2012. Moreira and Muir, Journal of Finance 2017, found volatility-managed portfolios with positive alphas in spanning regressions. Cederburg, O’Doherty, Wang and Yan, Journal of Financial Economics 2020: across 103 strategies, volatility-managed portfolios did not systematically beat the unmanaged ones, and real-time versions generally earned lower Sharpe ratios. A later replication page reported that post-2015 Sharpe differences were insignificant. I treat that page as secondary.

**Locked rule.** S&P 500 month-end closes, 1971 through 2024. At each month end, hold the index next month if the close is above the average of the last 10 month-end closes; otherwise hold cash. Cash earns the Treasury bill if that series is on disk; otherwise cash earns zero, and that choice is written down first. Charge 5 basis points each time the position changes. The benchmark holds a constant index weight equal to the rule’s average invested fraction in the window being scored, with the rest in cash. Primary measure: after-cost return of the rule minus that benchmark, in 2022–2024. It must also be positive in 1971–2021. It must beat a constant exposure, not merely beat cash.

**Observations.** The long sample has about 600 months. The holdout has 36. My calculation: with a 4% monthly index volatility, 36 months cannot detect a small timing gain.

**Cheapest check.** Run 1971–2021 only, after costs, against the constant-exposure benchmark. If the excess is negative, stop. Do not try other average lengths.

**Why not higher.** Drawdown cuts are not the same as beating the same exposure. Real-time volatility timing has already failed that comparison in the paper built to test it. Three holdout years are one or two market turns.

## 3. What to run first, and what to lock together

Run the carry check first. It is the cheapest. Two coins, funding already on disk, and one always-on calculation can end it before any spot download is cleaned. If that check is positive, lock the filtered rule and run the holdout once.

Lock carry and the earnings rule together. One is a crypto fee. The other is a stock filing. A shared crypto crash does not create an earnings drift, and an earnings season does not create funding. Do not lock earnings with insider clusters. Insiders buy around news, and the two books would share names and weeks. Do not lock carry with unlocks. Both are crypto, and both can fail in the same squeeze.

If both locked tests are run, the test count rises by two, and the next pass mark tightens. Write that down before either result is seen.

Combining books comes later, and only after two rules have each passed their own lock. The combination is a new test. Lock equal risk weights before seeing the combined result. Do not pick weights on 2022–2024 or on 2024–August 2026. The combination must beat the better single book after costs. Novy-Marx, NBER working paper 21329, shows that combining signals overfits: choosing the best mix of signals that were signed on the same data inflates the t-statistic. Averaging two failed books does not create a mean.

## 4. Skip

| Idea | Why skip | Source |
|---|---|---|
| Chart rules, daily reversal, weekly coin sorts, coin trend | Already tested here; no edge after costs, or no better than holding the same coins | Platform results in the brief |
| S&P 500 inclusion and deletion | The announcement effect fell to under 1% | Greenwood and Sammon, NBER w30748 |
| Self-tender and odd-lot tender trades | Profits of about 9% in 1962–2001 were gone by 2000–2015; closed-end tenders left about 0.5%, not significant after costs | Kadapakkam, Zhang and Yildirim, Review of Quantitative Finance and Accounting 2021, abstract; Peyer and Vermaelen, RFS 2009, for the earlier 8.6% |
| December tax-loss rebound | Only 3 holdout Decembers; the January size premium shrank and lost significance in later decades | “On Unmodeled Breaks…,” abstract, DOI 10.1111/fire.12145; Evidence Investor summary of 2002–2021, secondary |
| Closed-end fund discounts | Daily NAVs are not on disk; a recent costed backtest I saw was a blog and failed its own holdout | Not used as evidence; data gap is enough |
| Reverse-split shorts | Long-run returns were poor, but the authors say shorting limits blocked the profit | Kim, Klein and Rosenfeld, search extract of the paper, sample 1962–2001 |
| Stock delisting trades | The drop is at the announcement; later returns were not anomalous | Sanger and Peterson, JFQA, abstract; Shumway 1997 for the announcement drop |
| New perpetual listing shorts | The median coin falls, but the mean is pulled back by a few huge rallies | I saw only blog tests; that is not enough to spend a test, and the tail is enough to wait |
| Cross-exchange coin gaps | Same-country gaps were already typically within 1% in 2017–2018 | Makarov and Schoar, JFE 2019 |
| Overnight hold of SPY | A daily round trip at even a few basis points consumes the gap | Cost arithmetic; Lou, Polk and Skouras, JFE 2019, abstract only, for the overnight fact |
| FINRA short-volume sort | The paper I saw ends in 2015; borrow and costs are not shown for 2022–2024 | Wang, Yan and Zheng, JFE 2020, first page |
| Open-market buyback drift | Later samples show a smaller long-run drift; I did not verify a costed 2022–2024 test | Fu, Lin and Officer is not a source I confirmed; skip for lack of a checked costed result |
| Another volatility-timing variant | Real-time versions did not beat the unmanaged portfolio | Cederburg, O’Doherty, Wang and Yan, JFE 2020 |
| Combining books that have not passed alone | Combination inflates significance and does not create a mean | Novy-Marx, NBER w21329 |

Nothing in this list is a hidden edge. The honest round-4 plan is two locked tests, a cheap kill check on each, and a willingness to stop.