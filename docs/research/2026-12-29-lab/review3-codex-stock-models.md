**Both models have pre-lock blockers.** I found 12 material issues, ranked by potential effect. The most serious are historical universe selection, exit accounting and statistical significance.

I inspected all 13 requested files and used synthetic, in-memory examples to check the arithmetic. I changed nothing, opened neither historical period and did not access the excluded paths. The numerical examples below establish possible effects, not their frequency in the actual data.

### 1. Both — Future corporate status determines historical eligibility

**Verified mechanism. Historical impact unmeasured.**

`lab/stocks/fetch-daily.js:30–37,46–49` · `lab/stocks/panel.js:26–30`

The historical universe starts from a contemporary asset snapshot. Current exchange, symbol and company name determine whether historical bars are considered. Including inactive assets does not eliminate this bias. The repository itself documents a ticker-reuse failure involving SNDK in `tools/lib/alpaca.js:14–15`.

A liquid company subsequently transferred to OTC can disappear from its entire listed history. Its decline, peer contributions and training examples disappear with it. A single omitted 50% loss represents 125 bp of T13 or 50 bp of T14 at full individual weight.

**Smallest fix:** Remove present-day exchange and name exclusions from historical eligibility. Resolve ticker identity as of the historical date and reject unresolved histories.

### 2. Both — The dollar-volume prefilter looks into the future

**Verified with synthetic data.**

`lab/stocks/fetch-daily.js:56–65` · `lab/stocks/panel.js:37–39`

The decision to obtain split-only dollar volume uses the maximum 60-row average of **dividend-adjusted** close times volume over the entire sample.

I reproduced a stock averaging $18 million whose later dividend adjustment reduces that figure to $14.4 million. It disappears. Giving it a subsequent $30 million quarter restores its earlier eligibility.

This can change historical membership whenever such a name belongs inside the required top 500 or 1,000. The leak check cannot detect it because the discarded histories are already absent.

**Smallest fix:** Obtain split-only dollar volume for every candidate before applying any liquidity screen. Eliminate the retrospective adjusted-price prefilter.

### 3. T13 — Independently cached adjustment bases can manufacture enormous returns

**Verified arithmetic. Actual cache mismatch suspected.**

`lab/stocks/mornings.js:86–90` · `lab/stocks/fetch-daily.js:40,56–65` · `lab/stocks/fetch-mornings.js:21,28`

The reconstructed close divides split-only dollar volume by volume from a separately downloaded daily file. Morning prices come from another independently resumable download. Nothing verifies that their split adjustments share the same vintage.

I reproduced a two-for-one split between downloads. The reconstructed historical close was $100 against a morning entry of $50. A genuinely flat position earned a fictional **250 bp on the whole book**. It also corrupts the gap and training target.

This does not require dividends to adjust volume.

**Smallest fix:** Save split-only close directly alongside dollar volume and validate a common adjustment vintage across daily and morning histories. Reject inconsistent caches.

### 4. T14 — A missing exit opening price creates a retrospective fill

**Verified with synthetic data.**

`lab/stocks/weekly.js:58–64,95–103` · `test/lab-stock-model.test.js:55–60`

When the scheduled exit opening price is absent, `held()` sells at an earlier closing price. It cannot distinguish permanent disappearance from a temporary halt.

I reproduced a $100 purchase, a last close of $100, a missing exit opening and a subsequent reopening at $20. The book records zero loss and releases the capital. The missing loss is **80 bp** on one 1% long. Short-side exposure has no comparable upper bound.

The existing test explicitly endorses the retrospective exit.

**Smallest fix:** Carry an unexitable position until an executable price exists. Flag unresolved terminal positions under a predetermined conservative settlement rule. Apply the same treatment to training labels.

### 5. T13 — A filled position can disappear together with its costs

**Verified with synthetic data.**

`lab/stocks/morning.js:91–97` · `lab/stocks/mornings.js:67–69,87–90` · `lab/stocks/model.js:96–100`

The outcome tests whether the entire return is finite. Consequently, a valid 10:05 entry followed by a missing reconstructed close receives exactly the treatment promised for an unfilled entry.

With a $100 entry and an $80 economic exit, removing the closing observation improved the reported book by **50.25 bp**, including the avoided trading cost. Training also discards that observation.

**Smallest fix:** Establish fills from the entry independently. Charge filled positions and explicitly resolve missing exits. Refuse to score unresolved fills.

### 6. Both — The bootstrap can substantially understate the p-value

**Verified counterexample. Actual dependence remains unmeasured.**

`lab/core/judge.js:53–73` · `lab/stocks/morning.js:104` · `lab/stocks/weekly.js:109`

The judge resamples 20 daily observations or six weekly observations. Both models retain the same fitted parameters for an entire quarter. A common quarterly forecasting error can persist beyond those blocks.

I ran the actual `meanTest()` implementation on a zero-mean process with 12 independent quarterly shocks, each equally likely to be +10 or −10 bp. Eight were positive, arranged `++−` four times.

| Synthetic book | Observations | Judge p | Exact one-sided p |
|---|---:|---:|---:|
| T13 | 720 | 0.02365 | 0.19385 |
| T14 | 144 | 0.04645 | 0.19385 |

Both clear the first-period threshold incorrectly under this null. Quarterly refitting alone does not establish that this dependence exists in the real returns.

**Smallest fix:** Calibrate the judge against persistent quarterly shocks before locking. Preserve whole refit quarters in the resampling when that dependence must be covered.

### 7. T13 — One missing morning file can silently erase an entire month

**Verified with synthetic data.**

`lab/stocks/morning.js:68–77,101` · `lab/stocks/mornings.js:25–36`

Monthly peers require the morning file for the first exchange session of the month, even though their calculation uses earlier daily history.

I removed the first morning from a synthetic month. Every subsequent session that month returned no facts despite complete files for those dates. The following month recovered.

This can remove roughly 20 book observations and their training examples. A missing adverse month improves the reported mean and changes the bootstrap sample.

**Smallest fix:** Build monthly peers from the preceding daily view directly. Validate expected morning-file coverage before scoring and reject unexplained missing sessions.

### 8. Both — Liquidity ranking precedes the promised eligibility test

**Verified with synthetic data.**

`lab/stocks/morning.js:8–9,38` · `lab/stocks/weekly.js:8–9,40` · `lab/stocks/model.js:18–27` · `lab/stocks/panel.js:50–60,96–98`

Both books select the liquidity leaders first and discard stocks lacking sufficient history afterward. Eligible lower-ranked stocks never replace them.

A newly listed stock with 100 sessions can displace a fully eligible stock from T14 for another 153 sessions. My synthetic panels produced 499 and 999 candidates despite sufficient eligible replacements.

This affects every cross-sectional rank, market beta and peer calculation, potentially changing multiple holdings.

**Smallest fix:** Apply the required history test before selecting the liquidity leaders. Make the panel retention and morning-fetch selection support that ordering.

### 9. T13 — The morning volume comparison uses selectively available history

**Verified with synthetic data.**

`lab/stocks/fetch-mornings.js:21–25` · `lab/stocks/morning.js:47–50,59` · `lab/stocks/mornings.js:65–71`

Morning files cover each date's top 550. A current candidate can therefore lack earlier morning observations simply because it was less liquid then. The calculation averages whichever positive observations remain, accepts ten of fourteen and otherwise substitutes a missing rank.

In my synthetic example, removing six earlier morning records changed both the volume and volume-conditioned movement ranks from **+0.5 to zero**, with identical actual trading activity.

**Smallest fix:** Establish the complete preceding morning history for each eligible name. Distinguish absent coverage from genuine zero volume and calculate the specified 14-session comparison consistently.

### 10. T13 — The recorded market-data entitlement cannot support its decision clock

**Conditional on the project's documented free-tier entitlement.**

`lab/stocks/fetch-mornings.js:28` · `lab/stocks/morning.js:10–11,38–46` · `tools/lib/alpaca.js:9–12` · `docs/DECISIONS.md:25`

T13 uses consolidated SIP observations through 10:00 and enters at 10:05. The repository records a 15-minute restriction on recent SIP data.

Under that entitlement, the final half-hour observations cannot be obtained by entry time. A sharp 09:55–10:00 move could determine a position using information unavailable to the implementation. This potentially affects every decision.

**Smallest fix:** Establish the actual availability time of the specified observations and enforce it in the decision clock. Reject the proposed execution clock if that entitlement remains binding.

### 11. T14 — The 21-day movement-per-dollar input has a 60-day denominator

**Verified with synthetic data.**

`lab/stocks/weekly.js:36,45–52` · `lab/stocks/panel.js:40–46`

The numerator covers 21 returns. The denominator is the 60-session average dollar volume.

Consider equal movement in two stocks. A traded $1 billion daily for 39 sessions and $100 million for the latest 21. B consistently traded $200 million. The intended recent comparison makes A twice as sensitive per dollar. The code gives A only 0.292 times B's value.

I reproduced a reversal between the extreme ranks of this input.

**Smallest fix:** Calculate the denominator from the matching 21 sessions of the existing dollar-volume series.

### 12. T14 — Turnover crosses a period boundary that returns cannot cross

**Verified with synthetic data.**

`lab/stocks/weekly.js:79–85,91–103` · `lab/core/run.js:29–36,92–94`

The runner excludes a holding interval spanning the first and second periods. Nevertheless, the first confirmation rebalance reconstructs its previous holdings from that excluded interval. The final scored portfolio also receives no liquidation charge.

With unchanged weights and flat prices, my synthetic confirmation book paid 0.9615 bp instead of 5.9615 bp on its first observation. Each omitted full liquidation costs another 5 bp.

This is smaller than the preceding faults but directly changes net returns and potentially a borderline verdict.

**Smallest fix:** Start each independently scored period flat and charge liquidation at its final executable exit. Derive turnover from positions actually included in that period.

---

I found no material arithmetic fault in ridge standardisation, tree construction, rank ordering, beta-group allocation or the quarterly training-target cutoffs themselves. The existing future-change test does not establish the safety of the upstream universe and cache construction.

**T13 — DO NOT LOCK | T14 — DO NOT LOCK**