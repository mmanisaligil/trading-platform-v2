**Verdict: approve a much smaller experiment.** The roadmap’s strongest idea is distinguishing the origin of a price move. Its biggest mistake is committing to substantial engineering before establishing that there are enough independent observations to test it.

## 1. The theories, ranked

**My judgment**

1. **Theory 1 — keep.** Spot buying versus futures-driven buying, conditional on changes in open interest, is the most promising distinction. Test whether it adds predictive information beyond the size of the move, volatility and market return.
2. **Theory 3 — merge into theory 1.** Use BTC/ETH-adjusted returns to isolate coin-specific movements. Drop the separate Bitcoin-leads-Ether search.
3. **Theory 2 — drop.** It is a T29 variant as written. The proposed filter changes which crashes to buy while retaining the same economic hypothesis.

**Checked:** T29 explicitly targeted forced closures (`LOCKS.md`). Since 2025, funding supplied 94% of its profit. Buying at the crash-hour close lost 20 bp per fill (`attack-T29-result-codex.md`). Falling open interest cannot distinguish liquidation from voluntary closure.

Theories 1 and 3 have precedents, although neither exact combination was tested. T11 and T20 already used aggressive buying. Round 22 tested persistent one-sided flow (+9.75 ± 18.87 bp), absorption (−14.39 ± 11.48) and delayed basket reactions (−28.68 ± 14.71). All failed (`round22-codex.md`).

**Better hypothesis:** Conditional on an equally large residual move, does disagreement between spot and futures buying predict subsequent reversal, while agreement predicts continuation? Use one continuous interaction, one holding period and matched controls. Predict the complete trade payoff. This preserves observations and gives the new information a direct comparator.

## 2. Gate 2 has a power problem

**Calculated:** December 2021 through December 2023 gives 761 days. Assuming 50 continuously available coins, nonoverlapping holdings and the draft’s illustrative 1-in-27 selection rate:

| Holding period | Selected observations | Effective observations* |
|---|---:|---:|
| 4 hours | 8,456 | 539 |
| 1 day | 1,409 | 90 |
| 3 days | 470 | 30 |

*Stress case assuming selections cluster across all 50 coins, with 0.30 within-time return correlation. Divide by 1 + 49 × 0.30 = 15.7. With independent selection across coins, the corresponding estimates are 5,475, 912 and 304. Neither dependence assumption is measured.*

A 57% hit rate requires approximately 459 independent observations merely to reach three standard errors against 50%, or 750 for approximately 80% power. The draft’s 320 and 800 need explicit significance and power assumptions. Actual payoff dispersion matters more than hit rate.

**My judgment:** Four hours is plausible. Three days looks underpowered. Measure event clustering before locking.

- **Gate 1 is unverifiable as written.** Recorded prices cannot establish actual queue fills. One week cannot validate rare-event execution.
- **Gate 2 is simultaneously too strict and too loose.** Requiring the final year to equal or beat the full average rejects roughly half of stable effects under symmetric noise. Conversely, twice costs fails economically if only 40% of gross advantage survives, as assumed in round 22.
- **Gate 3** needs a numerical definition of worse fills and a minimum acceptable account return above bills.

## 3. Other factual corrections

| Draft | Checked correction |
|---|---|
| T1c +13.4 bp | Original lock correct. Corrected universe **+11.1 gross, −4.9 net** (`LAB-FINDINGS.md`, stock data fault). |
| T29 costs 0.6 bp | **0.46 first, 0.74 recent**, 0.57 pooled (`lab/tests.jsonl:76–77`). |
| Only widespread falls paid | Isolated falls earned **19 bp** since 2025 (`LAB-FINDINGS.md`, T29). |
| E3 would earn +2 bp | Scenario only. Median half-spread **0.94 bp**, opening conditions unmeasured (`STOCKS-P2-FINDINGS.md`). |
| Short horizons ruled out | Average absolute movement cannot establish the conditional payoff of selected events. |

The new fee schedule, historical open-interest coverage and movement table remain unverified from the supplied sources. Crypto’s simulator does confirm 0.04% taker versus stocks’ 0.05%.

## 4. Biggest omission and cuts

**Missing:** a genuinely prospective validation plan with a minimum economically meaningful return, required independent events and a deadline. New features on extensively examined historical outcomes do not create fresh evidence.

Cut the mandatory three feature families, separate risk-model programme, full simulator rewrite as a prerequisite, and sealed-year stock comparison. Start recording now. Run one preregistered gross-payoff experiment, then build execution machinery only for a survivor. Preserve every failed verdict and keep stocks intraday.