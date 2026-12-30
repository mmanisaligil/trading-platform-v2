I'll research this only with web search and X search. First I need the search-tool schemas so the queries go out correctly.Searching published research, multilingual posts, Binance funding rules, costs, access, and squeeze cases.The first pass found later backtests and Binance’s own funding FAQ. Next I’ll pin down year-by-year results, rule dates, fees, Turkey access, and squeeze cases.I still need the extreme-funding hour itself, venue rules, spreads, and the 2025–2026 squeeze cases.The +90 bp last-hour climb was not found in any published test. Later hour-before studies on liquid Binance coins find a few basis points, and fees remove that. The rule’s after-cost average on coins paying 0.5% or more was not found for 2023–2026.

## 1. Who published or traded it

No paper, GitHub study, or post in English, Chinese, Korean, Russian, or Turkish reported about +90 bp in the last hour before a payment of 0.5% or more, in 2020–2022 or later. A search for that 90 bp figure returned other uses of “90,” not this result.

What was published is a weaker, different test:

- Janorium, 22 Oct 2026: eight liquid Binance coins, 2020–2026, buy the hour before settlement when the last rate was below zero, exit before the payment. Before costs, BTC +53.09% over 1,036 trades (t 1.63) and ETH +70.81% over 1,019 (t 2.06). After a 0.02% maker fee each side, BTC +3.27% and ETH +15.97%. At taker fees plus 0.01% slippage, BTC −53.03% and ETH −46.56%. The filter is any negative rate, not −0.5%. Average basis points per trade: not found. In 2023–2026 the same long had a positive t-statistic on all eight coins, highest ETH 1.84.
- TerminalGremlin, record through 30 Dec 2026: 32 coins, 170,372 coin-hours from 2022. The hour after the highest funding quintile was 2.2 bp worse than after the lowest, against about 10 bp round-trip cost. Yearly rank correlation: 2022 −0.042, 2023 −0.014, 2024 +0.009, 2025 −0.014, 2026 −0.011. The −0.5% subset: not found.
- Odaily, 26 Sep 2023: 376 Binance cases in 2023 with funding more negative than −0.5%, mean −1.209%. After the payment, the average 1-minute close drop was 1.11%. The last-hour climb before payment: not found. That piece studies holding through the payment.
- Maza, 1 Nov 2026: 12 liquid perps, Jan 2022–Sep 2026, enter 15 minutes before and exit 1 minute after. Adverse move about 1.2 bp per bp of funding; net −0.09% to −0.12% for takers. No drift in those 15 minutes versus a control window. That trade collects the payment; the rule here exits before it.
- Ruan and Streltsov, SSRN May 2022: perpetual volume more than 50% higher in the hour before and after funding. Spot spreads +3.2% and VPIN +17.4% in settlement hours. Price climb in basis points: not found.

X posts from 2020–2022 mention funding “snipes” around the reset. A measured climb, and a measured shift of that climb to an earlier minute as more people front-ran it: not found. On liquid coins the later hour-before lean is a few basis points and fails in 2024.

## 2. Binance rules, with dates

Current FAQ, updated 6 Mar 2026: premium sampled every 5 seconds. For intervals longer than 1 hour, the average is (1·P1 + 2·P2 + … + n·Pn) / (1+2+…+n), so later prints weigh more. A plain average is the wrong estimate. One-hour intervals use an equal average. Interest is 0.01% per 8 hours; the interest-minus-premium term is clamped to ±0.05%. Date the linear weights started: not found. No announcement of a switch from a plain average was found.

Caps: before 11 May 2021 the cap depended on the prior rate and margin ratios. From 11 May 2021, 13:00 UTC, cap and floor were ±0.75 × maintenance margin. SOL and FTT multipliers rose to 1 on 9 Nov 2022. From 9 Oct 2023, 08:30 UTC, contracts with max leverage of 25x or less were capped at ±3%. A live funding page in this search showed BTC ±0.30% and several majors ±0.375%.

Cycles: default 8 hours. SOL moved to 4 hours on 9 Nov 2022 and to 2 hours from 10 Nov 2022, 04:00 UTC. Selected contracts moved to 4 hours on 12 Oct 2023, 08:00 UTC, after earlier one-coin cuts (LPT 13 Aug 2023, BLZ 5 Sep 2023). From 2 May 2025, 08:00 UTC, a settlement at the cap or floor moves the contract to hourly. Hourly reverted to 4 hours after 36 prints within ±0.002% from 1 Sep 2025, and after 16 prints within ±0.025% from 2 Jan 2026, 12:00 UTC. Two-hour cycles were used case by case, including VOXEL on 19 Apr 2025.

From 18 Sep 2025, 08:01 UTC, the rate is divided by 8/N, so a 4-hour payment is half the 8-hour formula and a 1-hour payment is one eighth. Before that date, shorter cycles charged the unscaled rate.

The predicted rate and countdown sit on the trading page. The FAQ says the figure estimates the trailing window: at 09:00 UTC it uses 01:00–09:00. A May 2023 Binance guide already describes the expected rate and countdown. First display date: not found. The 15-second note is on the FAQ published 8 Sep 2019: a fill at 08:00:05 can still pay or receive. A separate launch date for that note: not found.

## 3. Costs for a small account in 2026

Binance USDⓈ-M regular user: maker 0.0200%, taker 0.0500%; with BNB, 0.0180% and 0.0450%. A taker round trip is 0.10% in fees before spread and slippage.

Spread and depth on coins with $10–100 million a day while funding is −1% or worse: not found. On normal hours, June–November 2026, small alts near $10 million a day had a median $179,000 within 1% on one side, and a $100,000 market order cost about 0.29% in slippage (AlicjaLab). Late December 2026 prints included RED near −1.3% to −1.4% with about $430 million volume, and COW near −1.02% with about $29 million volume. Their spreads in that state: not found.

A standing rule that −1% funding itself raises margin: not found. Binance cuts leverage and position caps case by case, including MYX on 15–16 Sep 2025 and batches effective 26 and 31 Dec 2026. The VOXEL notice of 19 Apr 2025 reserved the right to cut leverage, position size, and maintenance margin without a further announcement.

## 4. Who can trade, one line each

Binance: Turkey is absent from the prohibited list updated 5 Jan 2026; Binance.com stayed reachable from Turkey after 2 Jul 2024; SPK rules from 13 Mar 2025 bar leverage on licensed Turkish platforms; whether a Turkey-verified Binance.com account shows futures in 2026 was not confirmed.

Bybit: time-weighted premium, cap from margin rates, interval scaled by N/8 from 24 Nov 2026; Turkey is off the main restricted list, while June 2026 futures-campaign terms name Türkiye as derivatives-restricted, and Bybit TR is spot.

OKX: weighted premium, cap and floor, 8/N scaling from 1–4 Jun 2026; Turkey is off the restricted list, and OKX TR is spot.

Bitget: same clamp and, from 22 Sep 2025, division by 8/N; the Turkish company is on the SPK liquidation list, and a global ban of Turkey was not found.

Hyperliquid: hourly funding at one eighth of an 8-hour formula, cap 0.5% an hour; Turkey was not named in the restriction text returned, and local SPK rules still apply to the resident.

## 5. Why the finding can be false

Extreme negative funding sits on thin, often delisting or squeezed coins. TerminalNox, 684 cases from 5 Apr 2024 to 9 Dec 2026: at −0.5% to −1.5%, 19% were higher seven days later, median −13.9%; at −1.5% or worse, 17% higher, median −18.0%.

Last-hour paths in the best-known cases: not found. What was reported is the multi-hour move. TRB, 31 Dec 2023–1 Jan 2024: −2% for three 4-hour settlements, price from about $200 to above $600. VOXEL, 20 Apr 2025: funding −2%, settlement cut to 2 hours then 1 hour, about +230% in 24 hours to $0.1345. ALPACA, 24–30 Apr 2025: delisting notice, squeeze, cap later ±4%, perpetual settlement 30 Apr, then a drop of about 58%. MYX, 6–10 Sep 2025: about +1,400% in a week, $89.51 million shorts liquidated against $23.45 million longs. PIPPIN, late 2025: hourly funding as low as −1.7365%, a multi-week climb toward about $0.72. An hour inside those squeezes can exceed 0.25%, and it can also reverse by more than that. The average after costs was not found.

## Estimate

2023–2024: **15%** that the rule made more than 0.25% per trade after costs. No source confirms the +90 bp claim; liquid-coin tests find a few basis points and losses after ordinary fees; the −0.5% last-hour average after costs was not found.

2025–2026: **8%**. Same missing extreme-subset test; from May 2025 extremes move to hourly settlement, and from 18 Sep 2025 short-cycle payments are scaled down; taker fees alone are 0.10% a round trip, and slippage on a $10 million coin can exceed 0.25% on a larger order.
