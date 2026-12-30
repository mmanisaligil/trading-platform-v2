# Round 14 — Funding gaps between Binance and Bybit

**Recommendation: collect and audit the data, but hold off on locking the test.** The funding difference is real in principle. The danger is that the largest differences occur precisely where holding the hedge is most expensive or most dangerous.

I checked the repository, local coverage and exchange documentation. I calculated no trading returns or accumulated funding differences. No files were changed.

## 1. Data plan

### What we already have

I counted 930 Binance hourly files, 860 with observations and 670 nonempty files after the existing coin exclusions. The earliest cached hourly observations are January 2020. The archive ends on August 31, 2026.

Another session is already collecting Bybit data. I checked its partially populated cache.

| Observation | Implication |
|---|---|
| Bybit BTC starts March 25, 2020 | Allow 90 days before trading |
| 119 of 198 nonempty Bybit histories had funding records before their first candle | Require independently verified trading dates |
| Bybit 0G had 3,852 one-hour gaps between settlements, 1,140 four-hour gaps and two two-hour gaps | A fixed eight-hour schedule is unsafe |
| At the August 31, 23:00 UTC candle close, 1000PEPE prices differed by 2.25 bp | Units appear consistent at that instant |
| Binance ANT had 1,367 hourly rows after its last trade | The final candle date cannot establish tradability |

ANT's last actual trade agrees with [Binance's April 1, 2024 settlement notice](https://www.binance.com/en/support/announcement/detail/ce74360a3fd444b2b35da7186f8dd0ad). Its cached Bybit namesake begins in July 2026. They have no overlap.

### Collection

Use the historical symbol directory, dated listing and removal announcements, and individual contract histories. Include terminated contracts. Discover symbols independently of whether a funding request succeeds.

Fetch linear USDT perpetuals only. Obtain hourly traded prices, dollar turnover and mark prices on both exchanges, plus every funding settlement with its original timestamp. Fetch minute prices and marks around simulated executions and ambiguous liquidations.

The following budget deliberately assumes all 860 nonempty Binance histories have matching Bybit contracts throughout their Binance lifetimes.

| Requests | Estimated count |
|---|---:|
| Bybit hourly candles | 15,786 |
| Bybit hourly marks | 15,786 |
| Bybit funding, assuming four-hour intervals | 19,610 |
| Binance hourly marks | 10,663 |
| Binance September 1–3 candle and funding extensions | 1,658 |
| **Total before detailed execution checks** | **63,503** |

Allow another 25,760 requests for scheduled execution checks at full occupancy, plus exceptions and retries. Actual overlap should reduce this budget. Hourly funding increases it.

[Bybit funding](https://bybit-exchange.github.io/docs/v5/market/history-fund-rate) permits 200 records per page, [candles](https://bybit-exchange.github.io/docs/v5/market/kline) and [marks](https://bybit-exchange.github.io/docs/v5/market/mark-kline) permit 1,000. [Binance](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Mark-Price-Kline-Candlestick-Data) permits 1,500 marks.

Every historical request must have an explicit upper bound of **2026-09-03 23:59:59.999 UTC**. Never request an unrestricted recent-data page.

Two problems in the developing `fetch-bybit.js` deserve attention. Line 31 treats error 10001 as a missing contract, although [Bybit defines it](https://bybit-exchange.github.io/docs/v5/error) as a parameter error. Line 59 accepts empty funding files and 90% candle coverage as complete. Neither establishes usable coverage.

### Identity and timing

Build dated records of the underlying project, token address or native chain, contract multiplier, trading rules, migrations and relistings. Match SHIB1000 with 1000SHIB explicitly. Divide quoted prices by the multiplier and multiply contract quantities by it. Never strip numerical prefixes blindly.

Require normalized prices within 1% at decision time and a median absolute difference below 0.5% over the preceding seven days. Quarantine unexplained discrepancies.

Reconstruct funding schedules and caps from dated specifications, notices and actual settlement times. Binance introduced automatic hourly settlement after hitting a cap or floor in May 2025. [Bybit also changes intervals dynamically](https://www.bybit.com/en/help-center/article/Funding-fee-calculation). [Binance rules](https://www.binance.com/en/support/faq/detail/360033525031).

A historical rate is settled information. Make it available 30 minutes after its recorded payment. Preserve milliseconds. Missing payments require investigation, never a zero substitution.

## 2. One rule to register

**Reason.** Persistent differences in borrowing demand may survive because moving collateral between exchanges is costly.

| Item | Fixed rule |
|---|---|
| Universe | Both contracts at least 90 days old, each averaging $5 million daily turnover over 30 days, traded during the last completed hour. Complete preceding seven days of funding and price coverage. |
| Decision | Monday 00:00 UTC, beginning June 29, 2020. |
| Signal | At the decision and eight and sixteen hours earlier, take each exchange's latest known settlement divided by its applicable interval in hours. Take the median of the three signed Binance-minus-Bybit differences. |
| Entry hurdle | Absolute median hourly difference must exceed the four expected execution costs divided by 166 holding hours. This requires persistence sufficient to cover turnover. |
| Selection | Ten largest qualifying absolute differences, alphabetical ties. Short the higher signed payer and buy the other contract. |
| Trading | Enter Monday 01:05 UTC. Close Sunday 23:05 UTC. Use executable minute opens with costs. No intrawweek replacements. |
| Capital | Start with $3,000, split equally between venues. Ten isolated places per venue. Each leg's maximum notional is 8% of the smaller venue balance. Match underlying coin quantities exactly, rounding down to compatible order steps. Skip impossible sizes. |
| Costs | Binance 8 bp per execution above $100 million daily turnover, otherwise 12. Bybit 9 and 13 bp respectively. These are assumed taker-plus-slippage budgets. Raise them whenever documented historical fees require it. |
| Margin | Allocate one-tenth of each venue's balance to each isolated place. No borrowing, cross-margin, automatic replenishment or inter-exchange transfers. Recalculate sizes from actual balances each Monday. |
| Stop | When either leg's equity falls to half its allocated margin at an hourly close, unwind both at the next five-minute boundary. |
| Liquidation | Check adverse intrahour marks against historical maintenance requirements, including funding debits. Liquidation takes precedence over the stop. Lose the affected isolated balance and close the surviving leg at the first executable minute after detection. |
| Delisting | Close both at the first scheduled execution opportunity following a public removal notice. Unexpected suspension uses actual compulsory settlement for the trapped leg. Missing evidence that prevents valuation invalidates the test. |

Funding is booked separately at each venue's settlement mark and actual held quantity. Price changes on both contracts count, including changes in their price difference. The existing `panel.js:92` trade-open approximation is insufficient here.

Charge Treasury bills on **all** book capital, including empty places, using the latest known DTB3 observation and `carry.js:158` conversion. Assume USDT remains worth one dollar and disclose that risk.

Return one `BOOK` observation every complete calendar week, including idle weeks. Use `side: 1`, `datesKnown`, `base: bill + cost` and `block: 26`, following T15's half-year funding cycles. The judge automatically shortens blocks when samples are small.

## 3. How large must the gain be?

There are 183 complete first-period weeks and 139 second-period weeks. The effective bootstrap blocks are 22, 17 and 26 weeks respectively.

I assumed **40 bp weekly book scatter**, Gaussian shocks and 0.30 correlation between consecutive weeks. This is a planning assumption informed by T15's reported uncertainty. Matching perpetuals should remove substantial directional risk, while venue divergence and squeezes remain.

I used synthetic noise, jointly testing the three required marks, then checked the thresholds with 10,000 fresh simulations using the judge's adaptive resampling and tie treatment.

| Desired chance | Required weekly gain above bills | After-cost gain assuming bills of 8 bp/week | Simulated chance, 95% interval |
|---|---:|---:|---:|
| One in three | **13.0 bp** | 21.0 bp | 34.2% [33.2–35.1%] |
| Four in five | **20.3 bp** | 28.3 bp | 79.9% [79.1–80.6%] |

The marks were 0.05, 0.00625 and 0.0015625. These are approximate minimum true gains under the assumed distribution. Doubling scatter doubles the required excess. Rare catastrophic losses could make this calculation optimistic.

## 4. Five ways to pass falsely

| Failure | Check |
|---|---|
| Wrong coin, multiplier or surviving contracts only | Reconstruct dated identities independently and reconcile every disappearance. |
| Knowing a payment or schedule change early | Change future timestamps, rates, listings and caps. Earlier decisions must remain identical. |
| Collecting funding while ignoring widening price differences | Reconcile both legs independently against settlement marks and executable prices. |
| Surviving an impossible squeeze | Replay isolated balances, maintenance, forced deleveraging, delayed hedge exits and failed orders. Never transfer unrealized profits between venues. |
| One exceptional episode creates significance | Report concentration by coin, venue and month. Remove the strongest episode diagnostically and test the judge on persistent, negatively skewed synthetic noise. |

**Competition is formidable.** Even [Hummingbot released a public cross-exchange funding strategy](https://hummingbot.org/release-notes/1.27.0/) in 2024. Professional desks pre-position collateral, monitor rates continuously, negotiate fees and hedge immediately. [Industry research](https://tokeninsight.com/en/research/market-analysis/crypto-fund-101-funding-fee-arbitrage-strategy) describes the additional risks and limited capacity of cross-venue trading.

What remains is likely concentrated in small contracts, temporary dislocations and situations where withdrawals or hedging are difficult. A small account has a capacity advantage there and a serious execution disadvantage.

## 5. Better structural candidate

**Bitcoin spot against a fixed-expiry quarterly future**, previously proposed in round 9.

Buy Bitcoin and sell matching dated futures when the observable premium covers trading costs, bills and a safety reserve. Expiry supplies a contractual convergence mechanism. Future funding persistence is unnecessary.

- **Frequency:** Up to four independent opportunities annually.
- **Cost:** Budget 40 bp round trip on matched notional.
- **Data:** Binance public spot and individual coin-margined quarterly archives. [Contract specifications](https://www.binance.com/en/blog/futures/421499824684900660).
- **Strongest objection:** Far too few independent expiries for the present judge. Exchange and collateral risks remain substantial.

I prefer its economic mechanism, but would not spend a counted test on it either.