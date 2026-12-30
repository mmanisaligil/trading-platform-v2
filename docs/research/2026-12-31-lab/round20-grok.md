I'll gather sourced evidence on closing-auction reversals, order rules, and broker access, using only web and X search. First I need the search tool schemas.The first pass found the main papers and exchange cutoffs. Next I need sample years, auction bands, broker LOC support, and post-2018 reversal numbers.Closing pushes usually reverse, but the 0.5% to 2% moves this rule needs are rare, and no after-cost test of this exact order was found. Typical auction gaps are a few basis points, not a few percent.

## 1. How far the close sits from the last quotes, and how much comes back

**Bogousslavsky and Muravyev**, NYSE and Nasdaq common stocks, price above $5 and market cap above $100 million, January 2010–December 2018, 5.72 million stock-days. [Paper](https://www.aeaweb.org/conference/2021/preliminary/paper/H9T4hef7), [slides](https://cbr.ru/Content/Document/File/141790/press_4.pdf). Before costs.

- Average absolute gap from the 4:00 p.m. midquote to the auction: **8.12 bp**. Smallest size quintile **20.6 bp**, largest **2.66 bp**.
- Gaps above **0.26%** on 5% of stock-days, above **0.63%** on 1%, above **1.95%** on 0.1%. About 30 stocks a day clear 0.63%.
- By 9:45 a.m. the next day, **85%** of the gap reverses. Large stocks **110%**, small stocks **85%**. After a half-spread adjustment, **97–98%**.
- For stocks with after-hours trades, about **half** reverses in the first 20 minutes after the close. Next-day and one-week figures: **not found**.
- Top 1% of gaps: spread-adjusted overnight reversal falls to **66%**.
- Auction volume spikes on Russell rebalance days and month ends. Reversal split by rebalance, expiry, or month end: **not found**.

**Jegadeesh and Wu**, *Journal of Financial Economics* 2022. Abstract says auction volume peaked near **10%** of trading in 2019. [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3732955). Wu’s dissertation uses NYSE imbalance data for **2010–2018**. [Dissertation](https://etd.library.emory.edu/downloads/gh93h075h). Exact *JFE* sample years: **not found**.

A secondary summary of the *JFE* paper: **21%** of the NYSE closing-auction return and **43%** of the Nasdaq return reverse overnight; cumulative reversal about **61%** (NYSE) and **85%** (Nasdaq) over the next days; temporary impact gone in **3–5 days**. [EFMA paper](https://www.efmaefm.org/0EFMAMEETINGS/EFMA%20ANNUAL%20MEETINGS/2023-UK/papers/EFMA%202023_stage-4455_question-Full%20Paper_id-228.pdf). Before costs.

Dissertation, before costs: about **24%** of the 3:45-to-close move reverses by the next open, about **83%** over 3–5 days. Overnight extreme-decile fade: **6.81 bp** raw, **5.64 bp** after a market adjustment. Five-day fade: **25.20 bp** raw.

**Hu and Murphy**, S&P 500, 20 May 2011–29 October 2018, plus 19 February–7 July 2020. [Draft](https://portal.northernfinanceassociation.org/viewp.php?n=2240034748), [Management Science](https://pubsonline.informs.org/doi/10.1287/mnsc.2023.00884). NYSE auction gaps versus the last sale are about **0.30 bp** larger than Nasdaq. About **two-thirds** of an NYSE close-to-open dislocation reverses at the next open, versus about **one-third** on Nasdaq. Coefficients: **0.66** versus **0.27**. Reversals weakened while the NYSE floor was shut in 2020. Before costs.

**Comerton-Forde and Rindi**, Europe, not the US. [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3903757). Auction returns are largely permanent in liquid stocks; only a small fraction reverses the next day in less liquid stocks.

**After 2018 and 2021.** A US study that remeasures the 8 bp gap and the 85% overnight reversal on a post-2018 sample: **not found**. Closing-auction share of volume kept rising. Tethys median close share: NYSE **8.31%** (Dec 2021) to **12.43%** (Dec 2025); Nasdaq **6.25%** to **10.12%**. [2021](https://www.tethystech.com/wp-content/uploads/2021/12/Auction-Volume-Report-Americas-202112.pdf), [2025](https://www.tethystech.com/wp-content/uploads/2025/12/Auction-Volume-Report-Americas_December.pdf).

**Index rebalance, 2019–2023**, Dimensional, before costs. Adds rose about **10 bp** from 4:00 p.m. to the close and gave back about **23 bp** by the next open; deletes fell about **31 bp** and recovered about **31 bp**. [Note](https://www.dimensional.com/chmedia/490356/source/index-reconstitution-effect-within-small-caps.pdf). A second Dimensional note gives adds **+9 bp** and **−13 bp** overnight. [Note](https://www.dimensional.com/chmedia/383623/source/measuring-the-costs-of-index-reconstitution-a-10-year-perspective.pdf). These are tenths of a percent, not 0.5–2%.

**Month end, expiry.** Trivedi, 2016–2023, 472 stocks: overlapping calendars raise the absolute auction move, but none of eight overnight reversal tests passed. [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6818821). Option-expiry overnight reversal of the closing push, in basis points: **not found**.

NYSE notes from 2023–2024 measure impact in spreads, not overnight reversal. On rebalance days the largest late orders in Russell 1000 names moved the reference price about **1.77×** the daily spread. [NYSE, Jan 2024](https://www.nyse.com/data-insights/closing-auction-order-impact-size-opportunities-late-in-the-day).

## 2. Trading against the push or the imbalance

No published test of resting limit-on-close orders 0.5–2% away, with results after costs: **not found**.

Closest tests, none matching this rule:

- Wu dissertation: fade the 3:45 imbalance at the close, exit next open, **5.64 bp** abnormal, **before costs**, 2010–2018.
- Jegadeesh and Wu: reversal strategies “significantly profitable.” After-cost figure: **not found**.
- Nasdaq, Nasdaq-100, Q2 2019: about **80%** of the move into the close is in the price within **300 ms** of the imbalance message; immediate move about **5.5 bp**. [Nasdaq](https://www.nasdaq.com/articles/how-much-does-the-moc-imbalance-matter-2019-09-27).
- Krueger, May 2018–December 2022, trades **with** the 15:50 imbalance into 16:00, not against it. SPY net **−3.34 bp** per trade after about **2.4 bp** costs. QQQ net **−1.26 bp**. A 20-stock Nasdaq-100 rule made **+3.15 bp** net in sample and **−0.15 bp** in the 2023–June 2026 holdout. [SPY](https://kruegeralgorithms.com/en/research/spy-closing-auction-imbalance-loses-after-costs), [holdout](https://kruegeralgorithms.com/en/research/nasdaq-100-closing-imbalance-passed-search-failed-holdout).

## 3. Order rules and price bands

All times New York.

**NYSE.** Cutoff was **15:45** from March 2010, moved to **15:50** on 1 April 2019. [SEC](https://www.sec.gov/files/rules/sro/nyse/2019/34-85021.pdf). Today, limit-on-close orders can be entered, changed, or cancelled until **15:50**. After that, only orders that offset a published significant imbalance, and no cancel or cut, even for error. Since 10 June 2022 the old error-cancel window is gone. [NYSE fact sheet](https://www.nyse.com/publicdocs/nyse/markets/nyse/NYSE_Opening_and_Closing_Auctions_Fact_Sheet.pdf), [2022 memo](https://www.nyse.com/publicdocs/nyse/markets/nyse/rule-interpretations/2022/Update_to_Rule_7.35B_-_Final.pdf). A **15:49** order is still inside the free window. Floor-broker D-orders can be entered or cancelled until **15:59:50**. [NYSE](https://www.nyse.com/trade/auctions).

**NYSE American.** Freeze at **15:50**; after that only offsetting market-on-close and limit-on-close orders; cancels rejected. [NYSE](https://www.nyse.com/trade/auctions).

**NYSE Arca.** Freeze at **15:59**, same offset-only rule. Limit-on-close orders can be entered until then. [Arca rule](https://www.sec.gov/files/rules/sro/nysearca/2025/34-103886-ex5.pdf).

**Nasdaq.** Until October 2018, market-on-close and limit-on-close cutoff **15:50**, late limit-on-close until **15:55**. From 29 October 2018, market-on-close until **15:55**, limit-on-close until **15:58**. [SEC](https://www.federalregister.gov/documents/2018/10/25/2018-23277/self-regulatory-organizations-the-nasdaq-stock-market-llc-order-approving-proposed-rule-change-as). From 2019, free cancel ends at **15:50**. [Federal Register](https://www.federalregister.gov/documents/2019/10/08/2019-21883/self-regulatory-organizations-the-nasdaq-stock-market-llc-notice-of-filing-of-amendment-no-1-and). Today: enter and cancel until **15:50**; **15:50–15:55** enter, cancel only for a legitimate error; **15:55–15:58** late limit-on-close, and a price more aggressive than the 15:50 or 15:55 reference is repriced or rejected; no entry after **15:58**. [Nasdaq FAQ](https://www.nasdaqtrader.com/content/productsservices/Trading/ClosingCrossfaq.pdf), [2024 rule text](https://www.sec.gov/files/rules/sro/nasdaq/2024/34-101620-ex5.pdf).

**Bands.** A 0.5–2% push is inside every band below except, sometimes, Arca.

- **Nasdaq**, stocks above $1: collar is the greater of **$1 or 10%** from the auction reference, usually the Nasdaq last sale. [SEC 2024](https://www.sec.gov/files/rules/sro/nasdaq/2024/34-101620-ex5.pdf).
- **NYSE**: since 2021 a designated market maker may not close electronically more than **10%** from the reference. The old **5% / 4% / 2%** tiers were removed. [SEC 2021](https://www.sec.gov/files/rules/sro/nyse/2021/34-92480.pdf). Exchange-run closes use the greater of **$0.15 or 10%**. The close must also sit between the imbalance reference price and the continuous-book clearing price. [Rule text](https://www.sec.gov/files/rules/sro/nyse/2022/34-95354-ex5.pdf).
- **NYSE Arca** close: **5%** at $25 or below, **2%** from $25.01 to $50, **1%** above $50. [2017 rule](https://www.sec.gov/files/rules/sro/nysearca/2017/34-82004-ex5.pdf). A later change to these percentages: **not found**. On a stock above $50, a 2% limit-on-close can sit outside the collar.
- **NYSE American**: greater of **$0.50 or 10%**. [2017 filing](https://www.nyse.com/publicdocs/nyse/markets/nyse-american/rule-filings/filings/2017/NYSEAmer-2017-33.pdf). A later collar change: **not found**.

Exit next morning: Nasdaq limit-on-open cancel stops at **9:25**, entry at **9:28**, late entry to **9:29:30**. [Nasdaq](https://nasdaqtrader.com/content/newsalerts/2021/eta/OpeningCrossProcess.pdf). Arca and American: cancel cutoff **9:29**, new opening orders rejected from **9:29:55**. NYSE-listed names can be entered or cancelled until the designated market maker opens the stock, which can be after 9:30. [NYSE](https://www.nyse.com/trade/auctions).

## 4. Brokers and charges

- **Interactive Brokers**: limit-on-close and limit-on-open through the API. [LOC](https://www.interactivebrokers.com/docs/tws-api/order-types/limit-on-close), [LOO](https://www.interactivebrokers.com/docs/tws-api/order-types/limit-on-open). Pro: **$0.005**/share fixed, **$1** minimum, or tiered from **$0.0035**, **$0.35** minimum. Lite: auction orders stay free only while open, close, outside-hours, and sub-$1 volume stay within **10%** of monthly share volume; otherwise **$0.005**/share. [Pricing](https://www.interactivebrokers.com/support/faq/content/much-charge-us-stocks-28238472). Cap **10,000** open orders. [FAQ](https://www.interactivebrokers.com/support/faq/content/there-limit-many-orders-have-34496966). One IBKR page still quotes older **15:45 / 15:50 / 15:55** handoff times. [FAQ](https://www.interactivebrokers.com/support/faq/articles/order-submission-30140697).
- **Alpaca**: `cls` and `opg` exist, but only on Elite Smart Router. Commission-free accounts do not get them. All-in **$0.004**/share, or **$0.0025** plus exchange fees. Minimum deposit **$30,000**. Orders sent after **15:50** and before **19:00** are rejected. [Docs](https://docs.alpaca.markets/us/docs/orders-at-alpaca), [Elite](https://alpaca.markets/elite).
- **Tradier**: API durations are only day, GTC, pre, and post. On-close and on-open: **not found**. [Tradier](https://docs.tradier.com/brokerage-api/trading/place-equity-order).
- **Schwab**: API lists `LIMIT_ON_CLOSE`. Limit-on-open: **not found**. Stocks **$0** commission. [Schwab](https://www.schwab.com/pricing).
- **TradeStation**: limit orders with duration `CLO` or `OPG`. Stocks **$0**. API access needs a funded account; one 2026 comparison says **$10,000**. [API](https://api.tradestation.com/docs/specification/).
- **Fidelity**: market-on-close only, minimum 100 shares, cutoff **15:40**, and Fidelity says Nasdaq does not accept those orders. Limit-on-close: **not found**. [Fidelity](https://www.fidelity.com/webcontent/ap002390-mlo-content/20.01/help/learn_order_types_conditions.shtml).

Member auction fees, which a retail broker may pass through: NYSE limit-on-close **$0.0007–$0.0008**/share in the 2024 price list. [NYSE](https://www.sec.gov/files/rules/sro/nyse/2024/34-100643-ex5.pdf). Nasdaq closing-cross market-on-close and limit-on-close **$0.0008–$0.0016**/share; opening-cross market-on-open and limit-on-open **$0.0015**. [Nasdaq 2024](https://www.sec.gov/files/rules/sro/nasdaq/2024/34-99535-ex5.pdf).

## 5. Why it can fail

You fill when the auction trades through your limit, including on news. The fill price is the auction price, so a buy limited 1% below can fill 2% below. On NYSE, better-priced orders fill first; if the auction equals your limit, displayed orders and D-orders fill before limit-on-close orders, and limit-on-close orders then fill by time. [NYSE rule](https://www.sec.gov/files/rules/sro/nyse/2021/34-93037-ex5.pdf). A small late order can get nothing. On Nasdaq, market-on-close orders fill first, then price, then time; a small order at the clearing price can be left unfilled. [Nasdaq](https://www.federalregister.gov/documents/full_text/text/2023/07/31/2023-16124.txt). NYSE says D-orders are now more than **55%** of closing-auction volume and can be changed until **15:59:50**. [NYSE](https://www.nyse.com/research/insights/the-busiest-room-on-wall-street). Bogousslavsky and Muravyev find larger gaps on NYSE than Nasdaq and tie that to D-orders. The 15:49 last price can also move for ordinary reasons before 16:00, so a 0.5% gap from 15:49 is not the same event as an 8 bp gap from the 16:00 midquote.

## Estimate per filled order, after costs

No study measures this rule. These ranges apply the reversal rates above to a fill at the stated distance, then subtract a round trip. They are not backtest results.

| Distance | Gross overnight, if the old reversal rates still hold | After a cheap round trip | How sure |
|---|---|---|---|
| 0.5% | about 10–40 bp | about 0–30 bp | Low |
| 1% | about 20–70 bp | about 5–55 bp | Very low |
| 2% | about 40–130 bp | about 20–110 bp | Very low |

The low end uses Jegadeesh and Wu’s **21–43%** overnight reversal. The high end uses Bogousslavsky and Muravyev’s **66%** for the largest gaps, or about **85%** if a 0.5% gap behaves like the average gap. Costs assumed: roughly **2–15 bp** round trip on a mid-priced stock at a low-commission broker, more on a cheap stock or with IBKR’s per-order minimum. Exit in the opening auction avoids the spread; exit “soon after” pays it.

Fills should be uncommon. In 2010–2018, only about **1%** of stock-days closed more than **0.63%** from the 4:00 p.m. midquote, and **0.1%** closed more than **1.95%**. A 2,000-stock list would see those tails on a handful of names on a normal day, and those are the days most likely to be news. Post-2018 reversal rates: **not found**.
