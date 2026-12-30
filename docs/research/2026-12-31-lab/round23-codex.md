# The case against the claim

**Cheaper trading would have made money historically. Whether those profits are available today is much less certain.** The largest threat is the instability of the gains themselves.

I rebuilt the locked rules from `rollout.js` and `payday.js`, using the lab’s own accounting. All three headline figures reproduce. No thresholds were changed. T33 stops at December 2024.

## 1. What actually earned money?

All figures below are basis points before trading costs, including applicable funding. Coins traded together count as one observation.

| Year | T19 | T20 | T33 |
|---|---:|---:|---:|
| 2020 | 80.7 | 32.5 | 152.4 |
| 2021 | 67.6 | 35.3 | 29.9 |
| 2022 | 58.8 | 39.8 | 85.0 |
| 2023 | 43.6 | 9.0 | 39.4 |
| 2024 | 18.5 | 7.3 | 38.0 |
| 2025 | 0.5 | 13.8 | — |
| 2026 through August | 42.2 | 11.2 | — |

Unless specified otherwise, the following comparisons use January 2024 through August 2026 for T19 and T20, and 2023–24 for T33.

| | T19 | T20 | T33 |
|---|---:|---:|---:|
| Trades | 3,624 | 13,605 | 1,119 |
| Distinct moments | 3,071 | 8,733 | 861 |
| Gross gain | 19.87 | 11.28 | 38.77 |
| Original cost | 16.00 | 18.16 | 21.22 |
| Net gain | 3.87 | −6.88 | 17.55 |
| Lab error | 9.90 | 3.70 | 10.69 |
| Error grouping by day | 10.09 | 4.03 | 10.82 |
| Without best ten moments | 8.17 | 6.86 | 23.05 |
| Without best three months | 6.17 | 5.90 | 27.48 |

**At 6 bp, removing three exceptional months practically eliminates both ranking trades.** T19’s three best months all occurred in 2026.

### By preceding 24-hour turnover

| Dollars traded | T19 | T20 | T33 |
|---|---:|---:|---:|
| Under $100m | — | 8.5 | −29.5 |
| $100–240m | — | 12.3 | 2.9 |
| $240m–1bn | 5.8 | 6.1 | 42.5 |
| Above $1bn | 67.9 | 51.7 | 67.2 |

The concentration in exceptionally busy coins is striking. These are descriptions of the original trades, with no new selection rule.

## 2. Is it just bid–ask bounce?

The archive contains trades, without historical bid and ask quotes. Exact bounce is unknowable. Moving both orders later gives this check on identical observations.

| Rule and years | Matched trades | Original | +1 min | +2 min | +5 min |
|---|---:|---:|---:|---:|---:|
| T19 2020–23 | 1,786 | 58.8 | 55.5 | 54.7 | 56.3 |
| T19 recent | 3,624 | 19.9 | 17.6 | 13.4 | 18.4 |
| T20 2020–23 | 3,231 | 41.8 | 36.5 | 35.2 | 35.6 |
| T20 recent | 5,343 | 16.1 | 12.7 | 11.1 | 14.4 |
| T33 2020–22 | 817 | 89.7 | 97.2 | 82.3 | 62.6 |
| T33 2023–24 | 1,075 | 37.3 | 40.8 | 41.3 | 39.8 |
| T33 2024 | 484 | 31.6 | 41.2 | 43.6 | 40.0 |

T33’s one-minute delay exits exactly at settlement, shown price-only because payment eligibility is uncertain. Two and five minutes include funding. Without that payment, the 2023–24 figures become **−58.2 and −59.6**.

Switching to the previous minute’s last trade changes recent matched gains by less than 1 bp each. Bounce alone looks insufficient to explain them. T20’s minute coverage is only 39%, disproportionately covering profitable trades.

## 3. One account

T19 and T20 share 2,881 identical trades, 80% of T19. Their daily gains correlate 0.59. T33 overlaps either rule on just 23 of 1,119 coin trades during 2023–24.

I counted identical orders once, allocated up to 10% per coin, capped total exposure at 100%, and compounded returns. Scatter is annualized daily volatility. Losing-year chances come from 40,000 simulated years resampling fourteen-day stretches. Drawdowns use closed positions.

| Account | Cost | Annual gain | Scatter | Largest drop | Sharpe | Losing year |
|---|---:|---:|---:|---:|---:|---:|
| T19+20, 2024–Aug 26 | 4 | 54% | 33% | 34% | 1.48 | 8% |
| | 6 | 39% | 33% | 36% | 1.15 | 14% |
| | 8 | 25% | 33% | 38% | 0.83 | 23% |
| | 10 | 12% | 33% | 39% | 0.51 | 35% |
| | 16 | −19% | 33% | 55% | −0.46 | 75% |
| T33, 2023–24 | 4 | 17% | 8% | 7.5% | 1.93 | 2% |
| | 6 | 15% | 8% | 7.7% | 1.79 | 3% |
| | 8 | 14% | 8% | 7.9% | 1.66 | 4% |
| | 10 | 13% | 8% | 8.0% | 1.52 | 5% |
| | 16 | 9% | 8% | 8.6% | 1.11 | 12% |
| All three, 2024 only | 4 | 41% | 24% | 15% | 1.57 | 5% |
| | 6 | 30% | 24% | 16% | 1.22 | 10% |
| | 8 | 19% | 24% | 18% | 0.86 | 20% |
| | 10 | 10% | 24% | 19% | 0.51 | 33% |
| | 16 | −15% | 24% | 28% | −0.54 | 76% |

These probabilities assume history repeats. Only one common recent year is available.

## 4. Break-even and fresh evidence

Since 2024, resampling whole days for 90% ranges. New years assume unchanged volatility and frequency, 80% power, one-sided 5% test, 6 bp cost.

| Rule | Break-even bp | 90% range | Full gain | Half gain |
|---|---:|---:|---:|---:|
| T19 | 19.9 | 3.4–36.6 | 8.7 years | 108 years |
| T20 | 11.3 | 4.7–18.0 | 9.6 years | Never |
| T33 | 38.0 | 13.0–62.7 | 1.4 years | 8.4 years |

## 5. Would another venue capture it?

Matched Bybit hourly records give encouraging but incomplete evidence.

| Rule | Matched hours | Binance | Bybit |
|---|---:|---:|---:|
| T19 | 1,085 | 6.3 | 11.4 ± 16.8 |
| T20 | 3,829 | 10.1 | 11.4 ± 6.8 |
| T33, whole-hour prices | 273 | 49.9 | 49.9 ± 19.4 |

Arbitrage transmits ranking-driven selling. Local order flow, spreads and funding differ. Round seven’s ranking-screen explanation weakened substantially in the second period.

T33’s matched spot comparison shows **55 bp of gap closure and −8 bp from the coin itself**. Its entire recent gain may depend on contract behavior. Bybit followed over the hour, but minute-59 execution remains unverified.

## 6. Can someone do it manually?

T19 averages 3.7 trades daily, T20 14. Together, 14.7 distinct trades across 9.2 hours daily, throughout the clock, busiest around 14–16 UTC. Each lasts one hour. Manual execution is unrealistic.

T33 averages 1.5 trades daily, 57 minutes each, predominantly at 07:02, 15:02 and 23:02 UTC. Manual execution is conceivable, although settlement mistakes matter enormously.

**WORTH A FORWARD RECORD**

T33 survives the strongest concentration checks, and actual cross-venue prices give enough encouragement to justify recording executable quotes. T19 and T20 deserve much less confidence because exceptional months carry their affordable edge and convincing fresh evidence could take a decade.