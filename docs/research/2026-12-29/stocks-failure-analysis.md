<!-- Codex gpt-6.3-astra, effort xhigh, headless, 2026-12-29. Unedited output of an independent research job. Its claims are reviewed in MASTER-REPORT.md. Not a decision. -->

**E1 fails because the breakout predicts more movement, with little evidence of direction.**  
**E2 fails because its exits capture almost none of the subsequent price movement, and trading costs are particularly high relative to risk.**  
**E3 has a measurable advantage over random dates, but it is unstable and smaller than its costs.**  
**I reproduced all 40,509 trades and found several simulation defects. None explains away the losses.**  
**Keep all three out of the trading book. Keep the holdout sealed.**

# Why the stock strategies fail

## 1. Verdicts

**My assessment.** Confidence is my judgment about the principal explanation, not the probability that a strategy will lose its next trade.

| Strategy | Principal causes | Confidence | Decisive evidence |
|---|---|---:|---|
| E1 opening-range breakout | (a) No convincing directional signal, (b) costs | 95% | Gross +0.015R, costs 0.088R, advantage over random +0.014R |
| E2 relative-strength pullback | (a) Almost no captured signal, (c) exits, (g) unsuitable cost-to-risk ratio | 90% | Gross +0.003R, costs 0.127R, unrestricted intraday move +0.071R |
| E3 gap continuation | (b) Signal smaller than costs, (d) instability, (f) selection uncertainty | 85% | Gross +0.075R, costs 0.099R, net −0.024R |

Here, **R** means the planned risk of one trade. One basis point (bp) is 0.01% of the position.

**Source evidence.** `docs/STOCKS-P2-SPEC.md:13–120` and `docs/STOCKS-P2-FINDINGS.md:9–56` describe the registered study, conducted from January 2016 through December 2024, including simulated fees, slippage and funding. All three failed its acceptance criteria.

**My calculations.** I used the supplied calendar, 7,281,942 five-minute bars and the complete nine-trial trade export. All figures below are my calculations unless identified otherwise. I accessed no holdout prices and used no external market claims.

## 2. Where the money goes

Costs below are positive deductions. Gross returns include the registered stops, targets and forced exits.

| Per trade | E1 | E2 | E3 |
|---|---:|---:|---:|
| Trades | 7,758 | 3,626 | 1,896 |
| Distinct trading days | 2,022 | 1,624 | 1,072 |
| Average planned risk | 2.66% | 1.50% | 2.12% |
| Gross R | +0.0154 | +0.0033 | +0.0752 |
| Fees | 0.0528 | 0.0796 | 0.0607 |
| Slippage | 0.0305 | 0.0445 | 0.0343 |
| Funding | 0.0046 | 0.0031 | 0.0043 |
| **Net R** | **−0.0725** | **−0.1238** | **−0.0241** |
| Gross return, bp | +5.70 | +0.17 | +11.37 |
| Total cost, bp | 15.90 | 14.61 | 15.20 |
| Net return, bp | −10.19 | −14.45 | −3.84 |
| Average loss on $30 | 3.06¢ | 4.33¢ | 1.15¢ |
| Net R with zero slippage | −0.0420 | −0.0793 | +0.0102 |

I resampled 108 whole calendar months 20,000 times, keeping simultaneous trades together.

| Net R | 95% monthly bootstrap interval |
|---|---:|
| E1 | −0.094 to −0.051 |
| E2 | −0.163 to −0.084 |
| E3 | −0.079 to +0.030 |

**Interpretation.** Fees alone overwhelm E1 and E2. E3 has room for approximately **0.89 bp of slippage per market fill** at its observed gross performance, assuming identical fills and funding. That is already below the supplied median half-spread of 0.94 bp.

The small account makes execution difficult. Increasing notional would multiply these percentage losses under the same cost model.

## 3. What happens after entry?

I followed every entry independently of its simulated exit. Maximum favourable excursion measures the largest move in the trade's direction. Maximum adverse excursion measures the largest move against it. Both start at the actual entry price and use planned R.

Each cell gives **favourable / adverse excursion**, followed by the number of observable paths.

| Minutes after entry | E1 | E2 | E3 |
|---|---|---|---|
| 5 | 0.145 / 0.141 (7,758) | 0.237 / 0.245 (3,626) | 0.228 / 0.200 (1,896) |
| 15 | 0.247 / 0.242 (7,733) | 0.420 / 0.432 (3,608) | 0.374 / 0.338 (1,895) |
| 30 | 0.332 / 0.325 (7,712) | 0.576 / 0.599 (3,609) | 0.496 / 0.455 (1,896) |
| 60 | 0.437 / 0.423 (7,714) | 0.788 / 0.804 (3,616) | 0.632 / 0.597 (1,896) |
| 120 | 0.553 / 0.532 (7,698) | 1.060 / 1.051 (3,567) | 0.785 / 0.751 (1,892) |
| Until forced exit | 0.756 / 0.735 (7,758) | 1.484 / 1.377 (3,626) | 1.071 / 1.003 (1,896) |

These extremes cannot both be collected. The signed price change is more informative.

| Gross move without exits | E1 | E2 | E3 |
|---|---:|---:|---:|
| First five minutes | −0.0005R | −0.0073R | +0.0270R |
| First hour | −0.0001R | −0.0049R | +0.0155R |
| Through forced exit | +0.0092R | +0.0710R | +0.0531R |
| Net if held until forced exit | −0.0854R | −0.0740R | −0.0595R |

**E1.** The two sides of the price path are remarkably similar. There is little directional movement to harvest.

**E2.** The early move is slightly adverse. Some favourable movement arrives later, after many exits. Removing all stops and targets recovers 0.050R net on average, while leaving a losing strategy. Its unrestricted gross move has a monthly bootstrap lower-tail probability of 0.024. Under the requested 0.001 standard, that is noise.

**E3.** The first five minutes matter. On the 1,839 trades whose original plan remained available one bar later, delaying entry by that bar changed net performance from −0.0216R to −0.0450R. The other 57 trades were excluded from this paired comparison. This is a latency diagnostic. Actual manual delays remain unknown.

## 4. Are stops and targets ruining the trades?

| Exit diagnostic | E1 | E2 | E3 |
|---|---:|---:|---:|
| Original stop hit | 1,849 | 1,560 | 598 |
| Later reached first target | 52 | 301 | 52 |
| Later reached second target | 13 | 139 | 22 |
| First target achieved | 2,000 | 1,504 | 724 |
| Break-even exit on remainder | 394 | 524 | 194 |
| Later reached second target after break-even | 19 | 97 | 18 |
| Net R without moving stop to entry | −0.0725 | −0.1238 | −0.0230 |
| Benefit of moving stop to entry | +0.00002R | +0.000003R | −0.00107R |
| Net R removing stops while retaining targets | −0.0802 | −0.1264 | −0.0603 |

Later touches must occur in a subsequent bar before the forced exit. Same-bar ordering is excluded.

**Break-even is essentially irrelevant.** Its monthly 95% interval includes zero for every strategy. The 97 E2 recoveries after break-even look expensive in isolation. The losses avoided on other trades almost exactly compensate.

E2's more important problem is how much of the favourable tail the entire exit structure discards. Removing exits adds 0.0676R gross, of which 0.0573R comes from trades that previously reached the first target.

### How expensive is the closing rule?

| Diagnostic | E1 | E2 | E3 |
|---|---:|---:|---:|
| Positions still open at forced exit | 5,074 | 910 | 883 |
| Share of trades | 65.4% | 25.1% | 46.6% |
| Mean net R of these trades | +0.134 | +0.253 | +0.260 |
| Allow final five-minute bar, change per original trade | −0.00003R | −0.00010R | +0.00227R |

The final five minutes do not explain the failures.

**NEEDS A USER DECISION — overnight exposure.** I measured the remaining position's gross price change from forced exit to the next regular-session open. The average contribution across all original trades was +0.0179R, +0.0105R and +0.0268R respectively, with 5,072, 910 and 883 observable overnight paths.

For E3 the monthly interval was −0.0008R to +0.0552R. This calculation omits intervening stops, overnight funding, dividends and execution. It cannot establish an overnight edge.

## 5. E3 under the microscope

### Where the advantage comes from

I enumerated all 214,790 eligible random-date matches, weighting every real trade equally.

| E3 outcome | Actual | Random | Contribution to net advantage |
|---|---:|---:|---:|
| Original stop | 31.54% | 22.98% | −0.0931R |
| Break-even | 10.23% | 5.43% | +0.0197R |
| Second target | 11.66% | 5.64% | +0.0857R |
| Forced exit before first target | 30.27% | 53.87% | +0.0215R |
| Forced exit after first target | 16.30% | 12.08% | +0.0400R |
| **Total** | **−0.0241R** | **−0.0980R** | **+0.0739R** |

Gap days produce substantially more target hits **and** more stop-outs. The extra second-target proceeds alone fail to cover the extra stop losses. Partial profits and better closing outcomes complete the advantage.

The gross advantage is 0.0741R. The cost difference is only 0.0002R.

### Is it stable?

| Year | Trades | Net R | Advantage over random |
|---|---:|---:|---:|
| 2016 | 120 | −0.102 | +0.018 |
| 2017 | 132 | +0.012 | +0.140 |
| 2018 | 156 | +0.023 | +0.133 |
| 2019 | 192 | −0.024 | +0.096 |
| 2020 | 236 | +0.147 | +0.236 |
| 2021 | 216 | −0.148 | −0.052 |
| 2022 | 282 | −0.083 | −0.001 |
| 2023 | 218 | −0.144 | −0.048 |
| 2024 | 344 | +0.053 | +0.136 |

The two largest contributing years, 2020 and 2024, supply **73% of total advantage** from 580 trades. The other 1,316 trades average −0.075R net. This is a retrospective concentration check.

Removing any single ticker leaves the advantage between 0.065R and 0.080R. The weakness is more temporal than attributable to one company.

| Additional descriptive split | Trades | Net R | Advantage |
|---|---:|---:|---:|
| Long | 1,037 | +0.001 | +0.099 |
| Short | 859 | −0.055 | +0.044 |
| Gap 0.5 to below 1 average true range | 1,167 | −0.058 | +0.041 |
| Gap at least 1 average true range | 729 | +0.030 | +0.126 |
| Only signal that day | 623 | −0.054 | +0.051 |
| Multiple signals that day | 1,273 | −0.009 | +0.085 |

The larger-gap group was already a registered variant. Its apparent success cannot justify selecting it now.

### Is the random control fair?

**Partly.** It matches ticker, direction, clock time and stop distance in average true range (ATR). It does not reproduce the unusual opening conditions of gap days. The first half-hour range averages 0.817 ATR on actual dates against 0.521 ATR on controls.

I reproduced the published 500 draws exactly. One beat E3. The smallest attainable corrected simulation probability with 500 draws is 1/501, already above the requested 0.001 threshold.

I therefore increased the resolution to 200,000 draws per diagnostic.

| Control, 1,896 trades across 1,072 days | Mean control R | One-sided probability |
|---|---:|---:|
| Registered method, original 500 draws | −0.09875 | 0.003992 |
| Registered method, 200,000 draws | −0.09806 | **0.000335** |
| Keep each day's trades together | −0.09702 | **0.000550** |
| Also enforce coverage and valid entry geometry | −0.09653 | **0.000655** |
| Actual event dates, randomly reverse directions together by day | −0.09051 | 0.005650 |
| Randomize paired advantage signs by day | −0.09794 | 0.003030 |

The registered comparison clears 0.001 at sufficient resolution. The same-date direction test does not. Its different assumptions matter, particularly directional asymmetry.

Additional matched controls give the following descriptive results.

| Required condition on random date | Matched trades | Advantage |
|---|---:|---:|
| At least 90% coverage | 1,896 | +0.074R |
| Same percentage stop distance | 1,896 | +0.079R |
| Similar opening range within 0.1 ATR | 1,796 | +0.075R |
| High volume and same opening direction | 1,887 | +0.049R |
| Same gap, volume, continuation and half-gap conditions | 1,577 | +0.047R |

The final comparison deliberately conditions on much of the signal itself. It estimates a different question and has sparse matches.

**My conclusion.** The advantage over ordinary dates is credible within this sample. Its attribution to repeatable directional skill is weaker. Resampling whole months gives a lower-tail probability of 0.00465 for the advantage. Treat that as noise under the requested standard. No comparison establishes positive net expectancy.

## 6. Forensic code audit

`H` below means `tools/harness/equity.js`. `P` means `tools/equity-p2.js`.

### Confirmed errors and design defects

| Location | Minimal reproduction | Measured effect |
|---|---|---|
| H:47, 87–96 | On 2024-11-06, E3 ticker BE exits inside its entry bar. The account frees its slot at the bar's opening timestamp and admits INTC as a sixth simultaneous entry. | Delaying intrabar slot release until the following bar changes E3 from 1,822 trades and $32.07 to 1,818 and $32.71. |
| H:87–98 | E3 on 2016-06-28 admits AMAT with four positions already open and $49.95 realized equity. No available-margin check exists. | A simple $10-per-open-position check with corrected timing ends E1 at $9.74, E2 at $9.86 and E3 at $33.66. This is an approximation without unrealized margin accounting. |
| H:37–49 | MU, 2016-06-23, E3. Half exits before settlement. Full funding is still charged. | Charging the remaining half instead improves E1/E2/E3 by 0.00028/0.00026/0.00048R across 715/225/257 affected trades. |
| H:33–38 | PLTR, 2023-12-06, E3 short. First target fills, then the same bar closes above the $17.68 entry. The new stop is ignored until the next bar. | This trade loses an unnecessary 0.384R. Nine such definitely crossed, still-open positions across the three strategies. Other within-bar sequences are ambiguous. |
| H:54–62 | MU E3 signal on 2019-12-16 can match 2020-03-09 despite two missing bars out of six. | 14,056/8,764/1,535 insufficient-coverage control pairs. Removing them changes E3 advantage by −0.00033R. |
| P:82–84 | MU and IBM on 2017-05-08 have six common eligible alternatives. Independent fallback can separate them. | 25,520 of 224,500 grouped E3 draws split despite common alternatives. Keeping groups intact preserves the result. |
| H:21–38 | BNC E1 short, 2023-10-25, enters at 6.816 after its 6.873 first target has already been passed. CYPH E2 long, 2021-08-23, has the mirrored problem. | One invalid plan each in E1 and E2. Excluding them changes either mean by less than 0.00004R. |
| H:40–45 | BE E2 on 2024-11-14 uses a closing price 31 slots back because the final quote is absent. RKLB E1 on 2021-01-14 uses one two slots back. | Two unsupported closing fills, −0.451R and −0.235R respectively. Actual fills unknown. |

### Suspected problems and limits

- **Future-dependent universe cleaning.** `src/stocks/days.js:21–28` chooses the last long gap before building any session. `P:44–56` builds days before applying the research range. Truncating NBIS and SMCI before their respective gaps recovers 203/79/43 earlier candidate trades. Including those observations mechanically gives −0.0732/−0.1227/−0.0205R. Ticker identity is unresolved. I did not examine later data to investigate possible holdout influence.
- **Maker fills.** H:37–38 accepts a target touch. Requiring penetration changes E1/E2/E3 by −0.0014/0/−0.0012R across 30/0/6 changed trades. Actual queue fills cannot be reconstructed.
- **Intrabar ambiguity.** H:33–38 contains 37/112/39 first-target bars also touching entry. An adverse ordering assumption reduces means by 0.0019/0.0148/0.0105R. This bounds one execution concern, with actual sequencing unknown.
- **Survivorship.** `src/stocks/universe.js:4–19` selects recently popular, tradable names retrospectively. Only 53 of 60 have supplied pre-2025 bars. The direction and magnitude of historical selection bias cannot be isolated from this dataset.

### Checks that passed

- All 40,509 exported trades reproduced with matching signals, timestamps, reasons, risk and returns.
- Recomputing signals with the future portion of each session removed produced no differences.
- An independent implementation of E2's entry rule on the shared session inputs matched all 3,626 trades.
- Zero duplicate or out-of-order timestamps, off-grid bars or invalid price ranges among the supplied bars.
- Prior-session volatility and volume calculations exclude the current day. Early closes use the calendar. Original stop gaps and stop-first conflicts follow the specification.

## 7. What is worth testing next?

The three strategies share a common weakness. They identify unusually active stocks and then pay for immediate execution to capture a relatively small directional component of that activity.

The more promising research categories are:

1. **Event-driven signals with an independent explanation for continued buying or selling.** Volume and a large candle alone leave considerable uncertainty about direction.
2. **Relative-value or market-adjusted signals.** Separate the stock-specific forecast from the market move, with realistic costs on every required leg.
3. **Execution research with observed fills.** Measure manual latency, missed trades, adverse selection and actual opening spreads before assigning economic value to cheaper orders.

These would be new hypotheses requiring registration. The existing nine results provide no permission to tune parameters.

**What would change my verdict?** Fresh, independently specified evidence showing positive net returns with realistic fills, positive clustered lower bounds, and an advantage surviving event-matched controls and the 0.001 standard. For E2, convincing evidence would additionally need to show that the later favourable movement survives costs and is repeatable.

The existing evidence cannot establish a permanent regime change, live perpetual-contract profitability, actual funding tails, achievable maker fills or the value of holding overnight.

## Reproducibility

All scripts and evidence remain in the assigned working folder. The repository is unchanged.

- [Complete diagnostic register — 855 rows](./cut-log.md), including unsuccessful cuts, all nine trials, individual years, names, directions and every five-minute horizon.
- [Trade and data integrity checks](./integrity.json), [bar-by-bar paths](./paths.json), [grouped results](./cuts.json).
- [Error reproductions](./verification.json), [200,000-draw control comparisons](./resolution.json), [accounting cross-checks](./crosscheck.json).
- Scripts in execution order: `one.mjs`, `audit.mjs`, `stats.mjs`, `verify.mjs`, `resolution.mjs`, `index.mjs`, with shared calculations in `common.mjs`.

**Final judgment.** E1 and E2 lack sufficient captured edge. E3 deserves a more qualified description than the existing findings give it. It beats ordinary random dates, loses money after costs, and has insufficient evidence of stable directional skill. None warrants deployment.
