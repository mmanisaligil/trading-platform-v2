<!-- Codex gpt-6.3-astra, effort high, headless, 2026-12-29. Unedited output of an independent research job. Its claims are reviewed in MASTER-REPORT.md. Not a decision. -->

# New stock strategies for Binance perpetuals

**Recommendation — keep the $50 account out of stock trading for now.**  
Extreme intraday reversals have the strongest published gross returns, but manual execution may miss most of them.  
Earnings-related premarket information and temporary perpetual mispricing deserve separate investigations.  
The existing gap strategy could barely break even with cheaper execution, even under generous assumptions.  
None of the three new candidates has convincing evidence of profitability at the trader’s actual costs.

## 1. What a trade must earn

**Project evidence.** I reviewed `ROADMAP.md`, `DECISIONS.md`, `STAT-HARDENING-FINDINGS.md`, both stock P2 documents, `src/stocks/universe.js` and `src/stocks/sizing.js`. The frozen universe contains 60 instruments, including four exchange-traded funds (ETFs). Its selection favours surviving, popular companies.

I ran no return backtests, opened no sealed data and changed no repository files.

**My calculations.** One basis point (bp) is 0.01%. I use the registered 3 bp slippage allowance per market fill, including spread.

| Execution | Round trip | Cost on $30 |
|---|---:|---:|
| Market entry and exit | 16 bp | $0.048 |
| Maker entry, market exit | 10 bp | $0.030 |
| Two maker fills | 4 bp | $0.012 |
| Market both ways, 8 bp half-spread plus 1 bp slippage each | 28 bp | $0.084 |
| Market both ways, registered 1.5× stress | 24 bp | $0.072 |

Funding is additional. The supplied median is zero. A 2% payment costs $0.60, equivalent to 12.5 ordinary round trips.

[Binance’s October 2026 rules](https://www.binance.com/en-KZ/support/faq/detail/1b88e951ee42414396b0c3a86ba4be4f) allow four-hour or eight-hour settlement. Check the individual contract. The [December 2026 contract documentation](https://www.binance.com/en-AE/support/faq/detail/fe7dcdf24f1943d98b368f5f9f744398) mentions discounted fees, but its linked fee table returned no records. I retain the supplied rates. These are contract rules, with no historical return sample.

## 2. Ranked research candidates

**My judgment.** The following gross estimates are deliberately conservative planning assumptions, not measured returns. Net estimates subtract 16 bp before funding. Frequencies are estimates for this universe, not historical counts.

| Rank and mechanism | Published evidence | Expected gross → net per trade | Trades/month; holding time | Free data and manual fit | Main failure |
|---|---|---:|---|---|---|
| **1. Extreme intraday shock reversal** — supply liquidity to forced sellers or buyers | Strong historical magnitude, weak modern transfer | 14 → **−2 bp** | 1–3; 40 minutes | Consolidated stock history and Binance quotes. Moderate with alerts | Permanent information shock or recovery before entry |
| **2. Earnings filing plus premarket information** — follow informed trading before slower investors respond | Moderate historical evidence, substantial recent counterevidence | 10 → **−6 bp** | 6–10; up to 5h 55m | Free filings and delayed historical bars. Good scheduled workflow | News already incorporated at open |
| **3. Intraday perpetual premium fade** — oppose temporary leveraged demand | Credible mechanism, no transferable measured edge | 10 → **−6 bp** | 0–2; 30 minutes | Public Binance quotes and index. Requires automated alerts | Index lag, informed trader or persistent demand |

The rankings reflect research value. None clears the economic hurdle on my central assumptions.

### Evidence behind the ranking

**1. Shock reversal.** [Zawadowski and colleagues, Tables 2 and 8](https://arxiv.org/abs/cond-mat/0406696), 2000–2002, found 193 bp raw one-hour rebounds after extreme Nasdaq declines and 149 bp reversals after increases. Buying after a two-minute delay following declines earned 127 bp including the cash-market spread, excluding other costs. The corresponding New York Stock Exchange result was only 26 bp.

At face value, the Nasdaq gross results leave 177 and 133 bp after our costs. They come from unusually turbulent years. [A subsequent Nasdaq-100 study](https://www.sciencedirect.com/science/article/pii/S1062976921000922), January 2014–January 2019, found 31% of extreme one-minute declines reversed in the following minute, before trading costs. My 14 bp estimate assumes most of the opportunity disappears before a human can act.

**2. Filing information.** [Levi and colleagues](https://www.researchgate.net/publication/315340584_Are_Extended_Hours_Prices_Predictive_of_Subsequent_Stock_Returns), [sample and methodology](https://www.cxoadvisory.com/technical-trading/extended-hours-performance-as-stock-return-predictor/), 2006–2014, found extended-hours returns predicted subsequent regular-session returns positively on news days and negatively otherwise. Before costs. The accessible material did not disclose a usable per-trade magnitude.

The strongest warning comes from [Christensen, Timmermann and Veliyev](https://arxiv.org/html/2601.08962v2), 2008–2020. Immediate earnings trading earned 180 bp frictionless and 72 bp crossing spreads. After five seconds it earned 41 bp. During 2016–2020 the spread-adjusted result became insignificant. Their experiment concerns immediate after-hours trading, so it does not directly settle next-session drift.

**3. Premium fade.** Binance’s [December 2026 pricing rules](https://www.binance.com/en-AE/support/faq/detail/fe7dcdf24f1943d98b368f5f9f744398) use external constituent prices during regular hours. This creates an observable reference against which impatient perpetual traders might overpay. There is no verified historical gross return for this proposed trade. Recovering one quarter of a 40 bp premium earns 10 bp. Recovering half earns 20 bp and leaves just 4 bp before funding and underlying price movement.

## 3. Three proposed registrations

These are specifications for future approval and testing. Nothing has been registered or run.

### Common protocol

Use `us-eq-v1`, New York time, full sessions only. Apply P2’s history and coverage rules. Exclude BNC, MSTR, CRCL, COIN, BMNR and HOOD to avoid the identified funding tail.

Use one position per ticker daily, $30 maximum notional, five slots, earliest signal first, alphabetical ties. Require two quantity steps and the venue minimum. Skip quoted half-spreads above 2 bp when quotes exist.

Risk **R** is the initial stop distance. Take half at 1R, half at 2R, move the remaining stop to entry after the first target. Stop wins ambiguous bars. Fill gaps at executable prices. Exit by 15:55. Charge P2 fees, slippage and funding, with actual funding where available. Report a separate all-market-exit stress case.

### 1. Extreme shock reversal

- **Universe:** Individual companies only.
- **Signal:** Every five minutes from 10:30 through 14:55, calculate the previous 60-minute percentage return. Its absolute value must exceed both 4% and eight times the mean absolute return over the identical clock interval during the preceding 60 complete sessions.
- **Entry:** First qualifying event only. Trade against the move at the open 20 minutes later, allowing for free consolidated-feed latency and manual action. No second confirmation.
- **Stop:** 2% from entry. Force exit 60 minutes after signal.
- **Control:** Same ticker, direction, clock time and risk on random non-event sessions within 60 sessions either side. Preserve date clustering.
- **Cheapest kill:** Count qualifying independent dates before calculating any profits. Fewer than 563 makes the planned detection target unattainable on that sample.

This deliberately tests whether a slow trader can capture the remaining recovery.

### 2. Earnings filing and premarket information

- **Universe:** Individual companies filing United States Form 8-K.
- **Event:** Item 2.02 accepted after the prior regular close and no later than 09:00 today. Use the first qualifying filing per issuer.
- **Signal:** Previous regular close to 09:10, using the last completed five-minute premarket bar, minus the corresponding SPY return. Require an absolute difference of at least 2%. Require trades in each of the last three premarket bars.
- **Entry:** Follow the sign at 10:00 regardless of the opening direction. No opening-range, gap-retention or relative-volume condition.
- **Stop:** 2%. Exit by 15:55.
- **Control:** Same ticker and direction on non-filing days within 60 sessions, matched to the same absolute premarket excess-return bucket, 2–4%, 4–6% or above 6%. Identical exits.
- **Cheapest kill:** Count events with valid timestamps and premarket coverage. Stop if fewer than 1,000 distinct eligible dates or fewer than 90% can be matched.

The [free Securities and Exchange Commission filing archive](https://www.sec.gov/search-filings) records acceptance times and [Item 2.02](https://www.sec.gov/Archives/edgar/data/4515/000000620123000091/0000006201-23-000091-index.htm). [Alpaca’s documentation](https://docs.alpaca.markets/us/docs/market-data-faq) requires a 15-minute delay for free consolidated history. Its [minute-bar documentation](https://docs.alpaca.markets/us/docs/real-time-stock-pricing-data) includes extended-hours trades. These are data-access rules, not return studies. Historical premarket completeness remains unverified.

### 3. Perpetual premium fade

- **Sample:** A new prospective research record beginning after registration. No existing sealed prices.
- **Signal:** Every minute from 10:00 through 15:20, calculate `(bid/ask midpoint ÷ Binance price index − 1) × 10,000`. Require an absolute premium of at least 40 bp, same sign for 60 consecutive one-second observations, quote and index age below two seconds, half-spread at most 2 bp.
- **Entry:** After another 60 seconds, enter only if all conditions still hold. Short positive premiums, buy negative ones. Skip if settlement falls within the next 35 minutes.
- **Stop:** 1%. Force exit after 30 minutes.
- **Control:** Same contract and direction at matching clock times on other dates with absolute premium below 5 bp. Match preceding 30-minute underlying volatility by historical quintile.
- **Cheapest kill:** Collect 60 sessions of synchronized quote availability, premium duration and spread counts without measuring subsequent returns. Fewer than five eligible dates makes a useful sample impractical.

[Binance market-data documentation](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data) exposes index, funding and best-quote fields. Contract-specific synchronization still needs verification. No return sample or costs are implied.

### Power and pass marks

**My calculations.** Charge 52 trials, comprising the previous 49 and these three. Use one-sided significance of 0.05/52 and 80% power. Approximate independent active-day requirement:

\[
n=\left\lceil[(3.11+0.842)\sigma/\delta]^2\right\rceil
\]

| Candidate | Assumed daily standard deviation | Minimum detectable net mean | Minimum independent dates |
|---|---:|---:|---:|
| Shock reversal | 0.90R | 0.15R | 563 |
| Filing information | 0.80R | 0.10R | 1,000 |
| Premium fade | 0.40R | 0.08R | 391 |

These are planning assumptions. Double the volatility and the requirement quadruples. Small positive edges require substantially more observations.

For the first two, use 2016–2024 only. For the third, require 391 active dates across at least three calendar years. Preserve the existing sealed holdout.

Require **all** of the following:

1. Positive net mean with a positive lower 95% confidence bound from four-week block resampling.
2. Matched-control one-sided probability below 0.000962 using 100,000 randomizations.
3. Daily deflated Sharpe ratio at least 0.95, charging 52 trials.
4. Positive results in at least two-thirds of calendar years.
5. Positive expectancy at 1.5 times costs and a profitable five-slot account replay.

Passing earns further independent validation. Insufficient evidence remains inconclusive. No threshold changes after observing returns.

## 4. Existing lead and rejected ideas

**E3 execution arithmetic.** `STOCKS-P2-FINDINGS.md` reports 1,896 trades in 2016–2024, −0.024R net, versus −0.099R random. The reported cost implies approximately +0.075R gross.

Replacing a taker entry with a maker entry saves 6 bp under P2 assumptions.

| Stop distance | Saving | Estimated net if fills were otherwise identical |
|---|---:|---:|
| 1.5% | 0.040R | +0.016R |
| 2.0% | 0.030R | +0.006R |
| 2.7% | 0.022R | −0.002R |

At a 2% stop, just 1.2 bp of adverse selection removes the apparent profit. I would reject E3 as a new strategy and retain it solely as an execution research question.

| Rejected idea | Source measurement and reason |
|---|---|
| Traditional post-earnings announcement drift | [Martineau](https://www.readkong.com/page/rest-in-peace-post-earnings-announcement-drift-critical-7777848), 1984–2019, abnormal returns before costs. Large-stock drift disappeared from 2006. No dependable 16 bp daily surplus. |
| First-half-hour predicts last-half-hour | [Gao et al.](https://www.sciencedirect.com/science/article/abs/pii/S0304405X18301351), 1993–2013, 6.67% annual gross timing return, approximately 2.65 bp daily. Cash-market cost checks passed. Our estimate is −13.35 bp. [Later research](https://www.mdpi.com/2227-9091/12/11/180), 2007–2018 and 2022–2024, reports weakening predictive relationships before costs. |
| Overnight versus intraday momentum | [Lou, Polk and Skouras](https://www.cxoadvisory.com/calendar-effects/momentum-happens-at-night/), 1993–2013, gross monthly long-short return +89 bp overnight and −18 bp intraday. Reopening daily costs about 336 bp monthly per leg. Overnight capture **NEEDS A USER DECISION**. |
| Large-stock intraday cross-sectional momentum | [Komarov](https://www.cxoadvisory.com/momentum-investing/intraday-stock-price-momentum-and-reversal-trading/), 1993–2010, morning winners earned 19.4% annualized gross in the final half-hour, approximately 7.7 bp daily. Losers also rose. Neither pays 16 bp. |
| Volatility-managed index exposure | [Dreyer and Hubrich](https://www.cxoadvisory.com/volatility-effects/managing-volatility-to-suppress-u-s-stock-market-tail-risk/), 1926–2016, gross results show limited risk-adjusted improvement since 1960. Daily round trips consume approximately 40.3% of notional annually. Continuous exposure **NEEDS A USER DECISION**. |
| Index rebalancing and closing auction | [New York Stock Exchange](https://www.nyse.com/data-insights/closing-auction-immediate-market-impact-price-drift-and-transaction-cost-of-trading), 2023 year-to-date, gross Russell 1000 drift of 0.6–1.7 cash spreads. Forced index flows exist, but execution occurs largely after our cutoff. |
| Dealer gamma and leveraged-fund hedging | [Baltussen et al.](https://ideas.repec.org/a/eee/jfinec/v142y2021i1p377-403.html), 1974–2020, 60-plus futures markets, predictive relationship with no usable net stock-perpetual estimate. [Counterevidence](https://www.sciencedirect.com/science/article/abs/pii/S1386418117302604), 2006–2014, finds fund flows reduce mechanical rebalancing. Dealer inventory is unobserved. |
| General news momentum | [Jiang et al.](https://www.cxoadvisory.com/momentum-investing/short-term-news-driven-stock-momentum/), 2000–2012, 40.1% annual gross with five-day holds and professional news timestamps. About 80 bp per five-day rotation against 80 bp for five daily round trips per leg. Original version **NEEDS A USER DECISION**. |
| Analyst revisions | [Global Finance Journal study](https://www.sciencedirect.com/science/article/abs/pii/S1044028323000510), 2008–2020, before-cost target-price drift concentrated near the open. No verified free equivalent to the timestamped FactSet archive or gross edge exceeding 16 bp. |
| Funding harvesting | Supplied median zero, implying −16 bp before directional risk. Exceptional funding payments invite adverse selection. |
| Weekend and premarket perpetual trading | [Binance mechanics](https://www.binance.com/en-AE/support/faq/detail/fe7dcdf24f1943d98b368f5f9f744398), December 2026, no return sample. Premarket prices are smoothed. Weekend reference prices derive from the order book itself. No independent convergence anchor. Weekend-to-open holding **NEEDS A USER DECISION**. |

## 5. What would change my mind?

**Subjective probabilities of finishing the next twelve months positive after costs**, conditional on implementing each rule as specified and taking every eligible trade:

| Candidate | Probability | Why |
|---|---:|---|
| Shock reversal | **40%** | Historically substantial liquidity compensation, offset by speed and rare events |
| Filing information | **30%** | Genuine information-processing delays, with strong evidence of decay |
| Premium fade | **25%** | Plausible dislocations, little evidence that humans can capture them |

These are judgments, not statistically estimated probabilities of a persistent edge. A profitable year could easily arise by chance.

My conclusion would change if a registered candidate survived the stated tests, realistic manual delays and independently observed perpetual execution costs.

**Benchmark:** Compare every candidate against cash and unleveraged buy-and-hold SPY or QQQ, including dividends and actual financing where applicable. A continuous holding benchmark **NEEDS A USER DECISION** for deployment. Do not substitute a daily leveraged perpetual position for that benchmark.

For now, the most valuable next experiment is counting extreme shocks and qualifying earnings filings without measuring subsequent returns. If those counts cannot support the registrations, preserve the holdout and the $50.
