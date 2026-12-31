**Verdict — keep all nine studies, revise the evidence standard.** Version two is substantially broader. Its claim to cover every actionable point is premature. The biggest risks are rediscovering known effects, overestimating independent observations and promising execution evidence the proposed recorder cannot supply.

## 1. Coverage gaps, in the user's original order

**Checked against `user-review.md` and `ROADMAP-wide.md`.** The following are my recommended repairs.

| User's point | Missing or weakened in the draft |
|---|---|
| “Leading and lagging” | A promises seven horizons across markets whose named histories are hourly or minute-level. Specify a feasible venue-by-horizon matrix, test reverse leads and control for the follower's own momentum. |
| “Conditional relationships” | B reproduces the illustrative ladder but never specifies ETH holding period, breakout definition or whether crowded longs constitute an alternative branch. Estimate incremental interaction effects and conditional net returns. |
| “Prediction objective” | I compares gross forecasts only. Repeat the comparison after costs, at equal turnover, exposure and capital, including abstention. |
| “Opportunity” | Stage 3 subtracts missed profits without defining the alternative order or weighting nonfills. Compare complete market, limit and no-order policies on identical opportunities. |
| “Eleven forecasts” | Listing them is insufficient. Conditional loss severity becomes worst-decile performance, correlation becomes worst account days, and regime probabilities lack calibration. Specify targets, proper scoring rules and paired account-level improvements. |
| “Without transaction costs” | Add explicit zero-cost E1–E3 replays against matched zero-cost controls, separating exits from signal quality. Verify account fees and calculate break-even costs by strategy. |
| “Different achievable outcomes” | H2 expressly excludes profit. Recorder 1.4 omits SIP. Record all three synchronously and measure decision disagreement, executable entry/exit differences, missed trades and eventual paired P&L on separately authorised prospective observations. |
| “Independent sources” | Correlation clustering alone can discard complementary nonlinear information. Test incremental predictive value through out-of-sample feature-family removal. |
| “Order-flow imbalance” | C conflates displayed imbalance with order-flow changes. Measure additions, cancellations, executions, signed cumulative flow and replenishment separately. Reconstruct both example candles jointly, including OI and liquidations. |
| “Transition probabilities” | D repeats starting conditions without defining destination states, transition horizons or probability calibration. Include Bayesian updating and conditional trees as proposed alternatives. Compare against a state-only model. |
| “Isolate that residual” | E's single hedge cannot neutralise three factors. Estimate executable hedge weights, financing, borrow and residual exposure. Stock trading volume alone inadequately represents liquidity. Add spreads and event interactions. |
| “Historically timestamped expectations” | Cleveland nowcasts measure model surprise. Market surprise remains unresolved. Archive release-time vintages, consensus and positioning, including stock-specific positioning. |
| “Forced trading” | G substitutes high OI for margin pressure, relegates options hedging to a state variable, and closes index, mandate and corporate-action research. Give each a new-data mechanism study with identifiable forced participants, changing intensity and feasible instruments. |
| “Slower systematic” | Separate mandate correctly preserved. Add turnover-sensitive portfolio comparisons, diversification and capital requirements across all eight families if authorised. |
| “T29” | Preserve unchanged. Decompose changing opportunity frequency, fill composition, funding and rebound separately. Retain strict-fill and best-day failures explicitly. |
| “T33” | Add a synchronised two-leg feasibility calculation, including borrow, leg risk and matched controls, without reopening the failed test. |
| “T19 and T20” | Preserve hour-24 specificity and investigate decay, event concentration and shared exposure descriptively. Other exchange rules answer a different question. |

## 2. Statistical repairs

**My recommendations**

- Use 2020 for initial training, expanding annually into 2021–23. Nest tuning inside training, purge overlapping labels and cluster simultaneous assets. Apply equivalent stock folds. Newly available features need separate warm-ups. Previously examined periods remain exploratory.
- Register every horizon, interaction, direction, model comparison and combined-model selection. Sixty questions is unsubstantiated. For 60 dependent tests use Benjamini–Yekutieli at 10% FDR, ordered thresholds **0.000356 × rank**. FDR does not guarantee one mistake per ten reported findings.
- Three positive years in four occur by chance **31.25%** of the time under independent fair signs. Replace majority voting with pooled paired block-bootstrap improvement, leave-one-year-out sensitivity and a preregistered decay tolerance. Test 14-, 30- and 90-day blocks.
- At 40% retention, 2.5× costs merely breaks even. Surviving 1.5× costs requires **more than 3.75×** gross.
- The register contains 35 locks and nine confirmations. With three additional qualifying locks, historical thresholds become **0.05/12 = 0.00417** and **0.05/38 = 0.00132** pooled. Account separately for discovery selection. Require positive stressed excess returns, intraday drawdown below 25%, and independently authorised prospective proof.
- At 80% power, one-sided 5% divided among three candidates, Sharpe 2 requires **2.21 years**, Sharpe 3 **0.98 years**, assuming independent Gaussian returns. Power against the economic hurdle, allowing dependence.

## 3. Three weakest identification problems

**Calculated**, using the first BY threshold and 80% power where applicable.

- **B:** Detecting 57% versus 50% needs approximately 912 independent events. Three one-third filters require **24,624 breakouts** before clustering. Estimate continuous interactions instead.
- **C/G:** 48 first-of-month days cover **3.3% of 1,461 days**. Only 25 overlap December 2021–2023 altcoin OI. Validate proxy precision on sampled days. Population liquidation intensity remains unidentified.
- **F:** 48 crypto and 72 stock releases detect approximately **0.61 and 0.50 standard deviations** respectively, before training losses. Estimate pooled reaction sensitivity and uncertainty, avoiding elaborate regime subdivisions.

## 4. Repeats and factual corrections

**Checked locally**

- `round22-codex.md:13–23` already tested persistent flow, absorption, basket delays and Bybit leadership. Bybit yielded **−51.10 ± 33.13 bp** over 114 moments. T4 tested overnight US-stock leadership. Require explicit incremental contrasts.
- `attack-T29-result-codex.md:88–90` already establishes broad-wave fill shares **77% → 13%**.
- `attack-T33-result-codex.md:29–54` already separates both legs. Of 55.4 bp, **13.7** is timing-associated and **37.1** unmatched. T33 tested **2023–24**, not the generic map split.
- `STOCKS-P2-FINDINGS.md:56–58` records **0.94 bp** median half-spread, opening unmeasured. Zero-cost E1/E2 significance, new fees, archive coverage and E3's revised return remain unverified.
- `LAB-FINDINGS.md:447–451` records **+37 ± 11 bp** after quotes. Round 24 failed the retention hurdle.

## 5. Order of work

Start recording and auditing coverage immediately alongside Rust parity. Freeze hypotheses, event counts, timestamps and leakage tests next. Run H before every stock model. Build A/C inputs before B/E/G, start macro sourcing concurrently, then D/I and the combined model. Validate account simulation before economic selection. Preserve both seals and require separate forward authorisation.