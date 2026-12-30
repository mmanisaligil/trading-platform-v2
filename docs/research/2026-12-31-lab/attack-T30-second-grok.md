I'll search the web and X for year-by-year tests of the pre-fixing USD/JPY leg, combined-leg results, and evidence the edge weakened after 2014. First I need the search tool schemas.The first pass found several year-sliced tests. Next I’ll pull the pre-09:55 yearly figures, combined two-leg results, and Mk’s before-fix numbers.The pre-fixing leg inside 08:00–09:50 is small, and no source published a full 2015–2024 yearly table for a buy in that window and a sale at 09:54–09:55. The after-fixing leg still pays. Together, before costs, the two legs look like about **3.5 bp a day in 2015–19** and **3.6 bp in 2020–24**. After 2.0–2.6 bp of costs, that sits near or under 2 bp.

**1. Leg before 09:55**

Mk, 27 Oct 2026, tick data, spread 0: buy 09:30, sell before 09:55, **+1.30 pips in 2003–14 and +1.42 pips in 2015–26**. Buy 09:00, sell 09:54: **+2.12 pips in 2015–20, +1.37 in 2021–26**. Losing years were 2007, 2011 and 2014, so 2015–24 were positive on that 09:00 rule. Yearly pips for the long were not in the text. [Mk](https://note.com/mkw2mk/n/nd0bd16f61b1d?hl=en)

FXアノマリー統計, updated 30 Dec 2026, bid, costs excluded, 09:00→09:55, average pips: **2020 +2.53, 2021 +1.94, 2022 +2.36, 2023 +0.51, 2024 +2.32**. Over 2020–26, gotobi days averaged +1.34 pips and other business days +1.55. [fxblog](https://fxblog.co.jp/tool/fx-anomaly/gotobi/usdjpy/)

FX手法AI鑑定所, 23 Nov 2026, spread included, 2016–Oct 2026: 09:00→09:55 **+1.17 pips**; 08:00→09:55 **+2.22**. The 09:00 long lost money in **2020, 2023 and 2025**. Profit factor was 1.41 in 2016–20 and 1.10 from 2021. [note](https://note.com/fx_ai_kantei/n/n2a8711299d26)

The rise has moved earlier. Web Lukes, 31 Oct 2026, Jul 2021–Oct 2026: gotobi minus ordinary days was **+2.24 pips from 08:00 to 09:00** and **+0.12 from 09:00 to 09:55**. The 09:30→09:55 gap was negative in 2021, 2022, 2023 and 2026. [Web Lukes](https://web-lukes.info/articles/anomaly-stops-working-gotobi-demand-shift-2026) あかと, 3 Dec 2026, 2016–26, spread included: 09:00→09:55 was **+0.77 pips on gotobi days and +0.68 on other days**. [note](https://note.com/akato9699/n/nc94e2fe5638a) nyanco_lab: gotobi pre-fix **+1.98 pips in 2014–17 and −1.10 in 2022–26**. [nyanco](https://nyanco-lab.com/handan/gotobi/)

**2. Both legs**

Krueger Algorithms, 27 Sep 2026: gotobi long into the fix, then short until late morning. **2015–22: +3.35 bp per trade after 1.6 pips** (n=573). Real ticks, Apr 2023–Jun 2026: **+4.5 bp after spread, before the 0.7 bp commission**. One minute late, the tick result fell from +4.5 to +1.9 bp. [Krueger](https://kruegeralgorithms.com/en/research/tokyo-fix-usdjpy-forward-test)

Urban Flux, 26 Sep 2026: 09:50 buy, 09:55 short, 10:00 cover. Gotobi days **2017–Jun 2026: +2.41 bp before costs, −0.01 bp after**. The 09:50→09:55 piece was **+0.84 bp**. [Urban Flux](https://apex-predator-x.com/archive-pub03-gotobi.html)

Mk’s +2.00 pips at zero cost is the 09:30 long plus the short, as the English text reads, but 1.42 + 3.07 does not equal 2.00, so I do not use it as the two-leg total.

**3. Why 2015–24 can finish under 2 bp after costs**

Costs of 2.0–2.6 bp need a gross edge near 4.5 bp to leave 2 bp. The 09:30 window is closer to 1.0–1.6 bp. Krueger’s 2015–22 path: every business day rose **1.43 bp** in the half hour before the fix; gotobi days rose about twice that, and **+2.74 bp over the two hours before**, versus +0.23 on other days. Much of the payment-day bid is already in before 09:30.

The short is concentrated at the fix. FX手法AI鑑定所 measured **1.4 pips in the 09:55 minute**. A 09:55:01 sale can miss that print. From 2023 the spread peak sat at 09:53–09:54 ([たつや, 27 Feb 2026](https://note.com/tatsuya_sys/n/ndcae771daf95)).

Yen levels cut basis points. Mk’s after-leg, converted with Bank of Japan yearly averages ([BOJ via MONEY DATA LAB](https://money-data-lab.jp/invest/usdjpy-exchange-rate-history-2026/)): 2015 +0.5 pip is **0.4 bp**; 2016 +5.2 is **4.8 bp**; 2018 +1.0 is **0.9 bp**. Mean after-leg: **2.1 bp in 2015–19, 2.5 bp in 2020–24**, against 2.8 bp in training. 2022–24 pip gains shrink once USD/JPY is 130–150.

**4. Estimate before costs**

| Window | Before costs, bp/day | Range |
|---|---|---|
| 2015–19 | **3.5** | 2.8–4.3 |
| 2020–24 | **3.6** | 2.9–4.4 |

Built from Mk’s 09:30 long (+1.42 pips ≈ 1.1–1.3 bp), the fxblog 09:00 yearly path (about 1.6 bp in 2020–24, with 2023 at 0.4 bp), and Mk’s after-leg converted year by year (2.1 and 2.5 bp). The close here is 10:20; Mk’s short runs to 10:15. あかと’s 10:20 short, 2016–26, was +3.70 pips after spread, so 10:20 is in the same range.

**Could not verify:** yearly pips for 2015–19 on an 08:00–09:50 entry; Krueger’s exact entry and exit clocks, and whether 1.6 pips is one round trip or two; gemrobo’s yearly cells; Mk’s Japanese tables beyond the search snippets. Pages were not opened.
