# Result: the 24-hour range still holds on 2024 to August 2026

2027-01-01. The [rules](METHOD-NEWER.md) were written before these years were opened (SHA-256 `1f1c81d2…f9dc03`), and they were opened once. **All seven rules pass.** The forecast is the one from
[2021 to 2023](RESULT.md), unchanged. It is about how far prices move, not where to, and is no trading edge.

## How often it held

Goal: 80%. Whole way, 24 hours. 974 days, 337 coins, 50 at a time, 48,700 forecasts.

| | 2024 to August 2026 | 2021 to 2023 | Rule |
|---|---:|---:|---|
| Overall | **80.7%** [79.3, 82.2] | 80.8% | 78 to 82% |
| By year | 81 / 81 / 81 | 83 / 81 / 79 | 75 to 85% |
| Calm / normal / wild | 77 / 81 / 84 | 78 / 80 / 83 | 75 to 85% |
| Broken above / below | 9 / 10 | 9 / 10 | 5 to 15% |
| Bitcoin / Ether | **76 / 77** | 79 / 78 | 75 to 85% |
| Lower loss than the constant range | 8% [5, 11] | 10% | above zero |
| By starting time, 00 to 20 UTC | 80 to 82% | 79 to 81% | 75 to 85% |

- **The constant range fails again in the same place:** 88% when calm, 69% when wild.
- **No quarter fell apart:** between 78% and 84% in all eleven; the constant range went from 72% to 86%.
- **The factor barely moves:** 1.63, 1.63, 1.62. The one of 2023 kept unchanged would have held 80.4%.
- **Coins that had no forecast before 2024** (228 of them) held 82%.
- The price at the end of the span: 80.3%.

## Where it is weak

- **Bitcoin and Ether are a little too narrow in both periods.** Bitcoin held 76.4%, which is more than chance explains (one standard error is about 1.3 points). One factor serves all coins. A screen must show each coin's own record, not "80%" alone.
- **Calm is a little too narrow, wild a little too wide,** in both periods.
- **Coins break together:** on 11% of days more than half of the 50 did, on 5% more than three quarters. On 2024-03-05 and 2024-08-05 all did.
- **Breaks can be large:** typically 1.3 times the range, in the worst tenth at least 2.3 times.
- One of 61 coins with at least 180 forecasts was outside 70% to 90%: OM, 91%.
- It ends on 2026-08-31. The sealed months since 2026-09-04 weren't touched.

Both weaknesses are left as they are. Repairing them on these years would be fitting.

## Typical width

| 24 hours, whole way | Quiet | Typical | Wide |
|---|---:|---:|---:|
| Bitcoin | ±2.5% | ±3.7% | ±5.4% |
| Ether | ±3.7% | ±5.3% | ±7.3% |
| The 50 busiest coins | ±4.9% | ±9.2% | ±18.2% |

Logarithms × 100, close to percent for small moves. At ±18 the real edges are about +20% and −17%.

## Checks

- The program gave exactly the old numbers for 2021 to 2023 first (`newer.mjs old`).
- [newer-counts.mjs](newer-counts.mjs), run before opening: 974 days with 50 coins each, 158 of 1.17 million hours without a price, no stock contract or stablecoin among the names.
- [second-count-newer.mjs](second-count-newer.mjs): a separate count for Bitcoin and Ether from the raw files, started at 00 and 12 UTC, gives the same shares to two decimals.

**These years are no longer unseen for range and volatility forecasts.** Stage 3 of the [roadmap](../../ROADMAP.md) plans such forecasts (numbers 2 to 4) with this same second period; a new one of that kind needs newer months. For questions about direction or money nothing was opened.

Full numbers: [result-newer.json](result-newer.json).
