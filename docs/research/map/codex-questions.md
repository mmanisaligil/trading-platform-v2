# Pre-freeze audit

**Do not freeze this version.** Keep the breadth and all 88 IDs. Several comparisons are circular, several cannot meet their own evidence requirements, and important choices would remain open after registration.

## 1. Critical — the comparison already knows the answer

**A01–A14, A19–A24.** MAP-DESIGN’s base already contains Bitcoin’s and Ether’s moves, including the proposed leader.

Replace with “Remove the tested leader’s contemporaneous return and every equivalent transformation from both models’ base. Retain the follower’s return. Add only the specified leader returns to the challenger.”

**C01–C02, C15, E03–E05, G01–G02.** Same-year nearest neighbours include future observations and potentially treated controls.

Replace with “Five prior untreated events, same direction and horizon, whose outcomes have already ended. Minimise Euclidean distance in training-standardised absolute residual, prior volatility and Bitcoin return. Exclude overlapping events and the tested condition. Break ties chronologically, then alphabetically. Require five controls. Account for control reuse.”

**All IDs.** Replace “usual”, “scatter” and “busy” with “Trailing arithmetic mean, sample standard deviation and summed USDT turnover respectively, excluding the measured interval. Reconstitute daily at 00:00 UTC from then-listed contracts. Require complete lookback. Calculate ranks from contemporaneously available observations only.”

## 2. Critical — actual event counts and impossible minimums

**Checked**, using local archives only, without examining subsequent prices. Crypto counts cover 2021–23 unless specified. My provisional definitions use hourly log returns, rolling 60-day joint OLS with intercept, 30-day residual scatter, and the busiest 50 excluding BTC/ETH from residual testing.

| ID | Count |
|---|---:|
| C01–02 large moves | 33,434 |
| After four-hour coin cooldown | 24,725 |
| With complete demand histories | 17,148 |
| C01 both-sided | 11,067 on 755 dates |
| C02 futures-only | 2,011 on 608 dates |
| E05 five simultaneous falls | 537 hours on 316 dates |
| E01–02 daily negative residuals | 721 on 217 dates |
| E04 positive residuals before additional filters, July 2022 onward | 658 on 318 dates |
| G04 recorded interval reductions | 50 on 29 dates, eight busy-universe dates |

**B01–06 descriptive table.** Perpetual BTC hourly closes above the preceding 480 hourly highs produced 162 breakouts, 108 four-hour-separated and 68 day-separated. Spot produced 132, 94 and 57. With high volume, falling ETH/BTC and rising spot demand successively, day-separated perpetual counts were 68, 44 and 31.

Replace with “BTC perpetual, preceding 480 highs, hourly volume above trailing 70th percentile [recount before freeze], seven-day ETH/BTC change below zero, current 24-hour spot buying imbalance above preceding 24 hours.” My counts used the upper third for volume.

**D09–12.** BTC daily return in its trailing 30-day upper third with declining daily advancing fraction produced 75 dates, 52 week-separated. SPY upper-third return with fewer than half advancing produced seven dates in 2018–21 using a top-500 turnover proxy, not verified historical constituents.

Replace with “Score every date using continuous strength, breadth and their interaction. Report threshold subsets descriptively.”

**C11–12:** maximum 184 scored dates. **D04,D06:** maximum 78 nonoverlapping weeks. **F02–03:** maximum 48 releases. **G04:** 29 dates observed. Replace minimums respectively with **150, 60, 40, 20**, subject to prospective power calculations. Keep insufficient samples unanswerable. C11–12 and G02 cannot satisfy annual stability testing. Mark “single-year evidence, ineligible for Gate 2 confirmation.”

## 3. High — timing and mechanical effects

**A01–30, C13–14.** “Use synchronised fresh quotes, midpoint-to-midpoint gross returns and executable-side sensitivity. Reject stale observations. Enter after the stated delay and measure a full span thereafter.” Minute bars cannot establish five-second execution. Report unavailable delays explicitly.

**C01–02, C09.** “Demand = (2 × taker-buy quote volume − quote volume)/prior mean quote volume. Rank signed demand in the move’s direction against the preceding 720 observations.” Control for volume separately.

**C05–08, C12, G01–02.** “Use contract-count open interest, not dollar value. Measure depth before the shock. End replenishment measurement before entry. Start outcomes afterwards.” Otherwise price changes mechanically enter the explanatory variable.

**G04.** “Decision follows the first publicly timestamped interval-change announcement. Use the last then-known funding sign.” Settlement intervals alone cannot establish advance knowledge.

**F01–03, E07.** “Use first-release vintages and actual publication timestamps, including delayed positioning reports. F02 scales five-minute reaction using earlier releases only. F03 forecasts remaining same-day realised variance, excluding those five minutes.”

## 4. High — incomplete specifications

**D01–17.** “Daily UTC states, trailing 90-day percentile thresholds, three backward daily differences, filtered probabilities only. Score chances by Brier loss and variance by QLIKE. Define dispersion as cross-sectional return standard deviation.”

**E01–07.** “Freeze hedge coefficients at decision. Measure subsequent hedged returns using those coefficients.” E06 uses QQQ and UUP during overlapping sessions. E07 requires timestamped earnings and point-in-time sector and size.

**I01–02, Z01–02, B03–06, C16–17.** Freeze feature manifests, tree settings, training-only tuning, position scaling and missingness rules. I additionally needs “Equal capital, top decile each decision, identical exits, stop first on unresolved ties.”

## 5. Multiplicity and previous research

**Checked:** M52/T17/R19 and first BY thresholds are correct. The split conservatively controls combined FDR if individual p-values are valid. Keep directional probabilities in R only when scored exclusively as probabilities. Replace “independent dates” with “distinct dates and nonoverlapping horizons reported separately, joint calendar-block inference across assets.”

**Prior overlap:** C09/C16–17 with round 22, E07 with T13/T25, F02 with T2/T5, Z/I with T11, G03 with round 22. Require incremental comparisons against those earlier facts. I found no established exact duplicate. Preserve T19/T20/T29/T33 as descriptive only.

## 6. Review omissions

Add descriptive items for **F** pre-release positioning and historical reaction persistence, **E05** actual liquidations versus simultaneous falls, **D** directional persistence and Markov-switching, **E07** liquidity interactions, and **I** fill-conditioned adverse selection and opportunity cost. Explicitly cross-reference H and Stage 3 for feed disagreement and joint account-level forecasts. Slower strategies retain their separate mandate.

No files changed. No network requests or signal-versus-future-price calculations.