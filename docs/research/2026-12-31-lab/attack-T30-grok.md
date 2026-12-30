I'll look up the WebSearch and XSearch schemas first, then search only with those two tools for outside evidence on the Tokyo fixing rule.Schemas are in place. Next I’ll search the web and X for year-by-year post-09:55 evidence, fixing reforms, retail execution, and 2024–2026 USD/JPY costs.The first pass found several post-09:55 backtests. I’ll now pull year-by-year numbers, fixing-practice changes, retail spreads, and 2024–2026 small-account costs.Year-by-year and cost evidence is still incomplete. I’ll search intervention days, the 2022–2024 yen regime, Japanese broker spreads, commission floors, and the remaining backtests.The post-09:55 Gotobi fade is still in public tests through 2024. It did not vanish or reverse. The locked rule is still thin: 2015 and 2018 were weak, a 10-second delay and costs take most of the edge, and a 5% first-period hurdle is hard to clear.

**1. Fall after 09:55, 2015 onward**

Mk (27 Oct 2026), tick backtest, Gotobi, sell 09:55 / buy 10:15, spread 0: 2015 +0.5, 2016 +5.2, 2017 +2.8, 2018 +1.0, 2019 +1.9, 2020 +2.0, 2021 +1.7, 2022 +4.8, 2023 +3.8, 2024 +3.9 pips. [note](https://note.com/mkw2mk/n/nd0bd16f61b1d)

Akato (3 Dec 2026), Dukascopy bid/ask, Gotobi sell 09:55 / buy 10:20: +3.70 pips after spread over 2016–2026; 2016–2020 only +2.15; weakest year 2019 +1.48; every year positive. Median 09:55 spread 0.4 pips. [note](https://note.com/akato9699/n/nc94e2fe5638a)

enu (24 Oct 2026): sell 09:55 / buy 12:00, 1.1 pip cost: 2015–2020 +2.31, 2021–2024 +2.29 pips. [note](https://note.com/fx20000/n/nfe68818a64dd)

Krohn, Mueller and Whelan, *Journal of Finance* 79(1), 2024, sample to Dec 2019: yen +3.15 bp after the Tokyo fix over 1999–2019, all days. The 2014–2019 Tokyo reversal on the dollar portfolio was smaller. No 2020–2024 academic year table. [DOI](https://doi.org/10.1111/jofi.13306)

KruegerAlgorithms (27 Sep 2026): 2015–2022, USD/JPY fell 1.35 bp in the half hour after 09:55 on business days; Gotobi long-then-short +3.35 bp net after 1.6 pips; real ticks Apr 2023–Jun 2026 +4.5 bp. [study](https://kruegeralgorithms.com/en/research/tokyo-fix-usdjpy-forward-test)

Yen: Fed annual averages 131.46 (2022), 140.50 (2023), 151.46 (2024). MOF yen-buying: 22 Sep 2022, 21 and 24 Oct 2022, 29 Apr, 1 May, 11 and 12 Jul 2024. Those dates mostly miss payment days. [MOF CSV](https://www.mof.go.jp/english/policy/international_policy/reference/feio/foreign_exchange_intervention_operations.csv)

A noon exit lost in 2015, 2021 and 2023, so a longer hold did weaken. [SimpleMarkets](https://simplemarkets.io/strategies/tokyo-fix-giveback-short-5m)

**2. Fixing practice**

Each Tokyo bank still sets its own TTM from deals around 09:55 and publishes near 10:00. FX Global Code, May 2017; Tokyo local standards require a written fixing procedure. The FSB 2014 report pushed separation of fixing orders; GFXC minutes of 23 Mar 2015 said many large dealers had done so and more fixing flow was algorithmic. SBI FX’s accumulation product fills at the mid “nakane” at 09:55. Hirose and JFX sell repeating time-market orders, marketed for nakane trades (Zai, 9 Nov 2018). OANDA M1 spreads: from 2023 the 09:53 Gotobi spread widened (2024: 0.93 pips), which the author reads as algorithms front-running 09:55. [tatsuya, 27 Feb 2026](https://note.com/tatsuya_sys/n/ndcae771daf95)

**3. Spreads, slippage, bans**

Dukascopy 09:55 median 0.4 pips (Akato). XM KIWAMI Gotobi ticks, Mar 2024–Nov 2026: window spread about 1.3 pips; sell at 09:55:00 to 10:30 +2.77 pips, at 09:55:10 +1.92. [AI鑑定所, 23 Nov 2026](https://note.com/fx_ai_kantei/n/n2a8711299d26) One EA live-versus-backtest check kept 83% of profit after slippage. On X, 25 Nov 2026, @hosono_p said a prop feed showed 4 pips at 09:55. [post](https://x.com/hosono_p/status/2125524051678675314) No public ban of this trade turned up. Japanese brokers can restrict short, concentrated flow; FX Direct Plus may halt new market orders for seconds around indicators.

**4. Small account, 2024–2026**

Use a raw-spread account or a Japanese 0.2-pip book, in 1,000–10,000 units. IC Raw: USD/JPY raw average about 0.03–0.22 pips plus $7 per lot round turn, which is the 0.7 bp in the rule. MT5 rounds a 0.01-lot commission from $0.035 to $0.04 a side. Tickmill Raw is $6 round turn. XM Standard, about 2.5 pips, consumes a 2–4 pip edge. Japanese retail: DMM, GMO Click and Hirose about 0.2 sen in core hours, with widening exceptions. FXTF from 19 Jan 2026: zero spread 09:00–03:00, USD/JPY commission 0 up to 10,000 units. $2,000 can hold 10,000 USD at Japanese 25:1 or in offshore micro lots. EA use is often banned at Japanese brokers, so 09:55:10 is hard to hit by hand.

**5. Net gain and pass chance**

1 pip is about 0.89 bp in 2015–19 and 0.78 bp in 2020–24. Gross Gotobi fade is about 2.0 bp, then 2.5 bp. Quoted spread of about 0.3–0.4 bp plus 0.7 bp commission leaves about 1.0 bp and 1.5 bp if filled at 09:55:00. The locked entry is 09:55:10; the XM tick study cuts about 0.6–0.8 bp. Slippage can take more. Net estimate: **about 0.6 bp** in 2015–19 and **about 0.9 bp** in 2020–24.

On 1× notional and 350 trades, 5% is 1.43 bp a trade and 0.56% is 0.16 bp a trade. Scatter 9.5 bp gives a standard error near 0.51 bp. Chance of clearing 5%: about **10–25%**. Chance of clearing 0.56%: about **90%** if the mean stays near 0.9 bp. Leverage would rescale both hurdles.

**Could not verify:** full tables behind the blog snippets; Krohn’s yen-only 2014–2019 cell; live 09:55:10 fills in 2015–2019; intervention clock times; any broker clause that names 09:55; independent recomputation of the blog P&Ls.
