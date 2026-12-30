# Round 15 — Buying SPACs below their cash

**Verdict: worth collecting the missing data, too early to lock.** The identification problem looks solvable. The more serious problems are missing prices, distorted historical prices and the small number of independent market conditions. At 2% annual scatter, even a genuine 2% annual gain beyond bills has only about an 11% chance of passing.

## 1. Finding the companies

There is a better starting point already on disk. The 36 quarterly archives in `data/sec/insiders/` contain the issuer's **original name**, ticker, filing date and footnotes. `names.json` discards much of that information.

I searched the first filings for acquisition and merger companies, founder shares, sponsors, private warrants, business combinations and unit symbols. I reviewed exceptions, corrected ticker spellings and assigned late filings to their IPO years where independently identifiable. For example, [Hunter Maritime](https://www.otcmarkets.com/filing/html?guid=ynC-kpluZfruQOh&id=13387575) listed in 2016 but first appears in our insider records in May 2017. [Brilliant Acquisition](https://www.globenewswire.com/news-release/2020/06/27/2054340/0/en/Brilliant-Acquisition-Corporation-Announces-Closing-of-40-Million-Initial-Public-Offering.html) listed in 2020 and first appears in 2022.

| IPO year | Known | Likely issuers | Price coverage | Discovery only |
|---|---:|---:|---:|---:|
| 2016 | 13 | 13 | 7 | 2 |
| 2017 | 34 | 34 | 27 | 6 |
| 2018 | 46 | 46 | 35 | 5 |
| 2019 | 59 | 59 | 47 | 7 |
| 2020 | 248 | 248 | 192 | 52 |
| 2021 | 613 | 612 | 275 | 327 |
| 2022 | 86 | 86 | 18 | 66 |
| 2023 | 31 | 30 | 6 | 23 |
| 2024 | 57 | 57 | 19 | 24 |
| **Total** | **1,187** | **1,185** | **626** | **512** |

Price coverage requires 20 positive-volume common-share bars within 180 calendar days of the estimated IPO and no positive-volume history in the preceding 60 days. Discovery only means a ticker in `tickers.json` without a daily file. Another 47 candidates fail both classifications. Late 2024 listings have little time before sealing.

These are screening counts. Matching the annual totals cannot establish that every identification is correct.

**Only 279 of the 626 also have the dollar-volume file required by `company.js`.** The present loader would discard most of the opportunity.

For the actual test, reconstruct the universe from historical IPO prospectuses and closing announcements. Require an explicitly funded trust, redeemable public common shares and separate trading. Identify each issue by CIK, IPO and share class. Use insider records for discovery and reconciliation. Never backdate membership from a later filing or use today's industry code.

### What happens at merger?

| Local file | Observation |
|---|---|
| CCIV | Ends July 23, 2021, the [Lucid merger date](https://ir.lucidmotors.com/news-releases/news-release-details/lucid-motors-and-churchill-capital-corp-iv-close-business/). |
| LCID | Starts September 18, 2020, alongside CCIV. Their first closes are $98.90 and $9.89 respectively. |
| NESR | Begins June 5, 2017 and continues through December 2024. The [June 6, 2018 merger](https://www.globenewswire.com/news-release/2018/06/10/1519285/0/en/national-energy-services-reunited-corp-announces-the-completion-of-its-business-combination-with-gulf-energy-saoc-and-national-petroleum-services.html) retained the ticker. |
| PSTH | Ends July 25, 2022 at $20.14. The [liquidation notice](https://pershingsquareholdings.com/https-pershingsquareholdings-com-p10528/) estimated $20.05 payable July 26. |

A file ending proves neither merger nor payment.

## 2. Cash per share known at the time

Join every fact to its filing accession and acceptance timestamp. Use it from the following trading morning. Preserve earlier versions when amendments arrive.

- Start with the actual IPO trust deposit divided by public shares issued, including exercised over-allotments. Skip until confirmed. PSTH illustrates why assuming $10 is unsafe.
- At each report prefer the explicitly disclosed redemption amount per public share. Check `TemporaryEquityRedemptionPricePerShare` against trust assets, including `AssetsHeldInTrustNoncurrent` and its current equivalent, less unpaid permitted withdrawals, divided by remaining redeemable shares.
- Verify `TemporaryEquitySharesOutstanding` against the issuance and redemption history. Earlier accounts sometimes classified redeemable shares as permanent equity. [JATT's restatement](https://www.marketscreener.com/quote/stock/JATT-ACQUISITION-CORP-126554644/news/JATT-Acquisition-Amendment-to-Quarterly-Report-Form-10-Q-A-40140197/) demonstrates the problem.
- Between reports credit no unreported interest. Deduct disclosed taxes and withdrawals once. Add extension deposits only when made. After partial redemptions update both cash and shares together.
- Freeze purchases when information is over 150 days old, outstanding shares disagree, or independent estimates differ by more than five cents. Resolve discrepancies from the original filing.

This deliberately understates accumulating interest. Measure how many opportunities that costs before locking.

## 3. One rule to register

Use a $20,000 account, twenty equal $1,000 initial positions, whole shares, no borrowing, no rebalancing. Unused cash earns the three-month bill rate.

Every regular session at 09:35 New York time, using filings accepted through the preceding calendar day:

1. Require separate common shares, a valid trust estimate, twenty previous trading sessions with positive volume and median daily turnover of at least $100,000.
2. Buy when the executable ask including charges is at least 1% below trust. Fill vacancies by largest percentage discount, breaking ties by CIK. Require displayed size sufficient for the order.
3. Sell when the executable bid after charges reaches trust, or unconditionally on the first morning following definitive merger papers. Read the document purpose for DEFM14A, 424B3 and equivalent tender offers. Extension votes alone do not force sale.
4. Permanently exclude an issuer after definitive merger papers or liquidation notice. Existing liquidation positions receive the documented distribution on its actual payment date. Retry unfilled mandatory sales daily. A missed merger exit retains the actual successor exposure and any loss.
5. Charge the observed spread through bid/ask execution, plus one cent per share and $1 per order. Assume no voluntary redemption.

The 1% discount provides room for trading costs and valuation uncertainty. Twenty positions limit a single failure to roughly 5% initially.

**New price data are essential.** Fetch unadjusted historical prices and quotes, with dated corporate actions. `fetch-daily.js` explicitly requests dividend and split adjustments. Never compare those levels directly with nominal trust cash or add liquidation proceeds to an already adjusted distribution.

Give the judge one non-overlapping daily account observation beyond bills, including idle days. Use the last previously published DTB3 rate converted from discount yield. Mark positions daily at executable bids. Keep unpaid claims tied up. Unverified terminal payments prevent a pass.

Use `block: 63`, one quarter, because valuations and discounts persist together. Check 126 sessions separately. Replay decisions from the clock, including missing future dates. Disable `company.js`’s first-year backfill and later-ticker substitution.

## 4. Chance of passing

Across 30 IPO months with at least five usable observations, the median price around day 90 had an interquartile range of approximately $9.77–$9.99. November 2020's cohort reached $11.77. These are adjusted price levels, useful for judging scale only.

Assume a quarterly common disturbance of 0.9% and independent disturbances of 2% per holding. Twenty positions give approximately **2% annual portfolio scatter**. This is a planning assumption, probably optimistic during disruptions.

I simulated 2,000 Gaussian noise histories with the actual session counts and the judge's studentized 63-session resampling, including extra draws near the marks.

| True annual excess after costs | First 5% | Second 5% ÷ 7 | Pooled 5% ÷ 32 | All three |
|---|---:|---:|---:|---:|
| 1% | 30.0% | 3.6% | 4.9% | **0.8%** |
| 2% | 74.6% | 15.5% | 41.3% | **10.7%** |
| 3% | 97.0% | 36.4% | 88.4% | **35.1%** |

Joint simulation 95% intervals are 0.5–1.3%, 9.4–12.1% and 33.0–37.2%. At 3% annual scatter, the respective joint chances fall to 0.25%, 2.4% and 10.7%. The confirmation period contains only eleven complete 63-session blocks.

## 5. Five ways to pass falsely

| Failure | Check |
|---|---|
| Operating companies retain SPAC tickers | Audit every position against merger completion, charter changes and trust termination. Use NESR as a regression case. |
| Early 2021 carries everything | Remove October 2020 through March 2021 and separately the five largest contributors. |
| Stale prices manufacture bargains | Require executable quotes. NSTB contains 290 zero-volume bars, with its last positive-volume bar in January 2024. |
| Corporate adjustments invent discounts | Reconcile raw prices against IPO deposits and action records. CCIV/LCID must represent one economic security. |
| Dead and illiquid issuers disappear | Recover the 512 discovery-only candidates. Reconcile every termination and compare coverage separately for liquidations and mergers. |

**What would make this real but uneconomic?** Discounts reliably close, yet executable spreads, delayed payments and idle cash leave less than 1% annually beyond bills. That is under $200 a year on this account before personal taxes and administration.

The lab requires a one-in-three chance before locking. I would require independent evidence supporting roughly 3% net excess at 2% scatter, alongside complete payment and price records. Until then, collect data and preserve the lock.

No trading-rule returns were calculated, no SEC requests were made, and no repository files were changed. The local stock analysis stopped before 2025.