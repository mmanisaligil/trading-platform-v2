I'll search the web and X only, as specified, for independent evidence on deep resting buy orders, AlgoLab, and the crash dates you named.The first searches found AlgoLab’s own numbers and a few nearby tests. Next I’ll look for independent crash-date evidence, collapsing coins, and whether AlgoLab’s other pages can be checked.**Don’t lock.** The 10% / five-hour bid can still clear 131 bp a fill in 2020–2023. From 2024 to August 2026 the public record sits at or under the 115 bp bar once 2025 and 2026 are included.

## Independent evidence

No public test matches this rule: hourly Binance USDT perpetuals, 50 liquid contracts, a bid 10% under the prior hour, cancelled at the hour, sold five hours later.

The closest numbered test is AlgoLab, 17 Dec 2026: same venue, one-minute candles, dead coins kept, depth and hold hidden, exit within a day. Net a fill: **321, 451, 146, 342, 381, 57, 83 bp** in 2020–2026. Through 2024, 3,191 fills averaged 369 bp. From 2025, 2,579 fills averaged 76 bp. After the rule was fixed, 1 Nov–16 Dec 2026: 329 fills, **−3 bp**. [AlgoLab](https://algolab.co.kr/backtest-crypto-crash-limit-buy)

Your fill counts sit close to theirs in 2021–2025 (1,259 vs 1,281; 360 vs 351; 492 vs 485; 656 vs 641; 789 vs 737). That checks event frequency, not profit.

Arrow Algo, 23 Nov 2026: wick bids on 21 coins, 2020–2026, 719 trades, 93% winners, **+222 bp** a trade, about +12% a year at 5% size. Rules, costs, and years are not split. [Arrow Algo](https://arrowalgo.com/what-4000-backtests-taught-us/)

Later crash-buying looks weaker. EdgeDepth, 7,975 Binance cascades from Sep 2024 to Sep 2026, bought after the flush: mean **+18 bp**, typical trade **−165 bp**. Deep cascades away from 10–11 Oct 2025 averaged **−150 bp**. [EdgeDepth](https://edgedepth.com/blog/cascades-do-not-rebound) Kaizen’s liquidation bounce, Jan 2020–Mar 2025: 205 trades, 35% winners, −$1.3k from $10k. [Kaizen](https://www.prateekjain.io/kaizen-trader/strategies/liquidation_cascade/) ClucHAnix, a Freqtrade dip buyer: **+0.9%** from Jan 2025 to 1 Dec 2026; the 10–11 Oct 2025 trades lost $1,764. [Indicator on Trial](https://indicatorontrial.com/indicators/cluchanix-5m/) A pin-bar long on 100 Binance perpetuals, Dec 2025–Dec 2026: **−15 bp** a trade. [Hedonist](https://intel.hedonist.trading/tools/reality-check/s/pin-bar-hammer-reversal/)

Hummingbot’s liquidation sniper has public code and no published P&L. [Hummingbot](https://hummingbot.org/blog/coding-a-liquidation-sniper-v2-strategy-controller/) Passivbot is a grid: a Nov–Dec 2026 demo lost about 2,905 USDT after AKE and WLFI liquidations. [vc.ru](https://vc.ru/ai/3303101-roboty-na-demo-schete) Open 接针 scripts exist without audited yearly results. [jiezhen](https://github.com/huojichuanqi/jiezhen) X posts describe 8–10% wick bids and give no fill-level P&L.

## AlgoLab

The shop is real: 퀀트웍스, 박종인, business number 526-13-02780, a Kmong bot builder. [AlgoLab home](https://algolab.co.kr/) Other pages publish rules and code: the 1,887-strategy screen, turtle sizing, the 21-coin bot. [disc](https://algolab.co.kr/disc), [turtle](https://algolab.co.kr/turtle), [coinbot](https://algolab.co.kr/coinbot). I could not rerun those files.

The crash page hides depth, exit, and code, so the yearly table cannot be reproduced. It does list bad facts: October 2025 −8.1% for the month, LUNA losses over 70%, BULLA −87% on 5 Dec 2026, and a 1% fill buffer that leaves 2025–2026 with nothing. X search found no independent discussion of the page. A domain listing dates algolab.co.kr to 27 Mar 2026, which I could not reconcile with the shop’s longer claimed history. [WHOIS listing](https://website.informer.com/algolab.co.kr)

Use AlgoLab as a careful, unreproducible cross-check. Its fill counts and its post-2024 fade are usable. Its 47% CAGR is not.

## Crash days and lone collapses

**10 Oct 2025.** Binance futures lows came at 21:19–21:21 UTC. From the 20:50 price: BTC −12.8%, ETH −14.6%, SOL −31%, LINK −60%, SUI −82%. By 23:59, LINK was 17.28 and SUI about 2.60, still well under the pre-crash price. A bid 10% under the prior hour would have filled across the book. Five hours later is about 02:00 UTC on 11 Oct; I could not verify those prints. AlgoLab’s book was −52% at 21:20 and finished the UTC day −9%. [AlgoSys](https://algosys.ai/academy/basics/october-2025-liquidation-cascade)

**5 Aug 2024.** BTC wicked to about $49,000 at 06:20 UTC and was up about 10% within roughly eight hours. Alts fell harder: LINK about −33%, SOL about −29%. A five-hour exit can catch part of that bounce if the fill was near the low. I could not verify how many of the 50 contracts traded 10% through the prior hour. [Wickhunt](https://wickhunt.trade/moments/2024-08-05-yen-carry-crash/)

**19 May 2021.** BTC perpetual low $28,688 at 13:10 UTC, −33% from the open; ETH about −58%. Binance trading failed from about 12:14, with a data gap around 13:16–13:56, and reopened after 15:00. Resting bids could fill; a market exit during the outage could fail. Prices recovered a large part of the drop within a few hours. [AlgoSys May 2021](https://algosys.ai/academy/basics/crypto-crash-may-2021)

Lone collapses do not pay a five-hour hold. OM fell about 90% on 13 Apr 2025 and was still near $0.74 the next day. [The Block](https://www.theblock.co/news/markets/2025-04-14-mantra-crash-liquidations-350680) LUNA’s Binance close went from $17.46 on 10 May 2022 to $1.08 on 11 May and $0.00032 on 12 May; on 11 May it fell from about $5 to $0.80 inside five hours. [AlgoSys LUNA](https://algosys.ai/academy/basics/terra-luna-collapse) In 2026, EDGE fell 73% on 1 Jun and was still down 36% over the event window. [EdgeDepth EDGE](https://edgedepth.com/events/edgeusdt-liquidation-cascade--20260601_230924_edgeusdt) BULLA fell 90% in 47 minutes on 5 Dec and was only 4% above the low two hours later. [EdgeDepth BULLA](https://edgedepth.com/moves/2026-12-05/bullausdt)

## Estimate

Round-trip cost on this rule is about 12–17 bp, close to AlgoLab’s 12 bp. The gap is hold time, hourly candles, and the hidden depth.

**2020–2023:** 220 bp a fill, range 140 to 320. Chance of clearing 131 bp: about **80%**.

**2024 to August 2026:** 80 bp a fill, range 20 to 130. 2024 can still be strong. 2025 and January–August 2026 look nearer 40–80 bp, and your counts put 2,115 of 2,771 second-window fills in those later years. Chance of clearing 115 bp: about **25%**.

**Both windows:** about 145 bp if those centrals hold. The second-window bar is the one that fails. Chance the rule clears all three bars: about **20%**.

Could not verify: AlgoLab’s trades, depth, and code; any live record of this exact bid; fifth-hour prices on the three crash dates; whether OM, EDGE, or BULLA were inside the 50-name, $20 million, 30-day screen; Arrow Algo’s rules; a rerun of AlgoLab’s other code.
