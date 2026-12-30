I'll pull the web and X search schemas, then gather outside evidence on post-crash rebounds, wick-buying, and the worst crypto days.Next I’ll search papers, crash-day reports, and trader discussion on rebounds after sudden drops and on resting bids far from price.The first pass found mixed rebound studies and several crash-day reports. I’ll now pull exact numbers, Chinese and Turkish trader accounts, and the remaining crash dates.I still need exact paper numbers, the remaining crash dates, and whether those blog studies hold up.**Don’t lock.** Outside measurements show a real rebound after some sudden falls, and they also show that the rebound is partial, uneven by year, and often smaller than the 24–27 bp net hurdle once the fill itself is a falling market.

**1. What prices did after sudden falls**

Kolokolov, Kraken bitcoin ticks, 1 Jan 2017–19 Apr 2022: 400 negative drift bursts. Average move into the burst was −2.6% over 10 minutes; average move after was +0.6% over 10 minutes and still +0.6% over 30 minutes. Only 96 of 400 (24%) had a statistically significant reversal; those reversed +1.7% in 10 minutes after a −3.1% drop. The other 304 rose only +0.3%. Before costs. [paper](http://wp.lancs.ac.uk/fofi2024/files/2024/04/FoFI-2024-112-Aleksey-Kolokolov.pdf)

Miralles-Quirós and Miralles-Quirós, Kraken bitcoin hourly closes, 1 Mar 2016–30 Jun 2021: after an hourly drop of at least 5%, the average later return was +0.875% at 1 hour and +1.833% at 2 hours, before costs. That entry is the crash hour’s close. This rule buys 5% under the prior hour, so a coin that keeps falling is already underwater at that close. [paper](https://www.tandfonline.com/doi/full/10.1080/15140326.2022.2151253)

Christensen, Oomen and Renò, *Journal of Econometrics* 2022, on equities, bonds, FX, commodities and futures: drift bursts about once a week, majority followed by reversal, stronger after negative bursts with heavy volume. They did not measure crypto. [RePEc](https://ideas.repec.org/a/eee/econom/v227y2022i2p461-497.html)

Clometrix, Binance spot minute bars, flash crash = 3% in 15 minutes for BTC: median share of the fall regained within 60 minutes of the low was 72.9% (2020), 87.0% (2021), 57.0% (2022), 52.8% (2023), 79.1% (2024), 58.4% (2025). Ether, 4% threshold: 77.4%, 89.9%, 78.7%, 44.8%, 71.2%, 57.2%. Recovery is counted from the low. [BTC](https://www.clometrix.com/zh-hant/flash-crashes), [ETH](https://www.clometrix.com/flash-crashes/eth)

Comparand, Hyperliquid, Jun 2025–Sep 2026, 300 largest liquidation episodes: one hour after the peak bar, median +0.39% overall and +0.81% after forced long sales; 66% of forced-long cases higher. Before fees. [Comparand](https://comparand.xyz/blog/after-crypto-liquidation-cascades)

EdgeDepth, 7,975 Binance USD-M cascades, 1 Sep 2024–12 Sep 2026: buying the end of a cascade, the typical trade lost 1.65%; the average was +0.18% after costs, from a few large winners. Deep cascades outside 10–11 Oct 2025 averaged −1.5%. [EdgeDepth](https://edgedepth.com/blog/cascades-do-not-rebound)

AlgoLab, Korean write-up of resting bids on Binance futures, Feb 2020–16 Dec 2026: 5,770 fills, average +2.38% per fill through 2024 and +0.76% from 2025; 10 Oct 2025 mark-to-market −52.4%. Different hold and sizing from this rule. [AlgoLab](https://algolab.co.kr/backtest-crypto-crash-limit-buy)

Chinese 接针 code places bids a few percent under the last price ([FMZ](https://www.fmz.com/strategy/523992), [GitHub jiezhen](https://github.com/huojichuanqi/jiezhen)). A Chinese research note reports 24 wick-bid variants losing 7 to 18 bp per fill in sample ([CryptoOption-Research](https://github.com/3099404236/CryptoOption-Research)). Turkish pages describe the same liquidation wick and advise waiting for a reclaim ([Exmon](https://academy.exmon.pro/tr/anatomy-of-liquidations-in-futures-how-liquidation-hunting-moves-the-market)). I found no audited live account.

**2. Market makers, worst days, and whether a fill could be kept**

Kaiko: March 2020 bitcoin depth fell from about 5,000–6,000 BTC to about 1,000 BTC; February 2021 liquidity recovered faster ([Kaiko Feb 2021](https://downloads.coindesk.com/research/Kaiko-Research-February-Market-Report.pdf)). After FTX, 2% depth fell from 11,800 BTC to about 7,000 BTC ([CoinDesk](https://www.coindesk.com/markets/2022/11/14/sam-bankman-frieds-unceremonious-exit-leaves-alameda-gap-in-crypto-markets)). By 2024–25, 1% depth was about $400–500 million ([Kaiko/Moody’s](https://www.kaiko.com/news/kaiko-x-moodys-spot-crypto-etfs-draw-institutional-interest-despite-risks)). Depth grew, then makers still pulled quotes on stress days.

- **12–13 Mar 2020:** BTC from about $7,900 to about $3,800–$3,900, then back above $5,200 within about 20–30 minutes after BitMEX stalled at 02:16 UTC. Binance spot lagged; Binance said futures stayed up. Insurance fund fell from 12.864 million to 6.227 million USDT. [Coin Metrics](https://coinmetrics.substack.com/p/coin-metrics-state-of-the-network-bf8), [Binance](https://www.binance.com/en/blog/all/421499824684900469)
- **19 May 2021:** BTC midnight-to-low drawdown 33.9% at 13:09 UTC, about $35,000 by 14:00. Binance futures errors from 12:14 UTC; trade-data gap about 13:00–15:00. A filled long could sit through a window when a market sale might fail. [Baumgartner](https://www.paris-december.eu/sites/default/files/papers/2022/Baumgartner_2022_2.pdf)
- **LUNA, May 2022:** LUNA from $77.30 on 6 May to $1.08 on 11 May; Binance settled the USDT perpetual on 12 May at 15:30 UTC. BTC low $26,700 on 12 May, then about +10% to $30,400 on 13 May. A 5% bid on LUNA filled into a collapse. [Cointelegraph](https://cointelegraph.com/news/binance-will-delist-luna-usdt-contracts-as-price-falls-below-0-005)
- **FTX, Nov 2022:** On 8 Nov, BTC on Binance fell from $17,442 to $16,830 in the 19:32 minute and printed $18,232 two minutes later. Low $15,462.60 at 22:08 UTC on 9 Nov. [Aperiodic](https://aperiodic.io/replays/2022-11-08)
- **5 Aug 2024:** BTC about $61,000 to $49,121, then about $52,000–$55,000 the same day; ETH low about $2,160; more than $1 billion liquidated. [CoinDesk](https://www.coindesk.com/markets/2024/08/05/bitcoin-bounces-to-53k-after-brutal-sell-off-reminiscent-of-covid-crash)
- **3 Feb 2025:** BTC low about $91,231; about $2.25 billion liquidated; back above $95,000 within hours. Many top-20 alts fell 20% or more. [FXStreet](https://www.fxstreet.com/cryptocurrencies/news/bitcoin-and-crypto-traders-lose-over-225-billion-in-liquidations-heres-why-202502031316)
- **10 Oct 2025:** Kaiko/Amberdata: $3.21 billion liquidated at 21:15 UTC. Binance minute lows from 20:50: BTC −12.8%, ETH −14.6%, SOL −31.3%, DOGE −63.8%, SUI −82.5%. BTC recovered most of the fall within the hour; SUI was near $2.60 by midnight. Binance said matching stayed up, with module glitches after 21:18 UTC. Traders reported reduce-only exits rejected for about 106 minutes. USDe printed $0.65 on Binance; compensation about $283 million covered that depeg window, 21:36–22:16 UTC. ADL closes a profitable position at the bankrupt trader’s price and cancels open orders. Cross-margin liquidation cancels every open order. [Kaiko](https://www.kaiko.com/resources/how-3-21b-vanished-in-60-seconds-october-2025-crypto-crash-explained-through-7-charts), [Binance](https://www.binance.com/en/support/announcement/detail/d9cb0d52d7c142a5be4f49732bd8760c), [liquidation rules](https://www.binance.com/en-AE/support/faq/detail/360033525271)

A resting bid can fill on these days. Keeping the position, and selling it with a market order one to two hours later, is a separate question.

**3. Who else is there**

Wintermute and similar firms quote both sides and pull quotes when inventory and hedges break ([Wintermute AMA](https://dydx.exchange/blog/ama-recap-wintermute)). Oxford-Man live BTC perpetual quotes, 12–19 Feb 2024: 127,051 fills from 232,897 maker orders; filled orders had adverse markouts. [arXiv](https://arxiv.org/abs/2502.18625). Fast makers cancel. A slow resting bid is the liquidity left when they step away. They leave the crash fill because the same fill is often the start of a further drop. Binance regular USD-M fees are 0.02% maker and 0.05% taker ([Binance](https://www.binance.com/en/support/faq/detail/360033544231)). The rule’s 0.10–0.15% exit cost is the taker fee plus crash slippage.

**4. Net gain a fill**

These are judgment ranges. No cited study measures this exact rule: 50 Binance perpetuals, bid 5% under the prior hour, 0.1% trade-through, exit at the first trade of the hour after next, 12–17 bp cost plus funding.

- **2020–2023:** about **+8 bp**, range **−25 to +40 bp**. 2020–21 wicks were large and often retraced; 2022–23 hour-ahead recoveries were weaker, and LUNA and FTX put continuing crashes in the sample. Chance the period clears 24 bp: about **30%**.
- **2024–August 2026:** about **0 bp**, range **−30 to +25 bp**. Books were deeper on ordinary days. 2025 recoveries were smaller, and 10 Oct 2025 fills the whole book into further losses. Chance the period clears 26 bp: about **15%**.
- **Both periods, 27 bp hurdle:** about **20%**.

The 2017–19 spot figure of 55 bp, already −47 and −33 bp in two later quarters, sits above these ranges.

**5. One change**

Exit at a fixed six hours after the fill. Miralles-Quirós, sample ending June 2021, before these test years, measured the average rebound after a 5% hourly bitcoin drop at +0.875% after 1 hour and +2.394% after 6 hours, before costs. The current sale is inside the shorter window.

**Could not verify:** full PDFs beyond search extracts; Clometrix, Comparand, EdgeDepth, AlgoLab, AlgoSys and the Chinese research note by opening the pages; any live wick-bot account; exact Binance perpetual paths for every named hour; whether 19 May 2021 resting orders filled and could be sold during the outage.
