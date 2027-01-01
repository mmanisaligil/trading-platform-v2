# Result: the repaired 24-hour range passes on September to December 2026

2027-01-01. The [plan](PLAN-CALM-COINS.md) and its numbers were fixed before the prices were downloaded (SHA-256 `60cb0896…ac48a6`, [fingerprints](PLAN-CALM-COINS.sha256)), and the months were opened once. **All three rules pass.**
It is support, not proof: by the plan's own reckoning a repair that does nothing would pass rules 1 and 2 in 24% of cases. It is about how far prices move, not where to, and is no trading edge.

## How often the range held

Goal: 80%. 2026-09-04 to 2026-12-31, 119 days, 115 coins, 50 at a time, 5,950 forecasts. Whole way, 24 hours from midnight UTC.

| | Plain (so far) | **Repaired** | Rule for the repaired one |
|---|---:|---:|---|
| Calmest ten coins of the day | 77.7% | **79.8%** [75, 84] | 75 to 85% |
| Wildest ten | 85.5% | **79.1%** [76, 82] | – |
| Distance between the two, points | 7.8 | **0.8** [−6.9, 4.7] | at most 3.5, and less than plain |
| All 50 | 81.9% | **80.0%** [78, 82] | 75 to 85% |

Without a rule:

| | Plain | Repaired |
|---|---:|---:|
| Bitcoin | 73.9% (88 of 119 days) | 79.8% (95 of 119) |
| Ether | 76.5% (91 of 119) | 78.2% (93 of 119) |
| Quantile loss | 0.2374 | 0.2318, 2.3% lower |
| From six starting times: all 50 | 80 to 82% | 78 to 80% |
| From six starting times: distance between calm and wild | 7.8 to 12.4 | 0.6 to 1.8 |
| Typical width: Bitcoin / Ether / all 50 | ±3.4 / 4.6 / 9.6% | ±4.0 / 5.0 / 9.5% |
| Width for the widest tenth, all 50 | ±30.0% | ±24.7% |

## How far to trust it

- **119 days are few.** The 95% intervals come from nine blocks of 14 days, and the one for the distance reaches from −6.9 to 4.7 points.
- **Bitcoin and Ether alone can't be judged.** The repair changed the answer on 7 days for Bitcoin and 2 for Ether, as a balance. Their shares are uncertain by about ±3 points for both together and more for each.
- **The months differ.** The repaired distance was +6, −2, +1 and −7 points from September to December. In December the plain forecast was the more even one.
- **The six starting times aren't six tests.** They look at nearly the same days.
- Coins still break together: on 11 of 119 days more than half of the 50 did, on 3 more than three quarters.

## What follows

- The repaired forecast replaces the plain one as the candidate for the Predictive Engine. Whether anything is built is the user's decision.
- No further repair on these months. They are no longer unseen for range and volatility forecasts (numbers 2 to 4 of stage 3 in the [roadmap](../../ROADMAP.md)). Nothing about direction or money was worked out, and for that they stay sealed.

## Checks

- Before: the reader equals `lab/crypto/panel.js` for 678 coins; 478,137 hours of August 2026 in the 643 downloaded files equal the saved prices; the old results come out exactly; both ranges hold 80.0% on the days they were learned on; a changed future changes no forecast (150).
- Data: 119 days with 50 coins each, no hour without a price, no coin missing.
- After: [second-count-sealed.mjs](second-count-sealed.mjs) picks the coins, groups and ranges by itself from the raw files and gives all ten shares to two decimals.

Full numbers: [result-sealed.json](result-sealed.json). Prices: `data/sealed-2026-09/` (not in git).
