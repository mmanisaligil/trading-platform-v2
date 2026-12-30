**Verdict: DON'T LOCK yet.** The economic mechanism is credible, and the resting entry is substantially more defensible than buying a crash with a market order. But there are two historical simulation defects worth fixing before spending a registered test. My prior probability of passing all three hurdles is **about 9%**.

## 1. Code audit

| Check | Finding |
|---|---|
| Look-ahead | The order uses the previous close and selection uses completed hours. Correct. **However**, `panel.js:51–60` retrospectively blanks entire halts lasting 24 hours and truncates histories at the last trade. At midnight, whether an earlier flat hour counts can therefore depend on subsequent trading. |
| Leak test | `panel.js:118–126` changes future values on an already constructed panel. It cannot detect that preprocessing leak. Nor does `run.js:57–62` check the intraday decisions inside `outcome`. |
| Hours | Correct. A fill at 14:37 exits at 16:00. Setting `i=b-1` prevents overlapping positions. The last possible exit is midnight. |
| Funding | Correct sign for longs. The calculation charges settlements in `(i,b]`. It uses trade opens instead of mark prices and assumes settlement precedes the exit. Binance says settlement can take up to one minute. [Funding rules](https://www.binance.com/en-AE/support/faq/detail/360033525031) |
| Dead coins | Included by construction if present in the archive. Archive completeness remains unverified. **`dips.js:38–40` sells at a previous close when the exit is missing. That price may be impossible to obtain.** Binance's delisting settlement uses a 30-minute index average. [Settlement rules](https://www.binance.com/en/support/faq/detail/dd60dfbf654d4055aa6b217ea6d5ddba) |
| Relistings | The split heuristic requires a gap exceeding six hours and a log-price jump exceeding 0.5. It can miss changed units or mistake a genuine collapse for a relisting. |
| Capital | No simultaneous double allocation under instantaneous exits. Repeated intraday losses can nevertheless leave insufficient equity for subsequent fixed-size orders. Fees also require collateral. |
| Daily averaging | Correct fixed fiftieths, one book observation, 14-day blocks. Zero-fill days count, except that days with fewer than ten eligible contracts disappear entirely. `live(720)` actually requires 721 hours. |

## 2. Are the fills honest?

**Mostly, conditional on the order already being live.**

- Binance's `PERCENT_PRICE` restriction sets a **ceiling for buys and floor for sells**. A resting bid 5% below mark is ordinarily permissible. A crashing market can obstruct the exit. [Binance rules](https://www.binance.com/en/support/announcement/detail/7bc0d0e0625a46e2995181ef8408d765)
- A genuine ordinary trade through your bid should consume the queue ahead of you. A fleeting wick is precisely what a resting order can capture. Mark-price or erroneous candles cannot establish execution.
- The 10 bp penetration requirement is reasonable evidence of execution, although it selectively discards shallow fills. The code uses strict `<` instead of `≤`.
- An opening-second plunge may precede submission. A post-only order submitted after the plunge could be rejected. Cancellation and replacement also take time. Binance documented a 36-minute ETH perpetual system incident in October 2021. [Incident report](https://www.binance.com/en/support/announcement/detail/ac36b3f5f3814a7f94b2e7d097966007)
- At $1,000–5,000, each ticket is $20–100. BTC's minimum rose to $100 in November 2023 and fell to $50 in April 2026. ETH's rose to $20. Quantity rounding can invalidate even nominally sufficient tickets. [2023 changes](https://www.binance.com/en/support/announcement/detail/e4384cba297a4bd2a154be644d5d76f9) · [2026 changes](https://www.binance.com/en-ZA/support/announcement/detail/10999fd17dc045de801c0c78ab29e6fc)

## 3. Exit costs

My estimates for $50–100 exits after 60–120 minutes, including the 5 bp fee:

| Market condition | All-in exit |
|---|---:|
| Major contracts, normalized | 5–8 bp |
| Other busy contracts | 6–12 bp |
| Thinner top-50 contracts | 8–20 bp |
| Continuing liquidation cascade | 20–100+ bp |

These are judgment ranges. I found no directly matched historical execution study. [Kaiko](https://www.kaiko.com/resources/how-3-21b-vanished-in-60-seconds-october-2025-crypto-crash-explained-through-7-charts) measured Binance BTC perpetual spreads of 2.50 bp during October 2025's cascade. [Pearlixa](https://pearlixa.com/insights/crypto-order-books-in-liquidation-cascades) found typical worst-point depth depletion of 2.7× across 60 cascades, exceeding 1,000× in October 2025.

**10/15 bp is plausible for ordinary exits, optimistic for the correlated tail.** The first trade can also be at the ask when your sale receives the bid.

## 4. Published rebound evidence

[Clometrix's Binance spot crash database](https://www.clometrix.com/flash-crashes) reports the following BTC events:

| Date | Fall | Fraction recovered within an hour |
|---|---:|---:|
| March 12, 2020 | 15.9% | 68.6% |
| May 19, 2021 | 18.0% | 100% |
| December 4, 2021 | 14.6% | 82.3% |
| March 7, 2025 | 5.2% | 21.6% |
| October 10, 2025 | 11.4% | 91.5% |

During October 2025, Binance BTC and ETH returned sustainably within 5% of their pre-crash prices 25 and 29 minutes after their lows. SOL and XRP failed to do so by 23:00 UTC. [Cross-exchange reconstruction](https://getcryptoalert.com/guides/crypto-flash-crash-measured/)

The critical distinction is buying at −5% versus buying at the eventual bottom. A 20% collapse followed by recovery of 70% of the fall still leaves your purchase underwater.

**Shrinkage is plausible but unproven.** These examples establish rebounds, without establishing a persistent profitable entry or a monotonic decline.

## 5. Blind forecast

| Period | True net gain/fill prior | Subjective 80% range |
|---|---:|---:|
| 2020–2023 | +12 bp | −20 to +44 bp |
| 2024–2026 | +2 bp | −24 to +28 bp |

I discount the early spot result heavily for survivor selection, deteriorating quarters, competition and adverse selection.

Using your hurdles, approximate sampling errors of 15/11 bp and correlated priors (ρ=0.6), I estimate **9% joint passage**, approximately 5–12% across correlation assumptions. The pooled test shares both samples.

These are forecasts only. I inspected no test-period returns.

## 6. One change

**Replace the stale-price exit fallback with an executable exit rule.** Hold through a suspension until trading resumes, or use the documented delisting settlement, retaining funding and occupied capital throughout.

The strategy deliberately buys distressed contracts. Its treatment of contracts that stop trading is consequently central to the hypothesis. Fix the separate preprocessing leak before registration too. Leave 5%, the holding period and the cost tiers untouched.