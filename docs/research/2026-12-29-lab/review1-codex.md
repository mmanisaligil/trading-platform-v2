# Independent review of the eight tests

**Verdict — fix first on all eight.** The shared statistical and registration faults alone are sufficient to delay the run.

I reviewed the source without running any theory, calculating trading returns, or changing files. All examples below are hypothetical. I assume the approved rebuild plan governs wherever it conflicts with an implementation.

## Findings

### 1. T2 enters at the price that determines its direction

`lab/stocks/macro.js:30–34, 37–48` · `lab/macro/sessions.js:26–27, 40`

The 10:00 or 14:30 opening print completes the signal and simultaneously supplies the entry price. The decision requires observing a trade that has already happened.

**Example.** The 10:00 opening trade establishes a positive reaction. The price jumps immediately afterwards. The simulated long receives the opening price despite needing that print to decide.

**Fix.** Keep the existing signal definition and enter at the following five-minute bar's open, at 10:05 or 14:35.

### 2. T1a–T1c select historical stocks using future information

`lab/stocks/shock.js:15–17, 28–29, 79–82` · `src/stocks/universe.js:2–19`

Every historical candidate must belong to a list selected in October 2026 using listing status, recent trading volume and price. The subsequent historical liquidity ranking cannot undo that selection. The universe's documented random-entry comparison is absent from these tests.

**Example.** Two equally liquid stocks experience identical shocks in 2018. One subsequently disappears, while the other becomes a popular perpetual contract in 2026. Only the survivor can contribute observations.

**Fix.** Construct the eligible universe separately at each historical decision date using contemporaneous listings and liquidity, including subsequently delisted names.

### 3. Historical macro values receive availability dates that the fetcher cannot establish

`lab/macro/fetch.js:29–33, 41–44` · `lab/macro/data.js:17–28`

The production series use ordinary historical observations. The separate first-release check stores dates for a limited 2023–2024 sample. The loader assigns fixed availability delays across the entire history without retaining the corresponding original published values.

**Example.** If a dollar-index observation is corrected a month later, T6 receives the corrected value eleven days after the observation date. That correction could change whether the easing condition passes. The implementation cannot detect this.

**Fix.** Store historical vintages with their actual publication dates and select the latest vintage available at each decision.

### 4. Missing exit prices can remove previously actionable bets

`lab/stocks/shock.js:35–42` · `lab/crypto/data.js:19–24` · `lab/core/run.js:24–27`

A missing future exit produces no outcome, and the runner silently drops the bet. Consequently, events after entry determine whether an otherwise eligible observation enters the statistics.

**Example.** A stock has a valid 09:45 entry, then trading is suspended before 15:45. Its entire observation disappears, including the exposure before suspension.

**Fix.** Register every valid entry and apply a predetermined missing-exit policy, such as the first subsequent executable price, with unresolved exposures preventing a pass.

### 5. T2 and T5 treat overlapping exposures as independent observations

`lab/core/judge.js:19–30, 37–40` · `lab/core/run.js:48` · `lab/stocks/macro.js:27–35, 75` · `lab/crypto/macro.js:52–62, 82`

`byDate()` groups by exact timestamp. Both event theories default to blocks of one observation. Different decision times on the same day remain separate, even when they share substantial portions of their targets.

**Example.** On a CPI and FOMC day, T2's morning and afternoon bets both include the final 75 minutes. T5's two 24-hour positions overlap for 19 hours. One market movement can support two supposedly independent observations.

**Fix.** Form clusters from connected, overlapping holding intervals and resample complete clusters, preserving neighbouring event dependence.

### 6. Confirmation thresholds depend on execution order

`lab/core/register.js:38–40` · `lab/core/run.js:57–63` · `lab/core/judge.js:74–78` · `lab/cli.js:25–35`

Each theory enters confirmation immediately after its discovery pass. The denominator counts discovery passes recorded so far. The pooled denominator likewise counts only tests locked so far.

**Example.** With two discovery survivors, a confirmation p-value of 0.03 passes when evaluated first and fails when evaluated second. Locking and running one theory before locking the others also gives it an easier pooled threshold.

**Fix.** Require all eight registrations before execution, complete every discovery stage, freeze the survivor count, and then evaluate confirmations against identical denominators.

### 7. The bootstrap discards extreme favourable resamples

`lab/core/judge.js:50–57`

When a bootstrap sample has zero standard error, its studentized statistic is set to zero regardless of how far its mean lies above the original mean. This can severely understate the upper-tail probability.

**Example.** Consider 20 abstract observations consisting of 19 identical favourable values and one adverse outlier, with a barely positive overall mean. Approximately 36% of single-observation bootstrap samples omit the outlier entirely. Those samples have zero variance and are counted as harmless rather than extreme.

**Fix.** Treat a zero-error resample with a positive centred mean as positive infinity, a negative one as negative infinity, and an exactly centred one as zero.

### 8. The registration hash leaves decisive rules unlocked

`lab/core/register.js:32–51` · `lab/stocks/shock.js:117–122` · `lab/stocks/macro.js:73–76` · `lab/crypto/macro.js:78–83`

The registered files exclude `run.js`, `clock.js`, `sealed.js` and other shared dependencies. The lock therefore cannot establish that the tested decision periods, direction selection and execution rules remain unchanged.

**Example.** Moving the discovery/confirmation boundary in `sealed.js` after registration leaves every theory's existing hash valid. T4 already has an effective confirmation period ending in 2024 because of the SPY cutoff, despite the general crypto period extending into 2026.

**Fix.** Hash a complete execution manifest covering transitive rule dependencies, the eight registrations and each theory's explicit effective periods. Preserve T4's stock seal and explicitly register its shorter confirmation period.

### 9. T3 judges profitability using a benchmark-adjusted target

`lab/stocks/macro.js:11–14, 57–64` · `lab/core/judge.js:24–27, 70–72`

The historical average weekly index gain is subtracted before applying the trade direction and costs. The resulting quantity determines whether the theory pays its trading costs.

**Example.** Following a yield rise, Nasdaq rises less than its historical average. The short position loses money, yet the benchmark-adjusted observation can be favourable enough to clear the cost threshold.

**Fix.** Retain separate raw and benchmark-adjusted outcomes. Test predictive information against the benchmark and require the actual signed market movement to clear costs independently.

### 10. T1c can pass while losing to logistic regression

`docs/REBUILD-PLAN.md:165–169` · `lab/stocks/shock.js:117–123` · `lab/core/run.js:46–64`

Section 8 requires the local model to beat simple regression on the same data. T1b and T1c receive independent profitability verdicts. No comparison is performed.

**Example.** Both models pass their individual thresholds, while logistic regression consistently performs better on the same dates. The boosted model still earns a pass.

**Fix.** Require T1c to clear a paired, date-blocked test of its incremental performance over T1b, with that comparison registered before execution.

### 11. T6 cannot establish that easing improves Ethereum trend

`docs/REBUILD-PLAN.md:121–125` · `lab/crypto/macro.js:65–75, 83`

Only easing weeks enter the test. There is no unconditional trend comparator or comparison against other regimes. The default bootstrap also resamples individual eligible weeks despite potentially persistent easing regimes.

**Example.** Ethereum trend works equally well under every monetary regime. T6 can pass even though rates and the dollar contribute no predictive information.

**Fix.** Register the incremental effect of easing on the same weekly trend rule across all weeks, using contiguous calendar-week blocks that preserve the regime sequence.

### 12. T2 and T5 mix pre-release movement into the reaction

`lab/stocks/macro.js:4–7, 46–48` · `lab/crypto/macro.js:9–11, 54–60`

The 08:30 releases use the previous stock close or the 08:00 crypto open as their starting price. Those windows include unrelated market movement preceding the announcement.

**Example.** Stocks rise overnight, then fall after the jobs release while remaining above yesterday's close. T2 calls the reaction positive and trades continuation in the opposite direction to the actual announcement response.

**Fix.** Measure the reaction from the last observable price immediately before the release, using sufficiently granular data for both markets.

## Statistical points that do hold

T1a's direction selection is correctly confined to discovery. Its one-sided bootstrap uses halved discovery and pooled thresholds, while confirmation retains the chosen direction. That is a defensible two-direction correction. With all eight tests registered, its pooled threshold is 0.3125%, versus 0.625% for the other seven. I found no demonstrated DST conversion fault or ordinary early-close scheduling fault.

## Readiness

T1a — **fix first:** historical universe, macro vintages, missing exits and shared judge.  
T1b — **fix first:** same as T1a.  
T1c — **fix first:** same as T1b, plus the required paired regression comparison.  
T2 — **fix first:** executable entry, reaction baseline and overlapping events.  
T3 — **fix first:** macro vintages and separate predictive and economic targets.  
T4 — **fix first:** explicit confirmation period, missing exits and shared judge.  
T5 — **fix first:** reaction baseline, overlapping positions and missing exits.  
T6 — **fix first:** macro vintages, incremental regime comparison and weekly dependence.