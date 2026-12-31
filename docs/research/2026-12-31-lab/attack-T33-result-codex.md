## 1. Independent rebuild

**All 1,119 trades agree.** I wrote independent Python code using the raw files, importing nothing from `lab/`. I verified the locked file hash and compared my trades against a separate reconstruction of the locked implementation. The register (`lab/tests.jsonl`, lines 83–84) stores totals, so there was no archived trade list to compare directly.

Every symbol, entry hour, entry price, exit price and cost agreed.

| 2023–24 | My result |
|---|---:|
| Trades | 1,119 |
| Moments | 861 |
| Before costs | +38.768 bp |
| After costs | +17.549 bp |
| Standard error | 10.691 bp |
| p-value | 6.860% |

I also reproduced the original 24-moment resampling test.

## 2. Data faults

- **Largest twenty moves.** They ranged from 9.88% to 17.91% in absolute size. All twenty retained their direction using neighbouring minute closes and whole-hour contract prices. Each entry and exit minute contained at least 738 trades. No execution price differed from the preceding close by more than 5.3 bp. They look genuine. Removing all twenty reduces the net result to **+7.57 bp**.
- **Missing minutes.** All 67,140 expected minutes were present. One, XEM on December 1, 2024 at 23:26 UTC, had zero trades. Neither execution was affected. Three apparent DGB opportunities occurred after trading stopped and correctly produced no trades.
- **Relistings.** BNX and TLM restarted after substantial price changes. Seven trades followed those restarts. None crossed them. Removing all seven leaves +17.59 bp.
- **Payment timing.** No payment occurred during a holding period. BLZ on September 13 and XVG on July 11, 2023, both at 11:00 UTC, expected payments that disappeared when four-hour cycles became eight hours. Removing those trades gives +17.66 bp. Two year-end payments lie beyond the permitted cutoff and remain unchecked.
- **Cycle changes.** The backward-looking clock also missed twelve otherwise eligible hours. Replacing the two mistaken hours with those twelve gives +23.99 bp using hindsight. The files cannot establish when the new schedules became publicly known. Six actual payments had the opposite sign from the estimate, including the largest winner, BONK.
- **Volume.** Both archive readers select quote turnover. All 11,171 available minute-to-hour comparisons covering the preceding volume windows agreed within rounding tolerance. I found no unit error.

## 3. Does the payment explain the gap?

I reproduced the quoted **55.4 bp** across 779 moments with 998 same-ticker spot observations. Equal weighting of 350 trading days gives **46.9 ± 6.2 bp**.

I matched confirmed payment hours to the same contract and cycle, with the preceding closing premium within 5 bp, turnover above $10 million and no payment at either end of the control hour. I preferred the same UTC day, then searched within 30 days without reusing controls.

There were 491 matches in training, including 328 same-day matches, and 701 in 2023–24, including 388 same-day matches.

Whole-hour changes below are in bp. Each payment day contributes one observation, with ± one standard error.

| Period and hours | Gap closing | Contract | Coin |
|---|---:|---:|---:|
| 2020–22 payment | +32.6 ± 4.7 | +135.6 ± 42.9 | +103.1 ± 44.2 |
| Without payment | −5.6 ± 4.1 | +16.5 ± 24.9 | +22.1 ± 24.1 |
| **Difference, 216 days** | **+38.1 ± 6.0** | +119.1 ± 50.4 | +81.0 ± 50.9 |
| 2023–24 payment | +27.3 ± 4.9 | +22.3 ± 13.5 | −4.9 ± 14.2 |
| Without payment | +6.0 ± 3.0 | +10.7 ± 12.3 | +4.7 ± 13.8 |
| **Difference, 296 days** | **+21.3 ± 6.1** | +11.7 ± 18.8 | −9.6 ± 20.8 |

Same-day matches alone give +22.5 ± 6.6 bp extra closing in 2023–24. Additionally matching the starting gap and weighted premium history within 10 bp leaves 148 pairs and reduces that difference to +12.5 ± 5.5 bp.

**Where the original 55.4 bp comes from**, retaining its original weights:

- 13.7 bp extra closing associated with payment timing.
- 4.6 bp closing also observed without payment.
- 37.1 bp from 297 unmatched trades, disproportionately involving extreme premiums, whose explanation remains unresolved.

The failed result stands exactly as recorded. Payment timing appears to contribute to gap closing, but the evidence cannot attribute the full 55 bp to payment or establish that shorts buying back caused the contract itself to rise.