# Round 19 — Month-end government bonds outside the US

**Recommendation: investigate the data, but do not spend a lock yet.** The decisive question is whether foreign bonds earn enough *beyond the movement already explained by US Treasuries*. At plausible costs, that is a considerably harder test than repeating T27.

I read the complete findings, the three macro files and [T27’s implementation](lab/stocks/bonds.js). I calculated probabilities from assumptions, without running trading rules or opening market-data files. Search results incidentally displayed later quotations, which I excluded from the analysis.

## 1. Free official daily histories

Times are local. Links point to downloads or data requests. I checked the published documentation, but could not verify every download or first observation independently. Some bulk archives contain sealed years and must be filtered before research.

| Source and file | History and maturities | Clock, weaknesses and permission |
|---|---|---|
| **UK** [BoE nominal ZIP](https://www.bankofengland.co.uk/-/media/boe/files/statistics/yield-curves/glcnominalddata.zip) | 2 Jan 1979. Half-year steps to 40 years, shorter monthly steps. | [Closing prices around 16:15](https://www.tradeweb.com/our-markets/data-analytics/gilt-closing-prices/), historical timing less certain. Smoothed, continuously compounded. Missing unstable maturities, short end improved March 1997. [Method](https://www.bankofengland.co.uk/statistics/yield-curves) · [Private use](https://www.bankofengland.co.uk/legal/) |
| **Germany** [Bundesbank 10Y CSV](https://api.statistiken.bundesbank.de/rest/data/BBSIS/D.I.ZST.ZI.EUR.S1311.B.A604.R10XX.R.A.A._Z._Z.A?format=bbk_csv&endPeriod=2024-12-31) | [1 Aug 1997](https://statistiken.bundesbank.de/statistiken-en/timeseries/BBSIS/D.I.ZST.ZI.EUR.S1311.B.A604.R10XX.R.A.A._Z._Z.A). 1–30 years. | [Around noon](https://www.bundesbank.de/en/service/federal-securities/prices-and-yields). Svensson fitted curve. Misses afternoon buying. Reference-price procedure changed May 2011. [Personal research permitted](https://www.bundesbank.de/en/homepage/user-information/conditions-for-the-general-use-of-the-website-764706). |
| **Japan** [MOF CSV](https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/historical/jgbcme_all.csv) | 24 Sep 1974. 1–10, 15, 20, 25, 30, 40 years, longer terms starting later. | [15:00, published next morning](https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/qa.htm). Cubic interpolation. Price sources changed December 1998 and August 2002. [Public Data Licence](https://www.mof.go.jp/english/about_mof/notice/index.html). |
| **Canada** [BoC curve request](https://www.bankofcanada.ca/stats/results/csv?lookupPage=lookup_yield_curve.php&dFrom=1986-01-01&dTo=2024-12-31) | 2 Jan 1986. Quarterly steps from 0.25–30 years. | Closing prices, exact hour unconfirmed. [Fitted zeros, holes in 1986–90, two-week publication delay](https://www.bankofcanada.ca/rates/interest-rates/bond-yield-curves/). [Free with attribution](https://www.bankofcanada.ca/terms/). |
| **Australia** [RBA historical F17](https://www.rba.gov.au/statistics/tables/xls-hist/zcr-analytical-series-hist-1992-2016.xls), [later CSV](https://www.rba.gov.au/statistics/tables/csv/f17-yields.csv) | July 1992, exact day unverified. Quarterly steps to ten years. | 16:30 underlying quotes historically. Dealer survey replaced May 2013. [Commercial restrictions caused some pre-2021 deletions in 2023](https://www.rba.gov.au/statistics/tables/changes-to-tables.html). Continuity needs checking. [Research terms](https://www.rba.gov.au/copyright/index.html). |
| **Sweden** [Riksbank 10Y JSON](https://api.riksbank.se/swea/v1/Observations/SEGVB10YC/1987-01-02/2024-12-31) | [2 Jan 1987](https://www.riksbank.se/en-gb/statistics/interest-rates-and-exchange-rates/retrieving-interest-rates-and-exchange-rates-via-api/series-for-the-api/). 2, 5, 7, 10 years. | Market quotations, exact fixing uncertain. Available next business day at 09:10. Check benchmark changes. [Free reuse](https://www.riksbank.se/en-gb/statistics/interest-rates-and-exchange-rates/retrieving-interest-rates-and-exchange-rates-via-api/faq--the-api-for-interest-rates-and-exchange-rates/). |
| **Euro area** [ECB AAA 10Y CSV](https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y?format=csvdata&endPeriod=2024-12-31) | [6 Sep 2004](https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_area_yield_curves/html/index.en.html). Three months to 30 years. | [Previous close, released at noon](https://www.ecb.europa.eu/press/pr/date/2007/html/pr070710.en.html). Svensson fit, changing AAA membership. [Free ECB statistics, third-party exceptions](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html). |
| **Switzerland** [SNB historical CSV](https://data.snb.ch/api/cube/rendoblid/data/csv/en?toDate=2024-12-31) | January 1988. Treat 1998 as earliest reliable daily coverage. 1–10, 15, 20, 30 years. | [10:30 until 2020, then 11:00](https://link.springer.com/article/10.1007/s13385-024-00386-4). Fitted curve, potentially stale quotes. Earlier observations include Mondays and month-ends only. [Noncommercial use](https://data.snb.ch/en/topics). |
| **Norway** [Norges Bank 10Y CSV](https://data.norges-bank.no/api/data/GOVT_GENERIC_RATES/B.GBON.10Y.R?format=csv&endPeriod=2024-12-31), [older synthetic series](https://www.norges-bank.no/contentassets/f851e16643634e72a63b13967e0e463e/government-bonds-synthetic-business-day.xlsx) | First date unverified. 3, 5, 7, 10 years. | [16:00 midpoint](https://www.norges-bank.no/en/topics/Statistics/norwegian-government-securities/generiske-statsrenter/). Nearest actual bond changes. Synthetic series ended June 2021. Avoid silently joining them. [Free anonymous access](https://query.norges-bank.no/). |

Keep all data private and attribute providers. The main unresolved items are Australian continuity, Norwegian starting dates and historical quote times.

## 2. One fair test

**Universe.** Britain, Germany, Japan, Canada and Australia. Equal capital in each ten-year market, one observation per calendar month. Exclude the ECB aggregate because it duplicates Germany. Reserve Switzerland, Sweden and Norway for descriptive checks because implementation is harder.

**Periods.** January 2003–December 2015 and January 2016–December 2024. That gives 156 and 108 months, allowing five years of earlier German history for the baseline. Require complete usable coverage before locking.

**Calendar.** Buy at the local valuation time three scheduled bond-market sessions before month-end. Sell at the final scheduled valuation. Use calendars published beforehand, including early closes. Unexpected closures delay execution. Never infer dates from subsequent quotations. Germany’s noon valuation makes this a conservative approximation.

**Returns.** Reprice a constant ten-year bond daily using local discount curves, including accrued interest, convexity and calendar days. For Japan use T27’s semiannual coupon calculation. Allow negative yields. Subtract local cash financing. Measure in local currency, assuming currency hedging, and separately charge hedge friction.

### Trading costs

Estimated round trips in bp of face value, including spread, commissions and some slippage.

| Contract | Normal tick value | Budget |
|---|---:|---:|
| [Bund](https://www.eurex.com/ex-en/markets/int/long-term-interest-rates/fix/government-bonds/Euro-Bund-Futures-137298) | €10 | 2 |
| [Long gilt](https://www.ice.com/products/37650336/LONG-GILT-FUTURE) | £10 | 2 |
| [JGB](https://www.jpx.co.jp/english/derivatives/products/jgb/jgb-futures/01.html) | ¥10,000 | 2 |
| [Canada CGB](https://www.m-x.ca/en/markets/interest-rate-derivatives/cgb) | C$10 | 2 |
| [Australia](https://www.asx.com.au/markets/trade-our-derivatives-market/overview/interest-rate-derivatives/bond-derivatives) | About A$45 | 6 |

Basket cost **2.8 bp**, stress at 5.6. These are planning allowances. Futures also introduce differences in duration and deliverable bonds.

A $3,000 account cannot sensibly replicate five standard contracts. [BNDX](https://advisors.vanguard.com/investments/products/bndx/vanguard-total-international-bond-etf) is accessible and currency-hedged but includes corporate debt. Budget 3–6 bp plus 6.7 bp if commissions are $1 each way. [IGOV](https://www.ishares.com/us/products/239830/ishares-international-treasury-bond-etf) introduces currency risk. Both require overnight permission and separate validation.

### Removing the known US result

Require profitability and improvement over ordinary days, as T27 did. Additionally subtract the movement explained by US Treasuries.

Estimate each country's US sensitivity from the preceding five years of ordinary, non-month-end windows, accounting for time-zone differences. Apply it to the corresponding US month-end excess return before costs. Freeze that procedure and resample whole twelve-month blocks across all countries together.

Otherwise one successful global bond movement could masquerade as five discoveries.

### Expected precision and probability

Planning assumptions, without examining foreign returns: individual scatter 70 bp, average cross-country correlation 0.40, basket scatter approximately 50 bp. US sensitivity 0.40 and US scatter 75 bp imply independent scatter **40 bp**. [Federal Reserve research](https://www.federalreserve.gov/econres/feds/international-yield-spillovers.htm) supports allowing material international spillovers.

| Monthly scatter | First error | Second error | Combined error |
|---|---:|---:|---:|
| Basket 50 bp | 4.0 | 4.8 | 3.1 |
| Independent 40 bp | 3.2 | 3.8 | 2.5 |

Joint normal probabilities, retaining the dependence between the pooled result and both periods.

| True independent monthly gain | First | Second | Combined | All three |
|---|---:|---:|---:|---:|
| 5 bp | 46% | 10% | 17% | **4.5%** |
| 10 bp | 93% | 50% | 86% | **46%** |
| 15 bp | 99.9% | 90% | 99.9% | **90%** |

If those gains include the known US movement, the approximate joint chances fall to **below 0.01%, 0.4%, 13%**, using T27’s published ordinary-day advantages and the assumed sensitivity. The earlier US period is an imperfect proxy for 2003–15.

Independent gain needs **8.9 bp** to reach one chance in three. Applying the lab’s 40% gross retention to an initial 15 bp net leaves 4.3 bp net and roughly **7%** joint probability.

## 3. Other forced flows

Two candidates survived the prior-research check.

| Idea | Expected net today | Joint chance |
|---|---:|---:|
| Follow [Norway’s announced petroleum-fund currency conversions](https://www.norges-bank.no/en/topics/liquidity-and-markets/faq-exchange-transactions/) during the first trading day. [History since 2000](https://www.norges-bank.no/en/topics/Statistics/foreign-exchange-transactions-daily/). | −3 to +2 bp, scatter 65 | Under 0.2% |
| Buy Japanese equities into March and September’s last dividend-entitled close, anticipating [institutional reinvestment](https://corporate.quick.co.jp/en/japanmarketsview/equity/year-end-market-complexity-seasonal-nt-ratio-and-long-term-shifts-to-watch/). [Nikkei history](https://fred.stlouisfed.org/series/NIKKEI225). | 0–5 bp, scatter 140 | Under 0.1%, and only 18 confirmation dates |

These are judgment estimates. Norway’s conversions are small relative to turnover. Japan fails the lab’s minimum of 20 dates.

**Neither reaches one in three.** The foreign bond basket remains the strongest research candidate, but I would measure coverage, ordinary-window correlations and scatter before authorising a lock.