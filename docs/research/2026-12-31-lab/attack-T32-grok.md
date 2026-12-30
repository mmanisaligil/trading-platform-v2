I'll restrict this critique to web search and X search, starting by loading those two tool schemas so I can query replications, critics, and live costs.Searching replications, discussant comments, live funds, and current futures margins in parallel.The first pass found mixed replications and discussant notes. Next I’ll pull year-by-year post-2023 numbers, critic details, and live product results.Year-by-year figures and discussant slides are still thin. I’ll search those sources and the signal split more tightly.Several yearly figures look mixed with unrelated rebalancing papers. I’ll pull the HMM-specific replication, Quantitativo, and remaining critic sources.The published rule looks weaker after its March 2023 sample end. Independent tests that stay close to the futures spread are mixed to poor, and the cleanest recent checks do not support a Sharpe near 1.

**1. After March 2023**

The paper’s sample ends 17 March 2023. SSRN posted the paper on 3 February 2025.

PapersWithBacktest rebuilt the rule on the S&P 500 cash index and a synthetic 10-year price, with next-open fills and 1 bp costs. Over 1990–2026 it reports 6.4% a year, 8.0% scatter, and Sharpe 0.47 after the bill rate. Compounded from that page’s monthly table: **2023 +12.0%, 2024 +11.3%, 2025 +6.5%, 2026 −1.4%**. January–March 2023 still sit inside the paper’s sample. A published 2026 Sharpe of −1.77 was **not found** in the page text.

Anar Capital, using futures, whole contracts, and costs, reports Sharpe **0.77 in-sample and −1.21 out-of-sample**. The split dates were **not found**.

Finance Paper Mill, on ES and ZN, reports a **gross Sharpe of 0.38** over 1,256 days after a 2020 burn-in, through 17 April 2026. Net figures were behind a paywall.

QuantReturns, through June 2025, reports a futures Sharpe above 1.4 and an SPY/TLT CAGR of 15.62% with Sharpe 1.17. They scaled the book to equity-like volatility and said they were not matching the paper trade for trade, so those returns are not the paper’s 10.2%.

Concretum’s SPY/TLT month-end version reports 7.3% a year and Sharpe 1.05, net of costs, from November 2002 to August 2026. Year-by-year figures were **not found**. Arjun Divecha wrote on X that his SPY–TLT check was **flat since March 2023**.

A separate X test found the month-end slope on SPY still negative through December 2026, but smaller: −0.183 (t −2.93) in 2002–March 2023, then −0.052 (t −0.69).

QuantConnect, YouTube, and ETF or fund live results for this exact rule: **not found**. AlgoEdge’s simplified SPY/TLT rule went live on 21 October 2026; 2023–2025 live results were **not found**. Its five-year figure, Sharpe 1.11 and 6.1% a year, is a backtest.

**2. Critics**

Kent Daniel’s Red Rock slides (10 September 2025) say the signals work, and that the trade is a reversal strategy, better motivated than plain reversal. He also says the $16 billion cost assumes $20 trillion rebalances in nearly the worst way, with no holdings or trade data.

L&G, using Goldman month-end flow estimates from January 2020 to June 2025, found no link between those estimates and S&P returns in the three days before or after month-end.

Valentin Haddad, Zhi Da, Huaizhi Chen, and Jonathan Parker are named discussants. Their slides or written comments: **not found**. AQR on this paper: **not found**.

On crash timing: the paper’s own split is high-VIX **16.50%** a year versus low-VIX **3.91%**. PapersWithBacktest’s best month is March 2020, **+18.6%**. Divecha says about half the P&L sits in about 30 high-VIX months. Dropping September 2008–March 2009 and March 2020, the authors still report Sharpe **0.90**. A since-2010 Sharpe: **not found**. Which single years carry the paper’s result: **not found**.

**3. Where the return comes from**

The paper scales the daily threshold signal and the month-end signal to the same risk, about 11.6% volatility each. Standalone strategy Sharpes in the paper: **not found**. Quantitativo’s rebuild, Sharpe 0.94 for the blend, reports calendar **0.79** (1.47 on days it is in the market) and threshold **0.56**, with the threshold leg jumping mainly in 2008 and 2020.

On the forecast itself, a one-standard-deviation rise in the threshold (calendar) signal is followed by about **16 bp (17 bp)** lower equity returns and about **4 bp (2 bp)** higher bond returns the next day. A split of the strategy’s profit between the stock leg and the bond leg: **not found**.

**4. Funds and indexes**

A bank index or ETF sold as this rebalancing trade, with live results: **not found**. Banks still publish month-end flow estimates. Those are forecasts of pension trades, not a track record of front-running them.

**5. A small private account**

On 30 December 2026 the S&P 500 closed at 7,331.44. One MES is $5 times the index, about **$36,657** of exposure. Exchange initial margin was about **$2,896** as of 2 December 2026. One micro Ultra 10-year (MTN) is $10,000 face; NinjaTrader showed **$280.50** initial margin on 30 December 2026. The paper’s bond leg is the standard 10-year (ZN), **$100,000** face, initial margin **$2,062.50** as of 2 December 2026. One MES plus one MTN needs about **$3,180** of initial margin. That pair is the smallest listed combination. It is not risk-matched, and the paper sizes by signal weight, so one contract cannot follow the weight closely.

Interactive Brokers’ published MES cost is **$0.61** a side. MTN commission is **$0.25** plus **$0.30** exchange and **$0.01** regulatory fee.

SPY closed at **$729.61**, IEF at **$90.54**, TLT at **$79.17** on 30 December 2026. A U.S. margin account needs **$2,000**. Overnight Reg T is 50% of the long. A daily stock rule in an account under **$25,000** runs into the pattern-day-trader limit. ETF-specific house margins for IEF and TLT: **not found**.

**Estimate**

I put **30%** on the rule earning more than its costs over the next two years. Micros are cheap enough that costs are not the main risk. The risk is that the post-2023 futures checks are weak or negative, the month-end slope lost significance, much of the old profit sat in stress months, and two years is too short to tell a faded edge from a quiet patch.
