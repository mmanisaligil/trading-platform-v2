# Round 13 — Design and data

**Recommendation: keep the municipal closed-end fund idea alive, but don't lock it yet.** There are enough funds. The bigger problems are shared risk, trading costs and incomplete historical identification.

I calculated no trading-rule returns. All stock measurements stop at December 2024.

## 1. Finding closed-end funds

I screened active and inactive NYSE, AMEX and Nasdaq names with daily prices. I accepted Fund, recognised investment managers' Trust names, municipal names and identifiable investment companies. I excluded ETF, ETN, exchange-traded, interval, index, AlphaDEX, preferred stock, lending companies, warrants and similar false matches.

I classified by investment words in the name. Municipal and state names take precedence, then specialised assets, then broader debt and equity descriptions. Unclear mandates stay unclassified.

**402 candidates, including 72 inactive.** Each annual count requires at least one traded day.

| Group | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | R² | Weekly bp |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| National municipal |55|55|56|61|63|63|52|50|50|53%|113|
| State municipal |43|43|43|43|41|37|26|22|22|44%|113|
| Taxable municipal |3|3|3|3|3|3|3|3|3|45%|138|
| Real estate |8|8|8|8|8|8|9|9|9|74%|161|
| Convertible |9|9|9|9|9|9|9|9|9|76%|162|
| Preferred |11|11|11|11|12|13|13|13|13|70%|139|
| Floating rate/loans |11|12|12|12|13|11|9|9|9|62%|107|
| High yield/income |17|17|17|18|19|18|18|18|18|56%|124|
| Energy/resources |18|18|18|18|18|14|11|9|9|70%|272|
| Infrastructure/utilities |10|10|10|10|11|11|10|10|10|46%|199|
| Healthcare |6|6|6|6|7|7|7|7|7|61%|172|
| Technology |2|2|2|4|4|6|6|6|6|65%|242|
| Other debt |37|38|38|39|38|39|38|37|37|42%|139|
| Equity/dividend |41|41|41|42|41|41|37|37|37|73%|132|
| Unclear/mixed |81|83|84|89|91|95|92|91|91|—|—|
| **Total** |**352**|**356**|**358**|**373**|**378**|**375**|**340**|**330**|**330**| | |

R² is the median squared correlation of daily fund returns with equal-weight peers, excluding itself. Weekly bp is the median standard deviation of Tuesday-opening-to-Tuesday-opening return differences against those peers. Groups require at least three observations on the date.

### The historical identification problem

`all-assets.json` has no effective dates. These counts are therefore a screening estimate. A strictly historical universe cannot be established from that file alone.

- MCA, NYV and FIV have conflicting fund and ETF identities. I excluded them.
- 3,970 nonempty price files lack names. One is [MVF, a genuine municipal fund](https://www.sec.gov/Archives/edgar/data/835948/000119312523091766/d462222dncsrs.htm).
- NXQ and NXR disappeared because they [merged into NXP in December 2021](https://www.sec.gov/Archives/edgar/data/883618/000182126822000127/nxp.htm).
- Interval funds, investment trusts, royalty trusts, REITs, ETFs without ETF in their titles and funds changing mandates can all fool the screen.

Before locking, build dated membership from the [SEC's historical closed-end fund lists](https://www.sec.gov/data-research/sec-markets-data/closed-end-fund-information), contemporary filings and exchange notices. Use only information published by each decision date. Identify funds by CIK and dated ticker. Carry mergers through their actual exchange terms.

## 2. Liquidity and independent bets

`lab/stocks/fetch-daily.js` reveals an important limitation. Dividend-adjusted close times volume understates historical dollars. The separate `dollars/` cache contains true dollar volume for only 34 candidates, biased toward busy funds.

| Median daily measure | All candidates | National municipal |
|---|---:|---:|
| Shares | 67,433 | 64,241 |
| Adjusted dollar proxy | $537k | $589k |
| Estimated actual dollars | $930k | $860k |
| Lower quartile estimate | $410k | $440k |

I estimated missing dollars using each day's median adjustment ratio among covered funds. For municipals, withholding each of the seven covered names gave 2.4% median absolute error. Smaller funds remain unverified. Use actual split-only data before imposing liquidity eligibility.

Across 302 classified funds, median daily R² was 61%, weekly residual scatter 138 bp.

The 66 national municipals supplied 25,491 weekly fund observations. Their residual correlation matrix gives roughly **22–26 independent directions** per period, using the participation ratio with allowance for sampling noise.

However, hedging ten municipal funds against one municipal ETF leaves average shared correlation around 0.46. Ten positions therefore behave like **1.9 independent bets**. The judge gets one observation each week.

## 3. One proposed rule

[Koutmos and Tucker](https://ideas.repec.org/a/spt/fininv/v2y2013i3f2_3_7.html) found slow, correlated municipal discount reversion. [Hughen, Mathew and Ragan](https://doi.org/10.61190/fsr.v14i3.4827) found stronger evidence for buying widening discounts than shorting narrowing ones. Both concern actual discounts. Our price-only substitute remains unproven.

- **Universe:** national tax-exempt municipal CEFs only. Require 22 consecutive positive-volume sessions and at least 20 eligible funds.
- **Signal:** each Tuesday before opening, rank the adjusted 20-session return ending two sessions before entry, minus the equal-weight return of the remaining eligible funds. Skip the intervening session. Break ties alphabetically.
- **Positions:** buy the ten lowest, 5% of gross capital each. Short 50% in [MUB](https://www.ishares.com/us/products/239766/ishares-national-amtfree-muni-bond-etf). This avoids borrowing individual CEFs.
- **Execution:** primary opening auction, next session if Tuesday is closed. Rebalance weekly, net unchanged holdings. Unfilled entries remain cash. Missing exits require actual executable prices and corporate-action accounting.
- **Costs:** 20 bp each way per CEF dollar exchanged, 3 bp for MUB, 2% annual combined financing and borrowing on short dollars. Include distributions on both legs.
- **Rival:** equal weight every eligible municipal CEF with the identical MUB hedge, schedule and cost accounting.
- **Judge:** one-sided, four-week blocks.

The monthly [EDGE spread estimator](https://github.com/eguidotti/bidask) gives a median municipal full spread of 27.8 bp across 5,871 fund-months. This is an indirect estimate. Actual opening quotes need checking.

Measured weekly name replacement is 47.2%, implying approximately **11.4 bp weekly friction** on gross capital including financing, before small weight adjustments.

## 4. How much must it earn?

I used unconditional fund covariance and scatter, without selecting subsequent outcomes. Estimated weekly portfolio scatter is 58.5 bp initially and 63.5 bp subsequently. Scatter against the rival is 16.5 and 19.2 bp.

The following are required **true weekly gains after costs**, in bp, estimated from 650,000 synthetic simulations with correlated net and rival comparisons, four-week blocks and the judge's tie allowance.

| Mark | Weeks | ⅓ chance | 80% chance |
|---|---:|---:|---:|
| 2016–21, 5% | 307 | 4.1 | 8.4 |
| 2022–24, 0.625% | 156 | 11.0 | 17.7 |
| Combined, 0.1515% | 463 | 7.3 | 10.9 |
| **All marks together, zero-gain rival** | **463** | **11.2** | **17.7** |
| Required improvement over rival alone | 463 | 3.4 | 5.4 |

If the rival earns 8 bp weekly, clearing everything requires approximately 12.7 or 17.7 bp respectively.

These are planning estimates under Gaussian noise and independent weekly innovations. Persistent losses, unusual weeks and concentration among laggards could raise them materially. Actual studentized bootstrap power remains unknown.

## 5. What could fake a pass?

- **False discount changes.** Check historical NAVs, leverage, duration, credit quality and distribution cuts.
- **Stale prices and bid-ask bounce.** Reconstruct auction prints and executable quotes. Check delayed execution.
- **Survivorship and duplicated histories.** Reconcile dated identities, merger proceeds and delistings.
- **Common shocks.** Report results excluding March 2020, the largest weeks and each major manager individually.
- **Calendar leakage.** Generate scheduled Tuesdays independently of future bars. Test unexpected closures.
- **Selection.** Freeze the dictionary, costs and rule before observing outcomes. Additional variants consume locks.

## 6. One more idea — SPY versus IVV

`data/` contains `cboe`, `deribit`, `equity`, `long`, `macro`, `perp`, `sec`, `spot` and `vision`.

SPY and IVV track the same index. Temporary buying pressure can separate them. [Published intraday research](https://www.sciencedirect.com/science/article/pii/S037842661300232X) documents these discrepancies and their rapid removal.

Consider simultaneous intraday convergence trades using the cheaper ETF against the dearer one.

- **Opportunities:** approximately 251 observation dates annually.
- **Scatter:** opening-to-opening differences had 3.14 bp standard deviation initially and 1.34 bp subsequently.
- **Cost assumption:** 1 bp round trip on gross capital, including execution. [Historical SPY spreads](https://www.etf.com/sections/news/why-trading-spreads-matter-etfs) support low friction.
- **Power:** assuming daily independence and comparable intraday scatter, 0.05 bp true net gives approximately 6% chance of clearing all three net marks. At 0.10 bp, approximately 67%.
- **Strongest objection:** the median absolute opening difference was only 0.79 bp. Just six exceeded 5 bp in 2022–24. Professionals can remove discrepancies before our orders arrive.

**Verdict: reject the ETF idea.** For municipal funds, obtain dated membership, NAVs and opening spreads before spending a lock. The second-period hurdle is substantial even with hundreds of weekly observations.