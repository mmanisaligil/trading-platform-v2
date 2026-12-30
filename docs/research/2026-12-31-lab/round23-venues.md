# Round 23: could the trades that die of costs be done more cheaply elsewhere?

Written by Claude on 2026-12-31. Grok's run ended without a report (its weekly limit was reached). These are its search results and my own reading and measuring.

**The question.** T19, T20 and T33 earned 20, 11 and 39 bp a trade before costs in years they weren't built on, and cost 16, 18 and 21 on Binance, of which 10 are fees.

| Venue | Trading fee | Access from Turkey, by its own terms | Cost |
|---|---|---|---|
| Lighter | none for ordinary accounts, orders delayed by 0.3 s | **barred.** Turkey was added to its terms on 16 December 2026 ([terms](https://lighter.xyz/terms), [change](https://dexsheet.com/changes/2026-12-16-lighter-adds-turkey-to-restricted-countries/)); the terms cover its data interface too, so nothing was measured there | the cheapest by far on large coins, about 1 bp a side ([LiquidView](https://www.liquidview.app/blog/sol-perp-execution-cost-december-2026)) |
| Variational Omni | none; its own market maker quotes every price | not named ([list](https://docs.variational.io/legal/restricted-persons)) | measured, see below |
| Paradex | none for orders placed on its website | not named ([list](https://www.paradex.trade/restricted-persons)) | about 12 bp there and back on SOL; 72 markets, so most of our coins are missing |
| Hyperliquid | 0.045% a side | not checked | 9 bp of fees; the spread on smaller coins is 5.2 bp against 3.0 on Binance (November 2026) |
| MEXC | not checked | not named, but its sites are blocked in Turkey ([overview](https://www.coinperps.com/learn/mexc-restricted-countries)) | not measured |

"Not named" is not permission. What Turkish rules say about foreign venues has to be checked before any money goes there.

**Measured** (`venue-spreads.mjs`): Omni's quotes for a $1,000 order against Binance's best bid and ask. The quotes are indicative and were 14 to 70 seconds old, which doesn't change their width. First sample 02:35 on 31 December.

| Coins | Omni, there and back | Binance spread plus 10 bp of fees |
|---|---|---|
| more than $500 million a day (10 coins) | 6.5 bp | 11 |
| $100 to 500 million (25) | 7.9 | 11 |
| $10 to 50 million (86) | 20.7 | 12 |
| $10 million or more and moved 10% or more in 24 hours (26) | **43** | **13** |

**Corrected the same night:** the 43 bp come mostly from small coins (20 of the 26 trade less than $100 million a day). Of the busiest, more than $240 million a day, five had moved 10% or more; there the middle cost was 12 bp against 11 on Binance. T19 trades only such coins.

**So no, it isn't cheaper.** Without a fee the cost sits in the spread, and it widens on the coins that have just moved. What T33 would cost there, in the hour before a large payment, wasn't measured.

The quotes come from the read interface that Variational documents for builders, within its limits. Its terms forbid reading by "unauthorized" software; nothing was collected beyond that page.
