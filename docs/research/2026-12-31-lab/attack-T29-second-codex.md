**Verdict — DON'T LOCK yet.** The deeper entry is more credible economically. I found a real delisting error and a period-boundary inconsistency. Fix both before registration. My blind probability of passing all three marks is **25%**.

## 1. Code audit

All five synthetic tests passed. An independent, counts-only replay reproduced all **5,186 fills** and every annual count.

| Check | Finding |
|---|---|
| Midnight | Reconstructing yesterday from an empty book (`dips.js:77`) can lose earlier positions. A continuous replay including every calendar day agreed on ordinary days. |
| Period boundary | December 31, 2023 is excluded, yet its hypothetical 20:00 TRBUSDT purchase suppresses a January 1 midnight purchase, moving entry to 02:00. Define whether positions actually carry across periods. |
| Capacity | The 101-fill day, May 19, 2021, peaked at 50 simultaneous holdings. Legitimate recycling. However, overnight holdings removed from today's universe plus today's orders reached **52 potential commitments**. Reserve their places. |
| `end` | `t+D` understates exposure for 1,011 fills exiting at or after midnight. Entry-day attribution with 14-day blocks is defensible. Track actual liquidation separately for period eligibility. Simply extending `end` would trigger `mergeOverlaps` and distort daily observations. |
| Execution | Strict penetration is correct. Of 2,062 entries with local minute coverage, all crossed the threshold. All 2,056 checkable ordinary exit opens matched minute data. First print remains an execution assumption. 177 reentries occurred in the previous position's exit hour. |
| Funding | Correct sign and `(i,b]` convention. 1,343 exits coincide with funding records. Settlement timing and trade-open prices introduce approximation. [Binance funding rules](https://www.binance.com/en-AE/support/faq/detail/360033525031) |

**The decisive defect is AIAUSDT.** A December 11, 2025 purchase at 11:00 is carried **960 hours** into January 20. Binance [automatically settled it at 12:15](https://www.binance.com/en/support/announcement/detail/20eee4109e06448992f0557bf798bb36) and [launched another contract](https://www.binance.com/en/support/announcement/detail/4e7c59d4078e4babbc191c80fe6698e7). The price-jump heuristic missed this.

LUNA, FTT and HIFI also reach the last-price fallback. Verify entry restrictions and actual settlement prices individually. [Binance settlement rules](https://www.binance.com/en/support/faq/detail/dd60dfbf654d4055aa6b217ea6d5ddba)

The retrospective halt preprocessing remains a potential leak. The existing leak test cannot detect it. Explicitly requiring positive previous-hour trades at midnight changed zero selected lists.

## 2. Blind forecast

| Period | Expected net/fill | Subjective 80% range |
|---|---:|---:|
| 2020–2023 | +180 bp | +40 to +320 bp |
| 2024–August 2026 | +70 bp | −35 to +175 bp |

I expect roughly half the early reported effect to transfer. Similar annual counts strengthen the mechanism, but undisclosed entry timing, holding periods, universe and publication selection warrant substantial discounting. Recent deterioration makes confirmation the bottleneck. I relied on your study figures because the article was inaccessible.

Using correlated forecast distributions (ρ=0.45) and your approximate hurdles gives **25% joint passage**, roughly 19–27% across correlation assumptions. Actual bootstrap thresholds depend on crash clustering.

## 3. What a pass establishes

Independent implementation would corroborate historical profitability under these assumptions. Both periods informed the choice indirectly through AlgoLab, including matching fill counts. Consequently, even the multiplicity-adjusted result cannot establish independent predictive validity.

**First inspect the largest absolute contributors**, individually and by crash day. Reconstruct their entries and exits from raw minute or trade records. Check timestamps, erroneous lows, contract units, delistings, funding and exchange outages. Then remove the largest day and largest fortnight separately and repeat the verdict.

No test-period average returns were calculated or inspected. No files changed.