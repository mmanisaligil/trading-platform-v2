**Run round 3.** The stock results justify one more experiment. They do not yet establish a tradable edge.  
**Decide at 10:00, enter at 10:30, exit at the closing auction.** Use 10 stocks per side and one fixed model ensemble.  
**My estimate is 3 bp gross per day.** Roughly a 29% chance of exceeding 6 bp and a 0.8% chance of exceeding 16 bp in 2022–2024.  
**Ordinary stock brokerage could change the economics.** Budget 6 bp for research, subject to execution and short availability checks.  
**Protect the unopened period.** Freeze the entire specification, run it once, and keep 2025 onward sealed.

# Round 3 — US intraday stock selection

## 1. Is this the right experiment?

Yes. The most promising finding so far is that a nonlinear model improved the selection of stocks following unusual moves. Its reported 13.4 bp is encouraging. Its p-value tests profitability before costs against zero. It provides much weaker evidence for profitability above 16 bp.

The proposed experiment adds information about how investors respond to yesterday's shock, overnight news and opening liquidity.

There is one important change. Half-hour bars cannot establish that a model observing the completed opening bar could trade at its closing price. Use a scheduled entry at 10:30. This deliberately sacrifices some potential profit for a cleaner test.

| Alternative | Assessment |
|---|---|
| Enter at 15:30 | Interesting academically. Recent estimates of closing-period reversals and continuation are too small to justify making this the primary experiment. |
| Hold overnight | There is substantial evidence of different overnight and daytime return patterns. It introduces gap risk, financing and a different hypothesis. |
| Trade two or three names per side | Greater exposure to earnings surprises, unavailable shorts and individual disasters. The earlier crypto result illustrates the danger. |
| Predict the next 30 minutes repeatedly | The published evidence for short reversals is stronger here. Turnover and execution requirements are much worse. |

A particularly useful comparison comes from [Della Corte, Kosowski and Wang, Table 7](https://doczz.net/doc/8742598/market-closure-and-short-term-reversal---workspace). For S&P 500 stocks in 2011–2014, their overnight reversal earned 36 bp starting immediately after the open, 11 bp starting at 09:31 and 4 bp starting at 09:45, on their portfolio convention. Almost all of the apparent opportunity disappeared within 15 minutes.

## 2. The 19 inputs I would lock

### Definitions

Use adjusted prices consistently. All returns below are logarithmic unless specified otherwise. Subscript \( -1 \) means the previous trading day.

- \(C,O,P,T,F\) are the close, open, last available premarket price before 09:30, opening half-hour close and 15:30 price.
- \(r=\ln(C/C_{-1})\), \(g=\ln(O/C_{-1})\), \(h=\ln(T/O)\), \(d=\ln(C/O)\).
- \(l=\ln(C/F)\) and \(a=\ln(F/P_{10:30})\).
- \(s_n\) is the sample standard deviation of the previous \(n\) daily returns.
- \(\beta\) is the slope of daily stock returns on SPY returns over 60 completed sessions.
- \(N(x)\) is the equal-weighted mean of \(x\) for the ten other eligible stocks with the highest trailing 60-day correlation of market-adjusted daily returns. Recompute monthly using prior data.
- \(u=r-N(r)\). Historical peer returns use the peer set known on the date in question.
- \(v=\ln[V_{09:30–10:00}/\operatorname{mean}_{14}(V_{09:30–10:00})]\), using previous sessions in the denominator.

The peer measure is a substitute for sector classifications, which are absent from the stated inventory. A historical industry classification would be preferable if subsequently available.

### Evidence map

The published effects below belong to the original authors' portfolios and horizons. They cannot be added together. A positive sign means higher values should predict higher returns. A question mark indicates a weak prior.

| # | Input and exact formula | Sign | Published evidence and effect size | Evidence after 2015 |
|---|---|:---:|---|---|
| 1 | Yesterday's shock \(r_{-1}/s_{20,-2}\) | − | A. One-day reversals are particularly strong among volatile stocks. Your original fixed rule earned 4.7 bp gross. | A includes 2021. Your result includes 2016–21. |
| 2 | Yesterday's peer-relative return \(u_{-1}\) | − | A. Industry-relative performance improves isolation of temporary price pressure. No matching intraday estimate. | Pooled through 2021. |
| 3 | Five-day residual \(\sum_{k=1}^{5}u_{-k}\) | − | A. Five-day reversals in the highest volatility group were over twice as large as the lowest after two weeks. | Pooled through 2021. |
| 4 | Volatility \(s_{63}\) | Context | A. Higher volatility produces faster initial reversal. No unconditional directional forecast. | Pooled through 2021. |
| 5 | Premarket move \(\ln(P/C_{-1})\) | −? | B. A 09:29 signal earned 34 bp entering immediately after the open, falling to 4 bp at 09:45. | Unverified at 10:00. |
| 6 | Opening gap \(g\) | −? | C. Positive and negative overnight jumps were followed by −2.07 and +3.10 bp respectively during the first 30 minutes. | D finds considerable weakening among large stocks. |
| 7 | Opening return \(h\) | − | E. Recent raw 30-minute loser-minus-winner spread averaged 0.45 bp over the next interval. | Yes, very small. |
| 8 | Opening residual \(h-N(h)\) | − | F. Original factor-residual strategy reported 7.70% annualized per recurring half-hour interval. A simpler peer residual may capture less. | G finds 4.38 bp gross per selected two-hour formation. |
| 9 | Opening volume surprise \(v\) | Context | H. Five-minute breakout returns improved from −0.02 to +0.08 units of initial risk when relative volume exceeded one. | Yes, 2016–23. |
| 10 | High-volume opening move \(h\,1[v>0]\) | +? | H. The 30-minute high-volume breakout earned only 2.3% annualized after modeled commissions. Continuation may offset reversal. | Weak, 2016–23. |
| 11 | Yesterday's closing return \(l_{-1}\) | + | I. S&P 500 closing-period decile spread was 9.42 bp. | J reports about 2.28 bp for the US. |
| 12 | Earlier closing returns \(\frac14\sum_{k=2}^{5}l_{-k}\) | + | I. Closing-period NYSE spreads at lags 2–5 were approximately 3.5–6.5 bp. | Persistence at these exact lags unverified. |
| 13 | Quiet-gap continuation \(l_{-1}1[|g|<0.02]\) | + | J. Continuation was stronger following small overnight moves. Separate US incremental effect unavailable. | Yes, 2021–23. |
| 14 | Yesterday's matching daytime window \(a_{-1}\) | +? | I. Same-clock continuation averaged 0.98 bp per middle half-hour for S&P stocks. | J finds little continuation outside the close. |
| 15 | Prior daytime performance \(\sum_{k=1}^{21}d_{-k}\) | + | K. Daytime winner-minus-loser daytime alpha was +2.41% monthly. | L supports the pattern in pooled data through 2021. |
| 16 | Prior overnight performance \(\sum_{k=1}^{21}g_{-k}\) | − | K. Overnight winner-minus-loser daytime alpha was −3.02% monthly. | L finds sensitivity to overnight jumps. |
| 17 | Peer daytime performance \(N(\sum_{k=1}^{21}d_{-k})\) | + | M. Connected-stock daytime signal earned +0.96% monthly during subsequent daytime sessions. | Pooled through 2021. |
| 18 | Peer overnight performance \(N(\sum_{k=1}^{21}g_{-k})\) | − | M. Connected-stock overnight signal earned −1.43% monthly during daytime sessions. Industry links had similar signs. | Pooled through 2021. |
| 19 | Market exposure \(\beta\ln(T_{\rm SPY}/C_{{\rm SPY},-1})\) | +? | N. SPY's previous-close-to-10:00 return predicted its last half-hour with 1.6% sample \(R^2\). The stock-level interaction is an extrapolation. | O finds fading predictability. |

### Sources and limits

| Key | Source, sample and qualification |
|---|---|
| A | Dai, Medhat, Novy-Marx and Rizova, [Reversals and the Returns to Liquidity Provision](https://www.academia.edu/97896466/Reversals_and_the_Returns_to_Liquidity_Provision), 1973–2021, Figure 2. Daily and longer horizons. [Published article](https://rpc.cfainstitute.org/research/financial-analysts-journal/2024/reversals-and-the-returns-to-liquidity-provision). |
| B | [Della Corte et al.](https://doczz.net/doc/8742598/market-closure-and-short-term-reversal---workspace), S&P transaction-price experiment, 2011–14. |
| C | Stübinger and Schneider, [Mean-Reverting Overnight Price Gaps](https://www.mdpi.com/1911-8074/12/2/51), S&P 500, 1998–2015, Table A1. At 390 minutes neither average was significant. |
| D | Branch and Ma, 2011–17, [CXO research summary](https://www.cxoadvisory.com/calendar-effects/recent-overnight-intraday-stock-return-correlations/). Summary only. |
| E | [Deep Wave Research](https://www.deepwave.ca/research/cross-sectional-intraday-reversal/), 2018–25, Tables 4–5. Independent online study using an index membership proxy. |
| F–G | Brogaard, Han and Kim, [working paper](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4731947), original version July 1996–December 2022. Original results and the 2017–May 2026 replication from [Finance Paper Mill's public research brief](https://financepapermill.com/research/intraday-residual-reversal). Summary only. The replication uses current constituents and a volatility filter. |
| H | Zarattini, Barbon and Aziz, [opening-range study](https://studylib.net/doc/27769503/swiss-finance-institute-research-paper-series), 2016–23, Figure 4 and Table 3. Includes smaller stocks, stops and different sizing. |
| I | Heston, Korajczyk and Sadka, [Intraday Patterns in the Cross-section of Stock Returns](https://onlinelibrary.wiley.com/doi/full/10.1111/j.1540-6261.2010.01573.x), 2001–05, Tables IV–V and S&P subsample. [HTML text](https://studylib.net/doc/27678725/the-journal-of-finance---2010---heston---intraday-pattern...). |
| J | Schlie and Zhou, [international replication](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4934543), August 2021–May 2023. [Numerical summary](https://paperswithbacktest.com/strategies/interday-cross-sectional-momentum-global-evidence-and-determinants) only. |
| K–L | Lou, Polk and Skouras, [A Tug of War](https://www.sciencedirect.com/science/article/pii/S0304405X19300650), 1993–2013. [Overnight information shocks extension](https://www.sciencedirect.com/science/article/pii/S1544612325018458), 1993–2021. Publisher excerpts. |
| M | Wang, [Decoding Momentum Spillover Effects](https://www.cambridge.org/core/journals/journal-of-financial-and-quantitative-analysis/article/decoding-momentum-spillover-effects/EB6BE5A096753108881E1514E54035DF), 1992–2021, Table 4 and Figures 5 and 7. Main numerical results use shared analysts. |
| N–O | Gao et al., [Market Intraday Momentum](https://www.sciencedirect.com/science/article/pii/S0304405X18301351), 1993–2013, publisher excerpt. [Later SPY/QQQ study](https://www.mdpi.com/2227-9091/12/11/180), 2007–18. |

**The evidence is thinner than the feature count suggests.** I could not verify 19 independently profitable signals for the specific 10:00-to-close window. Several results are conditional, several concern other horizons, and a sample ending after 2015 does not establish persistence in a separately tested recent period.

The most important inputs are 1–3, 8, 11 and 15–18. I would omit Treasury changes, technical oscillators and additional market indicators. A common market return cannot rank stocks by itself.

## 3. Exact experiment

### Universe and clock

1. Reconstruct the 500 busiest US common stocks each morning, using the previous session's dollar turnover from the full daily database. Assume this is the original definition of busiest. Include subsequently delisted securities. Exclude funds and stocks whose previous actual price was below $5.
2. Require 63 complete prior sessions. A missing premarket observation receives the day's median feature value. Require valid regular-session opening data.
3. At 10:00 New York time, freeze all information through 09:59:59. Use the exchange calendar, including daylight saving. Skip scheduled shortened sessions.
4. Enter at the first regular trade of the 10:30 bar. Submit the closing order at 15:40 for the official auction. A [broker's documented closing-order rules](https://docs.alpaca.markets/us/docs/orders-at-alpaca) illustrate why the exit must be arranged early.

The 10:30 price remains a historical execution proxy. Confirm that the data provide the required opening print and official close. A bar's last trade is insufficient evidence of an auction fill.

### Target and loss

Use the simple return \(R_i=C_i/P_{i,10:30}-1\).

The training target is

\[
y_i=\operatorname{clip}\left(R_i-\frac{1}{n}\sum_j R_j,-0.08,0.08\right).
\]

Minimize mean squared error, giving every date equal total weight.

This estimates expected relative returns. The training cap limits the influence of exceptional observations. **Never cap realized portfolio returns.**

### Training

- Convert each input to its daily cross-sectional percentile, centered on zero.
- Fit one ridge regression and one squared-error gradient-boosted tree model.
- Ridge penalty of 0.01 with mean squared error and an unpenalized intercept.
- Trees of maximum depth three, 100 rounds, learning rate 0.05, minimum 500 observations per leaf. Use all rows and features, with 64 histogram bins.
- Average the two models' daily prediction percentiles with equal weights.
- Refit monthly using the latest 756 completed sessions. Use 2016–18 for initial training and 2019–21 for development checks. Discard the latest completed session at each refit as an additional buffer.
- Freeze the configuration before generating any 2022–24 results. Earlier validation-period observations may enter subsequent automatic refits.

About 380,000 training rows and 19 columns fit comfortably in the stated memory budget with compact arrays. CPU histogram trees are sufficient.

### Portfolio

Divide eligible names into five groups by trailing beta. Within each group buy the two highest scores and short the two lowest. Break ties by permanent security identifier.

Allocate 5% of gross exposure to each position. That gives 50% long and 50% short. Skip the session if absolute portfolio beta exceeds 0.10. No inverse-volatility sizing, leverage adjustment, stops or additional intraday decisions.

Report daily gross return as

\[
G_t=\tfrac12(\overline R_{\rm long}-\overline R_{\rm short}).
\]

This convention matters. A paper reporting a 10 bp winner-minus-loser spread supplies 5 bp on a fully funded dollar of gross exposure. Deduct one round-trip cost from \(G_t\).

Keep scheduled macro days. Report their contribution separately. Keep earnings days because the inventory supplies no historical company announcement calendar. Flag unusually large gaps and volume shocks for diagnosis. Do not infer an earnings calendar from subsequent price movements.

### Decision rule

Use every scheduled full session, including zero-return days. Calculate a one-sided lower confidence bound on mean daily gross returns using 100,000 circular block-bootstrap samples of 20 consecutive sessions.

Assuming this is test 14, use \(\alpha=0.05/14=0.00357\), or the platform's existing stricter threshold.

The primary pass requires the lower bound to exceed **16 bp**. Report the same bound against 6 bp as a predeclared brokerage feasibility assessment. Require positive net performance in at least two calendar years and no single year contributing more than 70% of positive cumulative profit.

## 4. What can reasonably be expected?

I found no independently verified post-2015 study matching this universe, information cutoff, holding period, model and execution assumptions simultaneously.

The following are useful comparisons.

| Study | Gross | After costs | Interpretation |
|---|---:|---:|---|
| [Kottas, 2026](https://www.mdpi.com/2227-7099/14/9/393), Tables 11–13, March 2022–July 2026 | −4.33 to +7.26 bp/day across four adaptive models | −14.33 to −2.74 bp/day at 10 bp round trip | Calculated from reported annual arithmetic means. Nasdaq, long-only, open-to-close. Historical survivorship limitation. |
| Same study, single strongest pseudo-Huber pick | +28.27 bp/day | +18.27 bp/day modeled | Selected extreme result. Gross annualized volatility 89.5%, maximum drawdown 86.5%. Negative geometric returns in 2024, 2025 and 2026. |
| [Deep Wave, 2018–25](https://www.deepwave.ca/research/cross-sectional-intraday-reversal/) | +0.45 bp per 30-minute formation | −3.01 bp per formation at 2 bp cost | Repeated long-short spread, approximately ten formations daily. Most predictability disappeared with delayed execution. |
| [Finance Paper Mill replication, 2017–26](https://financepapermill.com/research/intraday-residual-reversal) | +4.38 bp per two-hour formation | −11.06 bp under its spread scenario | Equivalent to +2.19 and −5.53 bp per gross dollar. Selected high-volatility days. |
| [Liu and Stentoft, December 2026](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7758639), 2005–25 | Tree prediction \(R^2\) of 1.12% | Best deep network net Sharpe 7.14 | Abstract and [research summary](https://tradingstrategy.ai/docs/learn/machine-learning.html) only. Five-minute forecasts, 187 inputs including quotes. Profits concentrated in less liquid stocks. No comparable recent daily estimate. |

The decay is substantial. Same-clock US closing continuation appears to have fallen roughly 75% between the early and recent studies. A separate [November 2026 pre-registered working paper](https://arxiv.org/abs/2611.09286), abstract only, reports that full-index closing reversal fell from 3.40 bp to 0.74 bp between its earlier and later comparison periods. The difference missed its predeclared significance threshold.

### My probability estimate

I would discount the original 13.4 bp heavily for selection across experiments, the lost opening interval, the changed holding period and possible decay.

My subjective prior for the new book's true daily mean is a normal distribution centered on 3 bp with a standard deviation of 5 bp. Assume another 2 bp of sampling error for its three-year realized mean, corresponding roughly to 55 bp daily portfolio volatility over 750 independent sessions.

These are judgment calls, not measured parameters.

| Assumed true-mean prior center | Probability observed mean exceeds 6 bp | Probability observed mean exceeds 16 bp |
|---|---:|---:|
| 0 bp | 13% | 0.15% |
| **3 bp** | **29%** | **0.79%** |
| 6 bp | 50% | 3.17% |

The calculation uses a predictive standard deviation of \(\sqrt{5^2+2^2}=5.39\) bp. The probability of clearing the statistical pass rule is lower still.

## 5. What execution really costs

### Ordinary US shares

The best broad evidence I found is the SEC's [retail execution study, Tables 7 and 9](https://www.govinfo.gov/content/pkg/FR-2023-01-03/html/2022-27617.htm). It covers marketable orders routed through retail brokers in Q1 2022. Its percentages measure **effective half-spreads**. Double them for an approximate round trip with similar execution on both sides.

| Stock group | Average one-way cost | Implied round trip |
|---|---:|---:|
| S&P 500, retail wholesalers | 0.67 bp | 1.34 bp |
| S&P 500, exchanges | 1.52 bp | 3.04 bp |
| S&P 500 below $30, wholesalers | 1.18 bp | 2.36 bp |
| High-volume non-index stocks, $30–100 | 2.64 bp | 5.28 bp |
| High-volume non-index stocks below $30 | 8.84 bp | 17.68 bp |

The S&P wholesale sample received price improvement on 93.33% of executed share volume. Improvement is already reflected in the effective costs.

These are historical averages. The strategy deliberately selects unusual stocks. It may encounter materially wider spreads. Closing auctions also have different mechanics.

[Schwarz et al., Journal of Finance, 2025](https://onlinelibrary.wiley.com/doi/full/10.1111/jofi.13467) placed about 85,000 orders across six brokerage accounts in 2021–22. Average round-trip costs varied from 7.2 to 46.2 bp across their broader stock sample. Their S&P subset was substantially cheaper. Broker choice matters.

### Additional charges at December 2026

| Component | Cost or constraint |
|---|---|
| Commission | Zero for qualifying direct retail stock orders at brokers such as [Alpaca](https://alpaca.markets/support/commission-clearing-fees). |
| SEC fee | [$20.60 per million sold](https://www.sec.gov/rules-regulations/fee-rate-advisories/2026-2), equivalent to 0.206 bp before broker rounding or waivers. |
| FINRA trading activity fee | Normally $0.000195 per share during 2026. [Suspended October–December 2026](https://www.govinfo.gov/content/pkg/FR-2026-09-23/html/2026-19392.htm). Assessment resumes January 2027. |
| Borrow | [Alpaca's published terms](https://docs.alpaca.markets/us/docs/margin-and-short-selling) specify zero borrow and locate charges for easy-to-borrow shares for direct trading users. Hard-to-borrow shares can require nonrefundable locates. |
| Financing | Same-day liquidation avoids ordinary overnight margin interest under those terms. |
| Small orders | A one-cent charge on a $50 order costs 2 bp. Broker rounding and pass-through policies matter. [Example fee schedule](https://robinhood.com/us/en/support/articles/trading-fees-on-robinhood/). |

My planning range is **2–6 bp round trip** for genuinely liquid, easy-to-borrow names under favorable retail execution. Stress at 10 and 16 bp. The actual selected portfolio could cost more.

### Minimum equity and small accounts

As of December 2026, the answer depends on the broker's implementation of [FINRA Regulatory Notice 26-10](https://www.finra.org/rules-guidance/notices/26-10).

- The new intraday margin regime became effective June 4, 2026. Firms can transition through October 20, 2027.
- Brokers still using the old regime generally require $25,000 for pattern day traders. The [traditional classification](https://syndication.finra.org/content/am-i-pattern-day-trader) includes four or more day trades within five business days exceeding 6% of account trades.
- Migrated firms remove that special $25,000 threshold. [FINRA's explanation](https://syndication.finra.org/content/understanding-new-intraday-margin-requirements) retains $2,000 minimum equity for leveraged trading. House requirements can be higher.
- [Alpaca implemented the change](https://alpaca.markets/blog/finra-retires-the-pdt-rule-introducing-alpacas-new-intraday-margin-framework/) and [requires $2,000 for shorts](https://alpaca.markets/support/determine-margin-account). Its [fractional orders cannot open shorts](https://docs.alpaca.markets/us/docs/fractional-trading).

At $2,000 gross exposure, the proposed book allocates $100 per stock. Many US stocks cost more than that per share. Exact implementation is therefore impractical at that size with whole-share shorts.

A cash account permits fully paid intraday purchases using settled funds under [T+1 settlement](https://syndication.finra.org/content/frequent-intraday-trading-understanding-basics). It cannot reproduce this short book.

### Stock perpetual contracts

A 10 bp gross advantage leaves zero to −6 bp under the supplied 10–16 bp round-trip estimate.

There are cheaper promotional schedules. [Bybit's August 2026 announcement](https://announcements.bybit.com/en/article/trade-tradfi-perpetual-contracts-with-discounted-fees--artb2fe3d16ab53/) reduced regular taker fees from approximately 5.5 to 2.75 bp each way on eligible traditional-asset perpetuals. That leaves 4.5 bp from a 10 bp edge before spreads, slippage, tracking differences and [funding](https://www.bybit.com/en/learn/derivatives/trade-stock-perpetuals). [Jurisdiction restrictions apply](https://www.bybit.com/en/help-center/article/Service-Restricted-Countries).

**The most credible access route for a 10 bp edge is commission-free stock brokerage with the new margin regime, easy borrow and sufficient equity for whole-share diversification.** Below $2,000, I found no verified route that reliably reproduces this exact book at low cost.

## 6. The three most likely ways to fool ourselves

| Failure | Mandatory check |
|---|---|
| **1. Look-ahead through data construction.** Today's volume determines membership, a bar timestamp means something unexpected, or future adjustments change eligibility. | Reconstruct membership from the complete daily database. Verify coverage against the 1,185-name archive. Audit one development session end to end. Delete all observations after 10:00 and verify identical predictions. Check split-adjusted volume, historical prices and delisted identifiers. |
| **2. Profits exist only in impossible fills or unavailable shorts.** The model selects stale prints, wide spreads and securities under short restrictions. | Preserve the 10:30 delay. Report long and short contributions separately. Obtain historical quotes, auction prices and borrow records before claiming executable profitability. Account for [Regulation SHO's 10% circuit breaker](https://www.sec.gov/investor/pubs/regsho.htm). Never silently discard failed exits, halts or extreme losses. |
| **3. Selection and regime dependence masquerade as learning.** One model, year or small group of stocks generates the result. | Lock the specification and software version before validation. Report daily block-bootstrap uncertainty, each calendar year, top five contributors, results excluding the best five days, and the original four-input model on identical dates and execution. Treat these as diagnostics. Do not promote whichever variant wins. |

## Final judgment

The experiment is worth running because the earlier stock evidence is sufficiently interesting and the incremental research cost is modest.

I would expect it to fail the 16 bp hurdle. A stable result between 6 and 10 bp would still be economically interesting enough to justify a separate investigation of actual stock-broker execution.

The most valuable outcome of round 3 is a trustworthy measurement of how much of the original stock signal remains after the opening auction, realistic delay and diversification. Keep 2025 onward available to confirm that finding independently.