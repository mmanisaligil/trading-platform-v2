**T15 is not ready to lock.** I found a look-ahead that contaminates the first period, several ways to manufacture profits without executable trades, and a judge that gives too many false positives under plausible funding-return dynamics.

All four existing carry tests passed. I ran additional synthetic cases using the repository's actual calculation functions. I did not open the historical datasets, run either research period, or change any files.

The figures below are **basis points per week on total account equity**. They are demonstrated errors or explicitly stated stress cases, not estimates of their historical frequency. Each leg of one place represents 2.5% of equity, so a 1% error on one leg costs 2.5 bp.

## Findings ranked by potential effect

### 1. Future prices decide historical eligibility and contract units — VERIFIED

`lab/crypto/carry.js:39–63, 77–84` · `lab/crypto/panel.js:63–73` · `lab/core/run.js:51–54`

`addSpot()` calculates the median perpetual-to-spot price ratio across the contract's **entire available history**, including the confirmation period. It uses that median to accept the market and determine its multiplier.

I reproduced this with identical historical prices. Changing only subsequent spot prices changed the earlier spot price from 100 to `NaN`. The existing leak check cannot catch it because it perturbs prices after the matching decision has already been made.

This also makes symbol reuse, redenominations and the LUNA2/DODOX mappings dangerous. A single lifetime multiplier cannot establish historical identity.

**Effect:** A wrongly matched coin moving 50% independently creates 125 bp in one week. A missed 1,000-for-1 unit change can produce vastly larger fictitious returns.

**Smallest fix:** Use effective-dated contract identities and multipliers. Validate matching exclusively against observations available at the decision. Repeat the leak test from raw inputs, including matching and relisting.

### 2. The squeeze rule can miss liquidation completely — VERIFIED

`lab/crypto/carry.js:92–100, 139–143` · `test/lab-carry.test.js:36–40`

The squeeze checks hourly closes against 1.8 times entry. It ignores intrahour highs, maintenance margin, mark price, accumulated funding and actual available collateral.

I supplied a perpetual that opened at 100, reached 210 intrahour and closed at 100. The function returned `squeezed: false`.

A separately margined short can be liquidated while the spot hedge remains open. If spot subsequently returns to 100, its temporary gain disappears.

Even detected squeezes use the triggering close as an executable fill and omit ordinary exit fees.

**Effect:** Approximately **250 bp lost per liquidated place** if its margin is consumed and spot retraces. Several correlated squeezes could consume substantially more.

**Smallest fix:** Simulate margin using adverse intrahour prices, maintenance requirements and funding debits. Use conservative liquidation fills when mark-price history is unavailable. Charge both exit fees.

### 3. Missing prices manufacture profitable exits — VERIFIED

`lab/crypto/carry.js:94–100` · `lab/crypto/panel.js:50–73`

Each leg independently falls back to its last available close. The resulting portfolio can be valued at two different times, neither representing a possible simultaneous exit.

I reproduced the following:

- Both legs enter at 100.
- Spot stops reporting at 100.
- The perpetual exits at 40.
- Funding is zero.

The function reports `ret: 0.6`, a **150 bp account profit**. If the inaccessible spot position is actually worth 40, the economic profit is zero before costs.

There is a second look-ahead here. `alive()` uses the eventual length of a trading interruption to blank earlier bars, while `split()` uses the subsequent reopening price to classify the interruption.

**Effect:** 150 bp demonstrated. Up to 250 bp from treating an economically worthless spot holding as unchanged, before considering larger mismatches.

**Smallest fix:** Keep unresolved inventory on the book. Distinguish missing observations, trading suspensions, delistings and contractual settlements. Require executable exits or apply a predeclared conservative recovery assumption.

### 4. The intended small account cannot necessarily establish the hedge — VERIFIED omission, SUSPECTED execution impact

`lab/crypto/carry.js:134–143` · `docs/REBUILD-PLAN.md:36–38`

The approved plan mentions a $50 account. At that equity, T15 allocates **$1.25 to each leg**.

There is no check for minimum order value, quantity step, matching executable quantities, available margin, or one leg filling while the other fails.

For example, a $5 minimum would make every $1.25 order impossible. Rounding one leg independently also leaves directional exposure.

**Effect:** A completely unexecutable book loses its entire modeled advantage. At neutral funding, that is 10.5 bp/week gross at full occupancy. One unmatched $1.25 leg moving adversely by 40% loses **100 bp** on a $50 account.

**Smallest fix:** Apply effective-dated trading filters to both legs, round to a common hedge quantity, reserve fees and margin, and specify what happens after a partial or failed fill. Report the minimum capital needed to execute the registered book.

### 5. Missing funding is silently treated as zero — VERIFIED

`lab/crypto/fetch-archive.js:74–100` · `lab/crypto/panel.js:42–46, 89–95, 161–164` · `lab/crypto/cross.js:50–57`

The archive stores the funding interval, but the panel discards it. Missing settlements and genuine zero-rate settlements contribute the same amount to funding totals.

The universe checks only the age of the latest record. It does not establish completeness of the preceding seven days or the forthcoming holding period. The downloader also skips existing files without verifying their coverage.

A missing negative settlement can improve both eligibility and realized profit.

**Effect:** One omitted −1% settlement adds 2.5 bp per place, or **50 bp** if shared across twenty places. Three omitted −1% settlements on one distressed coin add 7.5 bp.

**Smallest fix:** Retain settlement intervals, check expected against observed records, and distinguish missing from zero. Reject incomplete selection histories and flag unresolved holding-period cash flows. Verify archive coverage before locking.

### 6. Failed entries and squeezed positions remain in the selection state — VERIFIED

`lab/crypto/carry.js:111–129, 136–143`

The next week's `before` is the previous **selection**, regardless of whether the position actually opened or survived.

I reproduced a failed entry followed by 10 bp of trailing funding. The coin remained eligible through the 7 bp retention threshold. Starting from the actual empty position, it correctly failed the 21 bp entry threshold.

A squeezed-out coin receives the same privilege.

**Effect:** A wrongly retained place suffering 5% negative funding loses 12.5 bp. Twenty unnecessary entries cost **10–13.5 bp** immediately, before their subsequent returns.

**Smallest fix:** Carry forward actual filled, surviving positions. Failed entries and forced exits must return through the ordinary entry rule.

### 7. The neutral funding threshold is numerically unstable — VERIFIED

`lab/crypto/panel.js:89–95, 162` · `lab/crypto/carry.js:36, 114–119`

Cumulative floating-point funding totals are subtracted and compared directly with `0.0021`.

I constructed twenty eligible markets paying exactly 0.01% every eight hours throughout. With an empty prior book:

| Decision | Calculated seven-day funding | Selected |
|---|---:|---:|
| 2020-01-06 | 0.0020999999999999873 | 0 |
| 2020-01-13 | 0.0020999999999999873 | 0 |
| 2020-01-20 | 0.002100000000000008 | 20 |

The economics are identical. The decision changes entirely because of numerical error. This is especially important because the threshold deliberately equals the exchange's neutral rate.

**Effect:** **10.5 bp/week gross** at full occupancy, plus 10–13.5 bp of potentially displaced entry costs. Ranking ties are affected too.

**Smallest fix:** Accumulate funding in integer units at the archive's recorded precision. Compare and rank those integers.

### 8. Period boundaries inherit unpaid positions and omit a week — VERIFIED

`lab/crypto/carry.js:36, 122–147` · `lab/core/run.js:29–37, 87–95` · `lab/core/sealed.js:8–13`

I reconstructed the weekly schedule using the stated August archive endpoint.

| Period | First decision | Last decision | Weeks |
|---|---|---|---:|
| Find | 2020-01-06 | 2023-12-18 | 207 |
| Confirm | 2024-01-01 | 2026-08-24 | 139 |

The December 25, 2023 position ends January 1 at 01:00, so `betsIn()` excludes its return. Nevertheless, confirmation reconstructs that position and uses its ending holdings to calculate turnover and retention.

Consequently, confirmation can inherit a full book without paying its opening costs. Neither period explicitly liquidates its final holdings. The January 2020 start also shortens the stated first period.

**Effect:** A free full-book entry or omitted liquidation is **10–13.5 bp** in the boundary week. Both together could improve the confirmation average by 0.14–0.19 bp/week. The missing week's actual return is unbounded by that calculation.

**Smallest fix:** Define independent periods beginning in cash, with explicit final liquidation, or use contiguous execution-time boundaries and account for every intervening cash flow. Register the precise warm-up and first eligible decision.

### 9. Capital, turnover and the Treasury hurdle use inconsistent conventions — VERIFIED

`lab/crypto/carry.js:95–100, 134–147` · `lab/core/run.js:36–37` · `lab/macro/data.js:21–32`

The price-return formula buys spot quantity determined by the perpetual entry price. Turnover instead assumes equal dollar targets for both legs.

If spot is 105 and the perpetual is 100, a full book requires 52.5% of equity in spot plus 50% in short margin. That exceeds the stated unborrowed capital before fees. The reset also compares old leg values with fixed targets without reconciling current portfolio equity.

Separately, `DTB3` is a bank-discount quotation. Dividing it by 52 understates a simple bill investment return. At a 5% discount rate, a 91-day bill implies approximately 9.85 bp per seven days versus the code's 9.62 bp.

**Effect:** Approximately **0.23 bp/week** of understated Treasury hurdle at 5%, plus about 0.3–0.38 bp per full spot rebalance with a 5% basis. Cash and margin shortfalls can have larger consequences.

**Smallest fix:** Size matched quantities from the actual combined cash requirement, account equity and fees. Charge turnover on actual quantity changes at execution prices. Convert the discount quotation into a consistent seven-day investment return.

### 10. The judge materially over-rejects a plausible zero-mean null — VERIFIED by simulation

`lab/core/judge.js:53–73, 85–96` · `lab/crypto/carry.js:153` · `test/lab-core.test.js:55–79`

The eight-week circular block bootstrap assumes that eight weeks adequately capture persistence. The existing noise tests do not establish that for negatively skewed, persistent funding returns.

I ran the actual `meanTest()` with its registered eight-week block and 20,000 resamples. Each synthetic series had zero expected return, 0.8 weekly autoregression and innovations of +1 bp with 95% probability or −19 bp with 5% probability. I used seed 138 and 100 burn-in weeks.

| Sample length | False positives | Observed rate | 95% Wilson interval |
|---|---:|---:|---:|
| 207 weeks | 111/1,000 | 11.1% | 9.3–13.2% |
| 139 weeks | 113/1,000 | 11.3% | 9.5–13.4% |

These are individual nominal 5% tests, not simulations of the complete three-stage verdict.

There is also a numerical defect. For 207 identical weekly returns, 1 bp produces `p = 1`, while 0.1 bp produces `p ≈ 0.00005`. Floating-point residue determines whether the estimated spread is treated as zero.

**Effect:** No direct change to booked returns. One simulated zero-edge first period reported **+4.03 bp/week with p = 0.0193**. A false pass is entirely possible.

**Smallest fix:** Add a scale-aware degeneracy check. Before opening either period, calibrate the inference procedure against persistent, skewed and rare-loss nulls at these exact sample lengths. Pre-register a dependence-robust test and demonstrate its false-positive rate.

## What I checked and would keep

- **Funding direction is correct.** Positive funding benefits the short. The spot and perpetual price legs also have the correct signs.
- **Decision-time funding exclusion is correct.** `panel.js:162` excludes the settlement stamped just after the decision hour.
- **Execution-boundary funding needs an explicit convention.** `carry.js:99` assumes settlement precedes the opening trade. A settlement stamped milliseconds after the hour does not establish that ordering. At a 1% coincident settlement, the ambiguity is 2.5 bp per place.
- **The Treasury comparison deducts trading costs once.** `base = bill + cost` correctly produces after-cost excess returns through `run.js:37`. The problem is the bill conversion and portfolio accounting.
- **The sealed cutoff is respected by the price loaders.** The contamination identified in finding 1 is between the two research periods.

The immediate blockers are the future-dependent market matching, fictitious exits, liquidation model and invalid selection state. Fix those before spending the first-period run. The judge also needs calibration before its p-values can support a pass.

**DO NOT LOCK**