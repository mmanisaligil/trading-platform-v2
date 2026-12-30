I'll gather outside evidence with web search and X search only, starting by loading those two tools' schemas so the queries can be issued correctly.Searching studies, broker rules, and recent discussion on same-day open-to-close returns after overnight gaps.The first pass found overnight-reversal papers and broker rules; next I am filling gaps on news vs no-news, post-2018 decay, Rule 201 at the open, and SIP official opens.Outside evidence mostly points the other way from A, and it is thin for B. No study I found tests the exact 09:25, 3%, $1 million, 1–2 versus 6+ rule.

**1. Overnight gaps down on firm news**

Same-day open-to-close continuation after a news gap is weak. Gerlach and Lee (SSRN, 12 Mar 2010) find DJIA earnings news is in the opening price; the first-minute return is uncorrelated with the overnight return. [Link](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=1570343)

A practitioner note on after-hours US earnings, 1999 to May 2016, reports about **−0.20%** open-to-close after a down open. That is continuation, and far smaller than 0.77%. [Robot Wealth, Apr 2018](https://robotwealth.com/wp-content/uploads/2018/04/pead-analysis.nb_.html)

Later samples reverse that sign. FlinchLab, 6 Oct 2026, 105 guidance cuts, Jul 2022–Aug 2026: overnight **−2.86%** versus peers, open-to-close **−0.02%**. [Link](https://flinchlab.com/insights/earnings-news-moves-overnight) Quantisnow, 3 Nov 2026, Oct 2025–Nov 2026: news gap-downs of 5–10% bounce **+0.20%** open-to-close; no-news gap-downs of 5–10% continue **−1.07%**. In the most liquid third, gaps of at least 5% sit between **−0.44% and −0.17%**. [PDF](https://www.quantisnow.com/research/after-the-headline/after-the-headline.pdf) Vortex, 2 Jul 2026: 25 liquid earnings gap-downs of at least 5%, Dec 2025–Jun 2026; short the open, cover the close, median **−0.97%**. [Link](https://www.vortexcapitalgroup.com/insights/the-first-hour-fade-how-earnings-gaps-actually-trade-after-the-open)

Over days and months, bad news still drifts. Chan, JFE 2003: post-bad-news drift, strongest in smaller stocks; no-news extremes reverse. [Link](https://doi.org/10.1016/s0304-405x(03)00146-6) Savor, JFE 2012: information shocks drift; no-information shocks reverse about 10% of the shock over 20 days. [Link](https://doi.org/10.1016/j.jfineco.2012.06.011) Han and Lopez-Lira, SSRN 18 Nov 2021: short reports, **−4.9%** abnormal on the publication day, then further drift. That window includes the overnight gap. [Link](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3965873)

Unconditional overnight gaps reverse the same day. Berkman, Koch, Tuttle, Zhang, JFQA Aug 2012, 3,000 largest US stocks, 1996–2008: high-attention names **+13 bp** overnight and **−13 bp** during the day. [Link](https://doi.org/10.1017/s0022109012000270) Ham, Ryu, and Webb, IRFA Oct 2022, about 14 years of US data: overnight overreaction, daytime correction. [Link](https://doi.org/10.1016/j.irfa.2022.102228) A Turku dissertation, 25 May 2026, Russell 3000, 2011–2024: about one-twelfth of the overnight move reverses; the coefficient is **−0.11** for small caps and **−0.04** for large caps. [Link](https://utupub.fi/handle/11111/61580)

**2. Single-stock moves versus common moves**

Short-horizon reversal sits in the idiosyncratic piece. Industry and factor pieces continue. Graef, Hoechle, Schmid, FRL 13 Feb 2025: short-term idiosyncratic sort **−0.78%** a month; systematic sort **+0.38%**. Those are monthly, not open-to-close. [Link](https://doi.org/10.1016/j.frl.2025.106963) NBER w35840, Oct 2026: residual returns reverse; systematic returns continue; **29%** of a negative residual reversal occurs on the first day. [Link](https://doi.org/10.3386/w35840)

At the market level, Gao, Han, Li, and Zhou, JFE 2018, SPY 1993–2013: the first half-hour return, measured from the prior close, predicts the last half-hour, slope **0.069**. That is continuation of a common move. [Link](https://doi.org/10.1016/j.jfineco.2018.05.009) CXO Advisory, 8 Apr 2025, SPY Jan 1993–Mar 2025: gap versus open-to-close correlation **0.01**. [Link](https://www.cxoadvisory.com/technical-trading/gap-reversal-or-continuation/)

A and B have the opposite split: isolated downs continue, clustered downs bounce.

**3. After 2018**

Barber, Huang, Odean, and Schwarz, JF 30 Sep 2022, Robinhood May 2018–Aug 2020: users buy attention names, including after overnight drops; intense buying predicts later negative returns. [Link](https://onlinelibrary.wiley.com/doi/full/10.1111/jofi.13183) A 2023 high-frequency study finds Robinhood dip-buying is much stronger after extreme overnight losses than after intraday losses. [arXiv 20 Jul 2023](https://arxiv.org/abs/2307.11012)

The Turku sample still finds reversal through 2024, weaker in large caps. A 2025 thesis on 110 S&P 500 names, 2008–2024, reports the reversal coefficient falling from **−0.11** in the financial crisis to **−0.013** after COVID. [Link](https://nva.sikt.no/registration/01999f312796-305dccd0-3d6e-4986-b8af-d8065cfd0200) An MDPI paper, 13 Nov 2024: overnight and first-half-hour predictors of the last 30 minutes faded; in Jan 2022–Sep 2024 the overnight term was insignificant. [Link](https://www.mdpi.com/2227-9091/12/11/180) Practitioner replications say Gao’s market momentum was flat by 2013–2019 and gone or reversed after 2018. [Temperance, 19 Nov 2026](https://temperancecapital.substack.com/p/market-intraday-momentum-replicates)

X posts from 2020–2022 describe Robinhood dip-buying. They do not measure open-to-close returns after 3% gaps. [Example, 8 Jun 2020](https://x.com/biancoresearch/status/1270483478661005313)

**4. Practical facts**

Alpaca: shorting needs **$2,000** equity. [Docs](https://docs.alpaca.markets/us/docs/margin-and-short-selling) OPG and CLS exist for market and limit orders; OPG after 9:28 a.m. ET is rejected; CLS after 3:50 p.m. is rejected. [Docs](https://docs.alpaca.markets/us/docs/orders-at-alpaca) A 14 Jan 2022 Alpaca forum reply discusses a short OPG order blocked by Rule 201, so short OPG orders are accepted. [Forum](https://forum.alpaca.markets/t/opg-orders-being-canceled-with-no-context/7992) A 4 Mar 2022 Alpaca page says OPG and CLS are only for Elite Smart Router users. [Link](https://alpaca.markets/learn/13-order-types-you-should-know-about)

Interactive Brokers: MOO, MOC, and odd lots are allowed; shorts need a margin account with **$2,000**. [FAQ](https://www.interactivebrokers.com/support/faq/content/short-stock-28230467) If Rule 201 is on and the opening cross prints on the bid, short sales do not participate. [FAQ](https://www.interactivebrokers.com/support/faq/content/am-trying-sell-bid-but-27271520)

Rule 201 triggers only on a **10%** drop in regular hours, from last-sale trades. A 3% premarket drop does not trigger it. Once triggered, the price test lasts the rest of that day and the next day, including the next open. [SEC FAQ](https://www.sec.gov/divisions/marketreg/rule201faq.htm) NYSE: in the open auction, shorts cannot execute at or below the 9:30 national best bid. [Rule 7.16](https://www.sec.gov/files/rules/sro/nyse/2019/34-85176-ex5.pdf) Nasdaq uses the same bid test at the cross. [FAQ](https://nasdaqtrader.com/content/marketregulation/regsho/regshoFAQs.pdf)

The opening auction price is the listing market’s official open when a cross occurs. SIP condition **O** is the opening trade; **Q** is the official open and does not update the consolidated last sale. A vendor “open,” or the first SIP trade, can be an earlier print on another venue. [Databento](https://databento.com/docs/datasets/equs-sip) Alpaca, 19 Jul 2024: OPG fills at the primary auction, which can differ from the bar open. [Forum](https://forum.alpaca.markets/t/opg-orders-not-filled-at-open-price-live-trading/14672)

**5. Estimates for 2019–2024**

I put the true pre-cost gain of **A** at about **0 to 0.15%** per event, and of **B** at about **0 to 0.20%**. Both figures are my judgment from the studies above. I did not rerun 2019–2024 prices.

Strongest search-accident reason for A: the 0.77% comes from rare days, one or two names out of 550, after several cutoffs, over only 2016–2018. McLean and Pontiff, JF 2016, find published predictors **26%** weaker out of sample. [Link](https://doi.org/10.1111/jofi.12365) The same-day news evidence is near zero or a bounce.

Strongest search-accident reason for B: the 6+ cutoff is the complement of A’s 1–2 cutoff, on the same three years. Days with six or more 3% gaps are few and clustered, so 0.8% can be a handful of rebound sessions. Market gap-to-close correlation is about zero, and the published common-move pattern was continuation that later faded.

**Could not verify:** full texts of paywalled papers; any study of this exact rule; a 2019–2024 replication; whether Alpaca still limits OPG/CLS to Elite Smart Router; short-MOO fill rates in a sell imbalance; whether the training opens were auction prices or first SIP trades; borrow costs on the 550 names.
