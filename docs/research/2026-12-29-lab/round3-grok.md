# Round 3 test: a 10:00 book on the busiest US stocks

The planned 10:00-to-close model is a fair next test. Published same-day effects on liquid stocks are a few basis points, and several faded after 2015. A richer model can be scored honestly on 2022–2024. It should not be expected to clear 16 bp a day. At a normal US broker, a real round trip in these names is well below 16 bp. At 10–16 bp, the book still does not clear costs. The chance it earns more than 16 bp a day before costs in 2022–2024 is about 10 percent. The chance it earns more than 6 bp is about 35 percent. Those two figures are judgments from the sources below.

## 1. Is this the right next step?

Yes, as the next locked test. The stock window 2022–2024 is still sealed. The best first-period stock result was +13.4 bp a day before costs, and −3 bp after 16 bp. A richer model, fit only on earlier days, is the direct check of that result.

Other uses of the same files are worse fits for this round.

Holding overnight would test a different claim. Cliff, Cooper, and Gulen found, on S&P 500 stocks from 1993 to 2006, that night returns were about 3 to 5 bp a day and day returns were near zero. Later ETF studies disagree on whether that gap stayed large after 2010. A dollar-neutral overnight book still pays a round trip, and it takes gap risk. The sealed question here is the rest of the trading day.

Entering at 15:30 lines up with the close, where same-time continuation and end-of-day reversal are strongest. The hold is only 30 minutes, so the same round trip buys a smaller move. On the full S&P 500, a 2026 pre-registered check found the end-of-day reversal at 0.74 bp a day in 2023–2026. That window is a poor place to spend the one sealed test.

Trading only a few extreme names raises the chance that one halt or squeeze dominates the day. The crypto book already lost 216 bp in a week when one short rose 2,371 percent. A working paper on opening-range trades in “stocks in play,” 2016–2023, reports very large returns after a $0.0035-a-share commission and does not model the spread. That is a weak basis for shrinking the book to 20 names.

Keep the plan: decide at 10:00, enter at the 10:00 price or later, leave at the close, never overnight. Change the pass mark to a measured stock cost, and keep 16 bp as a stress case.

Assumption: the files on disk have no industry codes and no earnings calendar. Sector returns and earnings flags are left out unless those files are added. A volume-and-gap proxy is reported on the side. It is not used to drop names.

## 2. Inputs

Twenty inputs. Each uses only prices and volumes known by 10:00 New York time. “Sign” is the expected sign for the stock’s return from 10:00 to the close. Rank each input within the day’s universe before fitting.

Notation. \(P^{10}\) is the 10:00 price. \(P^{9:30}\) is the first regular-session price. \(C_{-1}\) is the prior close. \(P^{pre}\) is the premarket price before 09:30. \(r^{fh}=P^{10}/P^{9:30}-1\). \(\beta\) is the slope from 60 daily close-to-close returns on SPY, ending the prior day. SPY returns use the 5-minute bars.

| # | Input | Formula | Sign | Source, sample, size, after 2015 |
|---|---|---|---|---|
| 1 | Overnight gap | \(P^{9:30}/C_{-1}-1\) | Negative | Berkman, Koch, Tuttle, Zhang, JFQA 2012. Largest 3,000 US stocks, 1996–2008. High-attention names: +13 bp overnight, −13 bp over the trading day. I did not see a post-2015 replication of this exact split. |
| 2 | Premarket return | \(P^{pre}/C_{-1}-1\) | Negative on ordinary days; positive when the gap and volume are both extreme | Levi, Livnat, Zhang, and coauthors, Journal of Investing 2018. I saw only the abstract: extended-hours returns line up with the main session after earnings and similar news, and line up the other way on ordinary days. Sample dates were not in the abstract. |
| 3 | First half-hour return | \(r^{fh}\) | Negative | Heston, Korajczyk, Sadka, JF 2010. 1,715 NYSE stocks, 2001–2005. Returns reverse for several hours. The last half hour’s spread on recent non-daily lags was −11.24 bp. Haendler, Heston, Korajczyk, Sadka, SSRN November 2025, say the broader patterns persist from January 2012 to December 2020. I did not see their basis-point size. |
| 4 | First half-hour residual | \(r^{fh}-\beta\,r^{fh}_{SPY}\) | Negative | Same reversal evidence, after removing the market’s first half hour. |
| 5 | Prior-day daytime return | \(C_{-1}/P^{9:30}_{-1}-1\) | Positive | Lou, Polk, Skouras, JFE 2019. US stocks, 1993–2013. A hedge on the past month of daytime returns earned +2.19% a month during the day. I did not see a post-2015 figure. |
| 6 | Prior-day overnight return | \(P^{9:30}_{-1}/C_{-2}-1\) | Negative | Same paper. A hedge on the past month of overnight returns earned −3.24% a month during the day. |
| 7 | Yesterday, same window | \(C_{-1}/P^{10}_{-1}-1\) | Positive | Heston et al. 2010. Same-time continuation. Day-1 decile spread 3.01 bp for one half hour. Midday half hours, lags 2–12, averaged 1.75 bp. The hold here is six hours, so the size does not carry over one for one. |
| 8 | Yesterday, last half hour | \(C_{-1}/P^{15:30}_{-1}-1\) | Positive | Same paper. Day-1 spread in the last half hour: 8.42 bp, 2001–2005. Haendler et al. say close periodicity was still present in 2012–2020. |
| 9 | Prior-day residual | close-to-close return minus \(\beta\) times SPY, prior day | Negative | Jegadeesh, JF 1990: monthly reversal, 2.49% a month, 1934–1987. Da, Liu, Schaumburg, Management Science 2014: larger stocks, 1982–2009, plain monthly reversal 0.67% a month. A 2023 journal note, sample 1960–2022, says monthly contrarian profit largely disappeared after 2000. Daily residual reversal is the short-horizon cousin. Its same-day size on the 500 busiest names is not established here. |
| 10 | Five-day residual | sum of the last five prior-day residuals | Negative | Same reversal literature. Weekly reversal is Lehmann, 1990. I did not re-check that paper’s size in this search. |
| 11 | Twenty-day residual | sum of the last twenty prior-day residuals | Weak, sign unclear | Short-term reversal and medium-term momentum pull in opposite directions. Include it and let the fit choose. Do not assign a sign in the pass rule. |
| 12 | Relative first-half-hour volume | volume from 09:30 to 10:00, divided by the median of that window over the prior 20 days | Conditioner, no standalone sign | Gao, Han, Li, Zhou, JFE 2018. SPY, 1993–2013. Market intraday momentum was stronger on high first-half-hour volume days. That market result later faded; see input 16. |
| 13 | Prior-day volume shock | prior-day share volume divided by the median of the prior 20 days | Weak positive | Gervais, Kaniel, Mingelgrin, JF 2001. NYSE, 1963–1996. Large stocks with high volume beat low-volume stocks by 0.14% over the next day. The sample ends in 1996. I found no post-2015 check. |
| 14 | Twenty-day volatility | standard deviation of the prior 20 close-to-close returns | Weak negative | Ang, Hodrick, Xing, Zhang, JF 2006. US stocks, 1963–2000. High minus low idiosyncratic volatility: −1.06% a month. A later replication found the raw spread insignificant for large stocks in 2001–2016. This is a monthly fact, not a one-day fact. |
| 15 | Beta | \(\beta\) as defined above | Control | Used to residualize inputs 4, 9, 10, and 11, and to read the book’s market exposure. |
| 16 | SPY return to 10:00 | \(SPY^{10}/SPY\,C_{-1}-1\) | Day state; no stock rank by itself | Gao et al. 2018: this return predicted SPY’s last half hour, 1993–2013, slope 0.069, \(R^2\) 1.6%. Non-peer-reviewed replications put the slope near zero on SPY in 2013–2019, and near zero or negative on US indexes in 2015–2026. Keep it as a day state. Do not treat the old slope as a live rule. |
| 17 | QQQ minus SPY to 10:00 | QQQ return to 10:00 minus SPY return to 10:00 | Day state | A Nasdaq-versus-market split. I found no paper that this spread predicts the cross-section of large stocks from 10:00 to the close. Include it only as a state. Drop it if the locked fit gives it no weight in 2016–2021. |
| 18 | Prior-day Treasury yield change | change in the 2-year yield on the prior day | Day state, weak | The locked weekly test, 1977–2015, earned about 10 bp a week before costs and 0 after. That is a weekly market fact. I found no evidence it ranks large stocks from 10:00 to the close. |
| 19 | Macro-news day | 1 on a Fed, inflation, or jobs date, else 0 | Day state | Savor and Wilson, JFQA 2013. Market excess return 11.4 bp on announcement days versus 1.1 bp on other days, 1958–2009. That is a market premium. A dollar-neutral book does not collect it. The locked SPY/QQQ test, 2016–2021, lost 3 bp before costs. |
| 20 | Twenty-day average dollar volume | mean of daily dollar volume over the prior 20 days | Control | Liquidity control. Wider implicit costs sit in the less busy names inside the 500. |

Two published patterns are left out on purpose. Industry lead-lag needs industry codes, which the listed files do not have. Hou, RFS 2007, finds the lead-lag mainly among smaller firms. Short interest needs a short-interest file. Boehmer and coauthors find high short interest predicts lower later returns, at a monthly horizon.

Market intraday momentum from Baltussen, Da, Lammers, and Martens, JFE 2021, uses futures from 1974 to 2020 and the return from the prior close to the last half hour. At 10:00 that full-day return is not yet known. Input 16 is the part that is known.

## 3. Target, loss, training, portfolio

**Target.** The residual return from the entry price to the close: stock return minus \(\beta\) times the SPY return over the same clock time. Entry is the first price strictly after 10:00. If the file is half-hour bars, that is the 10:30 price, and the target runs from 10:30 to the close. Using the 10:00 print as both the signal and the fill would score a price the order cannot get.

**Loss.** Squared error on that residual, after subtracting the day’s cross-sectional mean. The book is long-short. A loss that rewards market direction would train the wrong bet.

**Training.** Two models only: ridge regression and boosted trees, the same family as the first-period test. Refit every 21 trading days. Each fit uses only days that ended before the refit date. Minimum history: all available days from the start of 2016, and at least two years before the first 2018 forecast if the half-hour file starts in 2016. No peek at 2022–2024 while choosing inputs, depth, or the number of names. Lock those choices on 2016–2021, then open 2022–2024 once.

**Portfolio.** 25 names a side. The first-period tree test used ten. Twenty-five is still the extreme 5 percent of a 500-name day, and one bad name is 4 percent of a side rather than 10 percent. Equal money within each side. Dollar-neutral. No overnight position.

**Beta.** The residual target is the beta control. After the close, report the book’s realized beta to SPY. Do not add an SPY hedge in the main score. A hedge is another round trip.

**Volatility.** Report an equal-money book as the main result, matching the plan. Also report the same names with weights proportional to the inverse of 20-day volatility, each name capped at 8 percent of its side. If only the scaled book passes, the pass is fragile.

**News days.** Keep them in the main score. Report the result with those days removed, as a check. Do not drop them from the official test.

**Earnings.** No earnings calendar is in the listed data. Flag a proxy day when the absolute overnight gap is above 2 prior-day standard deviations and relative first-half-hour volume is above 2. Report results with and without those names. Do not drop them from the official test.

**Shorts.** If a name cannot be borrowed, skip it and take the next forecast. A missing locate is a failed trade.

## 4. Expected size

Others have not published a clean, peer-reviewed figure for a small model on the 500 busiest US stocks, held from 10:00 to the close, after 2015.

The published pieces are smaller than 16 bp a day.

- Same-time continuation: about 3 bp per half hour in 2001–2005, and the authors said it was hard to profit from once spreads were paid.
- End-of-day reversal, Baltussen, Da, and Soebhag, working paper, September 2026, sample 1993–2024: 3.55 to 6.15 bp a day, gross, for a last-half-hour hold. A November 2026 pre-registered note, not peer-reviewed, found 3.40 bp a day on the full S&P 500 in 2016–2019 and 0.74 bp in 2023–October 2026, with 2020–2022 near zero.
- Market intraday momentum on SPY: 6.67% a year before costs in 1993–2013. Later non-peer-reviewed checks find it flat or reversed after 2013.
- Monthly machine-learning books look large before frictions. Gu, Kelly, and Xiu, RFS 2020, sample through 2016, ignore trading costs. Avramov, Cheng, and Metzker, Management Science 2023, sample 1987–2017, find that dropping microcaps cuts value-weighted machine-learning payoffs by 48 to 62 percent, and that costs of about 0.44 to 0.81 percent a month further reduce the payoff.
- Chen and Velikov, JFQA 2023: across 204 anomalies, the average expected return after spreads, publication, and post-2005 trading is about 4 bp a month. The strongest are about 10 bp a month. That is a monthly scale. A daily book that turns over every day needs a daily edge of the same order as its daily cost.

Fade is the usual path. McLean and Pontiff, JF 2016: across 97 predictors, returns were 26 percent lower out of sample and 58 percent lower after publication. The first-period +13.4 bp came from the period used to compare tests, so it is a selected number. A 26 percent haircut would put it near 10 bp. A 58 percent haircut would put it near 6 bp.

Judgment, for the sealed 2022–2024 window, gross of costs:

- More than 16 bp a day: about 10 percent. The selected first-period winner was 13.4 bp, and the published same-day effects are a few basis points.
- More than 6 bp a day: about 35 percent. Possible if residual reversal and the overnight-versus-day split still have a few basis points left in these names. Not the base case.

If the cost bar stays at 16 bp, this book does not clear costs. The first-period tree already finished at −3 bp after that charge.

## 5. Costs

A retail round trip in the 500 busiest US stocks is mostly the spread. Commission at the large retail brokers is zero. I did not open broker pages. Search summaries of 2026 broker pages say Fidelity, Schwab, and Robinhood charge $0 commission on US stocks. Interactive Brokers’ own commission pages, as returned in search, list IBKR Lite at $0 for US residents on listed stocks, with limits on auction and extended-hours volume, and IBKR Pro at $0.0035 to $0.005 a share. On a $100 stock, $0.005 a share is 0.5 bp one way. A $1 minimum matters only on very small orders.

The measured spread evidence is older than 2026 and still the best source I found. Schwarz, Barber, Huang, Jorion, and Odean, Journal of Finance 2025, placed about 85,000 market orders from December 2021 to June 2022. On S&P 500 stocks in that sample, the mean quoted spread was 8 bp. Price improvement averaged 38 percent of the spread. Across six accounts and all stocks in the test, mean round-trip cost ran from 7 bp to 46 bp, before commissions. I did not see a separate S&P-only round-trip figure in the excerpts.

A June 2026 commercial summary of wholesaler Rule 605 files put the half quoted spread near 3.9 bp for shares priced above $50, with clients receiving roughly 54 to 63 percent of the spread back. That is a secondary source. A September 2026 commercial comparison of broker Rule 605 reports claimed fill costs near zero versus the midpoint at some brokers and under 1 bp at others. Those figures are too neat to use as the test’s cost. They also mix brokers.

Regulatory fees are small. The SEC Section 31 fee is $20.60 per million dollars of sales from April 4, 2026, which is 0.206 bp on the sell side. FINRA’s trading activity fee in 2026 is $0.000195 a share, capped at $9.79 a trade. FINRA set that fee to $0 from October 1 through December 31, 2026. The scheduled rate returns on January 1, 2027. On a $50 stock, $0.000195 is under 0.04 bp.

Shorting a liquid large stock is usually cheap if the shares can be borrowed. An Interactive Brokers note from June 2025 gives Apple as an example at 0.25 percent a year. Hard-to-borrow names can cost tens or hundreds of percent a year. A one-day short in a name that cannot be borrowed does not happen.

A practical all-in round trip for a small marketable order in these names is about 4 to 10 bp at a broker with decent fills, and it can be much worse. The Schwarz range, 7 to 46 bp, is the range a live test should be ready to pay. Use 8 bp as the base cost in the sealed test, and 16 bp as the stress cost.

Stock contracts at crypto venues are a different product. Search summaries of 2026 fee pages put taker fees near 5 to 20 bp per side at several venues, before the spread. One August 2026 liquidity note put median spreads on four large tokenized stocks at 7.5 to 14 bp, excluding fees. The platform’s 10–16 bp figure sits inside that range. It is a fair charge for those contracts. It is a high charge for the same stocks at a US broker.

What would make a 10 bp gross edge tradable for a very small account, as a matter of rules and costs: a US cash or margin account at a broker whose fills on these names are close to the midpoint; orders in the busiest names; and enough settled cash to trade each day. A 10 bp edge does not clear a 16 bp crypto-venue charge. It clears a US retail charge only if the realized round trip stays near the low end of the measured range. At 8 bp cost, a 10 bp gross edge leaves about 2 bp. At 16 bp, it loses.

Day-trading rules at the end of 2026: FINRA’s Regulatory Notice 26-10 ended the pattern-day-trader label and the $25,000 minimum. The new intraday margin rule took effect on June 4, 2026. Brokers may phase in until October 20, 2027, so a given firm may still apply the old $25,000 rule. Margin borrowing still needs $2,000 of equity. Below that, the account trades without leverage. A cash account must pay in full. Settlement is T+1. FINRA’s June 2026 note on frequent trading says a cash account that buys with unsettled sale proceeds and sells before those proceeds settle can be restricted. Short sales need a margin account and borrowed shares. Posts on X in 2026 repeat the June 4 change and the phase-in. They are consistent with the FINRA notices. They are not a substitute for the notice.

## 6. The three ways this test is most likely to fool us

**1. The fill uses a price the order cannot get.** The 10:00 bar, the premarket print, and an adjusted close can all leak. Check: every input uses only bars finished by 10:00. Entry is the next price after 10:00. The close is the official close, and the score is recomputed with a 15:55 exit as a stress. Split adjustments use only factors known on that date. A second run that delays entry by one bar should not be the only run that makes money.

**2. The universe is cleaner than the market was.** The half-hour file has 1,185 names that were ever in the daily top 500. Training on names because they later became busy, or dropping names that later died, inflates the result. Check: each day, the universe is that day’s 500 busiest names by prior-day dollar volume, including names that later disappear. Rebuild the same day’s list from the 14,600-ticker daily file. The two lists must match. A name with no 10:00 price or no close is a missed trade, counted as zero, not dropped after the fact.

**3. The cost and the short are fictional, and the spec was chosen after the fact.** Scoring at last prices, using 0 bp or 16 bp without a stock-cost case, or shorting names with no borrow, will fake a pass or a fail. The +13.4 bp tree result is also the winner of a horse race, so its p-value is optimistic. Check: lock the 20 inputs, the two models, the 25-name book, the 8 bp base cost, and the 16 bp stress cost before opening 2022–2024. Open that window once. Report gross, 8 bp net, and 16 bp net. Report 2022, 2023, and 2024 separately. A pass that lives in one year is not a pass.

## Sources

Academic and official sources, from search excerpts. I did not open the pages.

- Heston, Korajczyk, Sadka, Journal of Finance, 2010. [arXiv](https://arxiv.org/abs/1005.3535), [internet appendix table](https://afajof.org/wp-content/uploads/files/supplements/Internet_Appendix_to_Intrada.pdf)
- Haendler, Heston, Korajczyk, Sadka, SSRN, November 14, 2025. [Abstract](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=5749704)
- Lou, Polk, Skouras, Journal of Financial Economics, 2019. [Paper](https://personal.lse.ac.uk/POLK/research/TugOfWar.pdf)
- Berkman, Koch, Tuttle, Zhang, JFQA, 2012. [DOI](https://doi.org/10.1017/s0022109012000270)
- Levi, Livnat, Zhang, Xiao-Jun Zhang, Journal of Investing, 2018. Abstract only. [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2809950)
- Gao, Han, Li, Zhou, Journal of Financial Economics, 2018. [RePEc](https://ideas.repec.org/a/eee/jfinec/v129y2018i2p394-414.html)
- Baltussen, Da, Lammers, Martens, Journal of Financial Economics, 2021. [DOI](https://doi.org/10.1016/j.jfineco.2021.04.029)
- Baltussen, Da, Soebhag, working paper, September 2026. [PDF excerpt](https://academicweb.nd.edu/~zda/EOD.pdf)
- Jegadeesh, Journal of Finance, 1990. [DOI](https://doi.org/10.1111/j.1540-6261.1990.tb05110.x)
- Da, Liu, Schaumburg, Management Science, 2014. [Paper](https://academicweb.nd.edu/~zda/Reversal.pdf)
- Gervais, Kaniel, Mingelgrin, Journal of Finance, 2001. [DOI](https://onlinelibrary.wiley.com/doi/10.1111/0022-1082.00349)
- Ang, Hodrick, Xing, Zhang, Journal of Finance, 2006. [DOI](https://onlinelibrary.wiley.com/doi/full/10.1111/j.1540-6261.2006.00836.x)
- Savor and Wilson, JFQA, 2013. [DOI](https://doi.org/10.1017/s002210901300015x)
- Cliff, Cooper, Gulen, SSRN, 2008. [Abstract](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=1004081)
- Gu, Kelly, Xiu, Review of Financial Studies, 2020. [DOI](https://academic.oup.com/rfs/article/33/5/2223/5758276)
- Avramov, Cheng, Metzker, Management Science, 2023. [DOI](https://pubsonline.informs.org/doi/10.1287/mnsc.2022.4449)
- Chen and Velikov, JFQA, 2023. [Paper](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/945133D5A3ECEEAF466AEE91551FD225/S0022109022000874a.pdf/zeroing-in-on-the-expected-returns-of-anomalies.pdf)
- McLean and Pontiff, Journal of Finance, 2016. [DOI](https://onlinelibrary.wiley.com/doi/10.1111/jofi.12365)
- Nagel, Review of Financial Studies, 2012. [NBER](https://www.nber.org/system/files/working_papers/w17653/w17653.pdf)
- Blitz, Huij, Lansdorp, Verbeek, Journal of Financial Markets, 2013. [Paper](http://www.efmaefm.org/0EFMSYMPOSIUM/2012/papers/017_update.pdf)
- Novy-Marx and Velikov, Review of Financial Studies, 2016. Monthly reversal does not survive their cost measure. [Paper](https://mysimon.rochester.edu/novy-marx/research/ToAatTC.pdf)
- Schwarz, Barber, Huang, Jorion, Odean, Journal of Finance, 2025. [DOI](https://onlinelibrary.wiley.com/doi/full/10.1111/jofi.13467)
- Zarattini, Barbon, Aziz, Swiss Finance Institute working paper 24-98. Commission only. [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4729284)
- FINRA Regulatory Notice 26-10, April 20, 2026. [Notice](https://www.finra.org/rules-guidance/notices/26-10)
- FINRA investor note on the new margin rule. [Note](https://www.finra.org/investors/insights/intraday-margin-requirements)
- FINRA note on frequent trading in a cash account, June 4, 2026. [Note](https://www.finra.org/investors/insights/frequent-intraday-trading)
- SEC Section 31 fee, fiscal 2026. [Advisory](https://www.sec.gov/rules-regulations/fee-rate-advisories/2026-2)
- FINRA trading-activity-fee pause, October–December 2026. [Federal Register](https://www.federalregister.gov/documents/2026/09/23/2026-19392/self-regulatory-organizations-financial-industry-regulatory-authority-inc-notice-of-filing-and)
- Interactive Brokers commission and short-sale pages, as returned in search. [Commissions](https://www.interactivebrokers.com/en/pricing/commissions-stocks.php), [borrow note](https://www.interactivebrokers.com/campus/traders-insight/the-risks-of-shorting-series-part-ii-borrow-fees/)

Weaker sources, used only with that label: the November 2026 pre-registered end-of-day note ([excerpt](https://alexvidovich.com/paper/eod-reversal.pdf)); non-peer-reviewed replications of market intraday momentum ([one example](https://temperancecapital.substack.com/p/market-intraday-momentum-replicates)); commercial summaries of 2026 spreads and crypto-venue fees ([Rule 605 summary](https://sapinover.com/insights/thirty-times-wider), [token fee summary](https://cryptoflowcheck.com/tokenized-stocks)). X posts on the pattern-day-trader change and on the Schwarz paper added no fill-cost number beyond those sources. [PDT post](https://x.com/WatcherGuru/status/2062520942752850147), [Schwarz discussion](https://x.com/Stocktology_/status/2133692910046425582).