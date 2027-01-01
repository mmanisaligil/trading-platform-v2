# Plan: repair the 24-hour range for calm coins, Bitcoin and Ether among them

Written on 2027-01-01, before any price after August 2026 was downloaded. `sealed.mjs` prints this file's SHA-256 with the result. The user asked for a fix for Bitcoin's and Ether's narrow ranges, to be tested on newer months. The design work used 2020 to 2023
only: 2024 to August 2026 wasn't looked at again, and no price after August 2026 was read.

## The cause: calm coins, not these two coins

The [24-hour range](RESULT-NEWER.md) should hold 80% of the time. Bitcoin held 79% and then 76%, Ether 78% and 77%. On 2021 to 2023, sorted each day by how calm a coin is among the 50 ([design-calm-coins.mjs](design-calm-coins.mjs)):

| | Calmest fifth | 2nd | 3rd | 4th | Wildest fifth | Bitcoin | Ether |
|---|---:|---:|---:|---:|---:|---:|---:|
| Plain forecast (now), the first five without Bitcoin and Ether | **78.4%** | 79.3% | 80.8% | 82.1% | **83.4%** | 79.2% | 78.2% |
| Fitted forecast | 79.4% | 79.6% | 80.4% | 80.8% | 81.6% | 81.5% | 79.7% |

- Bitcoin is in the calmest tenth on 96% of days, Ether on 69%. Against the other calm coins on the same days they aren't narrower: +1.3 points [−1.4, 4.2] and +0.3 [−1.8, 2.6].
- **Why:** calm coins tend to get a little wilder and wild ones a little calmer. The plain forecast expects each to stay as it is.

**Dropped: a factor of its own for each coin** ([design-own-factor.mjs](design-own-factor.mjs)). It would have moved Bitcoin and Ether to about 80% as well, but left the other calm coins wrong. Apart from calmness, a coin's miss in one year says nothing about the next (55 pairs of years, correlation 0.00).

## The fix

**Use the fitted forecast for all 50 coins,** exactly as [METHOD](METHOD.md) described it before any result: the weights of day, week and month are learned by least squares on logarithms, then one factor for all coins. Nothing new is invented or tuned.

It passed all six rules on 2021 to 2023, with about one point less loss than the plain one. METHOD allowed it only if the plain one failed, and METHOD-NEWER took it off the list. **Bringing it back is therefore a second attempt** and has to prove itself on months nobody has seen.

It is learned once, on 2020 to August 2026, and its weights and factor are written into this file before any newer price is read. That reads the years opened today again, for learning only; no share is worked out on them.

**Learned on 2027-01-01, before any newer price was downloaded** ([learn-repair.mjs](learn-repair.mjs), [repair.json](repair.json), 109,394 forecasts). Mean squared hourly move expected = exp(−1.21912 + 0.39664 × ln day + 0.32329 × ln week + 0.16751 × ln month).
Range = its root × √24 × **1.92195**. The plain range it is compared with, learned the same way: volatility now × √24 × **1.61932**.

## The test

One look at **2026-09-04 to 2026-12-31**, 119 days, the 50 busiest coins of each day, whole way, from midnight UTC. Groups: the calmest and the wildest ten coins of each day by the plain volatility now, Bitcoin and Ether included.

**Passes if all three hold:**

1. The fitted range holds about equally often for calm and wild coins: at most **3.5 points** apart. That is halfway between the fitted (2.0) and the plain forecast (5.1) on the old years.
2. All coins together and the calmest ten: 75% to 85% each.
3. The two groups are closer together than with the plain forecast on the same days.

**Shown without a rule:** Bitcoin and Ether alone, both forecasts' losses, the six starting times, each month, typical width.

**If it fails,** the plain forecast stays, with each coin's own record beside it, and no further repair is tried on these months.

### How far four months can be trusted ([design-months.mjs](design-months.mjs))

Drawn from the days of 2021 to 2023, for rules 1 and 2:

| Newer days | Yes, if repaired | Yes, if nothing was repaired |
|---:|---:|---:|
| **119** (what exists today) | **81%** | **24%** |
| 243 (until early May 2027) | 92% | 20% |
| 365 (until early September 2027) | 95% | 14% |

**Four months can say something about calm coins as a group, not about Bitcoin and Ether alone:** their own share would be uncertain by ±2.8 points, as large as the fault itself. A yes is support, not proof.

**Recommendation: look now.** A wrong yes costs little, because the two forecasts differ by a few points at most and a screen would keep showing each coin's own record. Waiting until September gives a firmer answer.

## What it costs

- **Sealed months are opened for the first time,** for range and volatility forecasts only. Nothing about direction or money is worked out, but those months are then no longer unseen for the forecasts 2 to 4 of stage 3 in the [roadmap](../../ROADMAP.md).
- **A download:** hourly futures prices from Binance's public archive for every coin contract, September to December 2026, into a folder of its own. `lab/` is frozen and its loaders stop at 2026-09-04, so the test gets its own small reader.

## Checks first

The reader gives the saved prices for August 2026 to the digit; the program gives the fitted and plain numbers of [RESULT](RESULT.md); a changed future changes no forecast; counts of days and coins come before any share; afterwards a separate count from the raw files.

## The user's yes

Given on 2027-01-01 for this plan: learning once on all years up to August 2026, the download, and opening 2026-09-04 to 2026-12-31 once for it.
