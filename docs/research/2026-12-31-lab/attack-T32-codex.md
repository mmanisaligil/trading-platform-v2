**T32 has two implementation errors and a timing problem worth fixing before registration.** I checked the code, ran synthetic examples and measured exposure, turnover and instrument scatter. I computed no historical return of the rule.

### 1. Does it reproduce the paper?

**The resets differ from the supplied equations.** In `rebalance.js:70–73`, the code resets to 60% and then applies that day's returns. The quoted formula resets to 60% **instead of** applying those returns.

This matters in two places.

- At threshold zero, the paper's literal signal is always zero. The code produces today's drift.
- On the first business day, the paper's calendar weight is exactly 60%. The code already includes that day's movement.

A synthetic example confirmed both differences. The code's interpretation is economically plausible, but the distinction needs resolving before locking.

The 26 thresholds, averaging, scaling and signs are correct. The last five planned trading days include month-end. The first-day reversal correctly uses the positive sign from four observations earlier, which is the fourth-last trading day of the previous month. It earns the move from the first close to the second close. It need not reverse yesterday's actual position.

**A separate error is the rolling 500-day restart** (`rebalance.js:97–100`). Threshold weights depend on their entire history. Reinitializing them daily changes the signals. Worse, yesterday's reconstructed position differs from yesterday's actual decision by over one percentage point on **2,787 of 6,817 dates**, occasionally by 15.8 points.

### 2. Information available at entry

`rebalance.js:89–102` replaces the yield's publication time with 16:20. The lab's own `macro/data.js:21–32` assigns it to the next morning. The afternoon yield observation and the published value are different things. Neither the final index close nor the published yield supports execution at that same index close.

The half-hour mismatch should generally **hurt** this contrarian rule. When stocks rise late and bonds fall, the rule tends to short stocks and buy bonds. It is charged for a bond decline that happened before entry.

I measured 2,229 full sessions during 2016–24 using the repository's SPY and TLT minute bars. Their last-half-hour correlation was −0.30, with scatter of 32.6 and 17.6 bp respectively. Scaling TLT roughly in half for ten-year exposure and using the threshold component's local sensitivity gives an illustrative downward bias of **0.07 bp per day**, roughly 0.02–0.16 bp using 21-day bootstrap covariance bounds. Calendar sign changes and delayed fills remain unmeasured. The correlation was nearly zero during 2022–24.

### 3. Treasury proxy

I repriced seven-year and ten-year par bonds using the cached DGS7 and DGS10 yields.

| Daily scatter | First period | Second period |
|---|---:|---:|
| Ten-year bond | 51.3 bp | 46.4 bp |
| Seven-year bond | 41.0 bp | 34.9 bp |
| Difference between them | 15.0 bp | 14.8 bp |

The ten-year proxy has **25–33% more scatter**. Correlation is 0.97. This changes both the signal and the exposure. Actual futures also introduce delivery options, financing and rolls. Seven-year repricing is only an approximation.

### 4. Costs

Two basis points per position change is plausible under favorable execution.

- **Micros.** At an illustrative S&P level of 6,000, one MES represents $30,000. Three $10,000 Micro Ultra Treasury contracts approximately match face amounts. Assuming half-tick execution, $1 MES fees and the repository's $0.56 Treasury fee estimate gives about 1.9 bp combined. Wider spreads, rolls and rounding can break that budget. The Micro Ultra differs from the paper's standard contract. Yield futures also reverse the direction of bond exposure.
- **SPY/IEF.** Two bp is plausible commission-free. Two $1 minimum commissions on $1,000 per leg already cost 20 bp. Financing and short borrowing are additional. A 5% net annual funding disadvantage at the measured average absolute exposure of 27% costs approximately 1.35% of capital annually.

The existing fee estimates come from `attack-T27-grok.md:33–39`. Current broker quotations remain unverified.

### 5. Lab accounting

`side: 1`, weighted `ret` and separate positive `cost` are correct under `judge.js:26–44`. Adjacent holding periods correctly avoid overlap. Fix the reconstructed previous weight, charge initial entry and final liquidation, and timestamp `start` and `end` at executable prices. The runner excludes the holding crossing into 2011.

### 6. What a pass establishes

A pass would be useful replication evidence. Only 436 observations from April 2023 onward fall outside the published sample. The lab's corrections cannot account for the authors' research selection.

Ranked follow-up checks:

1. Beat ordinary one-day stock-minus-bond reversal after matching risk, turnover and costs.
2. Test whether threshold history predicts anything beyond today's move and recent cumulative moves.
3. Compare actual month-end dates against shifted placebo dates.
4. Verify predicted institutional flow direction and intraday timing.
5. Repeat outside the published sample, without crash periods, with synchronized futures prices.

### 7. Chance of passing

Using the supplied scatter and independent-day normal approximations, required net daily effects are **1.85, 2.23 and 2.11 bp** respectively.

Assuming the published effect transfers unchanged and deducting modeled turnover costs, approximate joint power is **90%**. At three-quarters strength it is **52%** and at half strength **11%**. These are hypothetical power calculations. The actual 21-day bootstrap can differ substantially.

### Required changes before registration

1. Implement the literal reset branches without same-day drift.
2. Carry threshold state continuously from 1994 and retain actual previous positions.
3. Use synchronized, observable signal prices and subsequent executable fills on both legs, including early closes.
4. Use actual Treasury futures or explicitly register a seven-year proxy replication.
5. Charge boundary transactions and preregister financing, rolls and a higher-cost sensitivity.

**LOCK AFTER THESE CHANGES**