**T33 has a credible effect, but I would change the rule before locking it.** The main problems are an impossible exit, a contract list built with hindsight and the extension to hourly funding.

I computed no returns from 2023 onward. Everything below uses training returns or permitted checks on later data. No files changed.

## 1. Independent reproduction

I wrote a separate replay reading the binary archives directly, then compared individual trades against `payday.js`.

| Training result | Independent | Original |
|---|---:|---:|
| Trades | 843 | 843 |
| Moments | 579 | 579 |
| Gross, bp | 92.65 | 92.65 |
| Net, bp | 69.64 | 69.64 |

Every trade, entry time, exit time, return and cost matched after accounting for two implementation details below. The 95% bootstrap interval using blocks of 24 moments is **+33 to +112 bp net**.

## 2. Information available at the decision

- **Premium and volume look clean.** Both end with the preceding completed hour. All selected trades have the required premium observations.
- **Funding timing looks clean.** `due()` excludes the payment stamped at the decision hour. Inferring the next payment from the preceding two occasionally fails. Two training signals and three later signals had no payment at the predicted hour.
- **Listing age is off by one.** `panel.js:146` requires 25 completed hours. Exactly 24 would admit GRT and APE in training.
- **Delistings introduce hindsight.** `payday.js:38` uses the eventual end of trading. Removing that knowledge produces one additional training signal, AKRO, which could not fill anyway.
- **The contract list is retrospective.** `not-coins.js` uses December 2026 classifications. It excludes historical coin contracts ANT and NU. Restoring their 18 trades gives +68.78 bp net. Funding history also starts substantially late for TLM, ICP and BNX. GAIB has funding records but no hourly price file.
- **Relistings look properly separated.** All 130 later signals bearing `#2` matched their original-symbol minute files by volume and trade count.

The serious execution fault is **LUNA, 12 May 2022**. Trading stopped at minute 32. The simulator sold retrospectively at that minute’s last price, earning 53.85% gross. Charging a complete loss instead leaves +62.99 bp net across training.

## 3. What actually earns the money?

| Training comparison | Moments | Mean bp |
|---|---:|---:|
| Previous hour, same coins, minutes 2–59, gross | 578 | −2.7 |
| Trading hour, matched sample, gross | 578 | +92.8 |
| Other hours with similarly negative seven-hour premiums, gross | 3,194 | +9.8 |
| Excluding preceding 24-hour falls exceeding 10%, net | 496 | +44.3 |
| Excluding May 2021 and November 2022, net | 491 | +58.2 |
| Removing ten best moments, net | 569 | +29.1 |

For 574 moments with matching spot prices, measured over the whole hour because spot data are hourly, contracts rose 104.6 bp and coins rose 52.3 bp. The difference was **52.3 bp**, with a bootstrap interval of +34 to +72. The premium itself improved 52.0 bp.

That supports the funding explanation. A substantial part also comes from ordinary coin appreciation.

The ten best moments supplied 59% of net gains. SUSHI alone supplied 21.5%. Without the ten, the net interval reaches approximately zero.

## 4. Execution costs

I estimated spread as twice the average absolute gap between one minute’s last trade and the next minute’s first trade.

| Daily volume | Training | 2023–24 | 2025–26 |
|---|---:|---:|---:|
| ≥$100m | 5.7 bp | 3.8 bp | 3.9 bp |
| $10m–100m | 8.9 bp | 9.1 bp | 5.8 bp |

For $1,000 orders, training minute ranges and square-root volume impact suggest another 5.1 and 10.9 bp round trip respectively. Including fees gives **20.8 and 29.7 bp**. The proposed costs are reasonable averages. Thin-market executions can cost considerably more. Minute bars cannot establish actual available depth.

## 5. A realistic account

Investing equally with a 20% maximum per coin and leaving unused money idle earned **22.45 bp per moment**, or +244.5% compounded across training, with a 12.0% drawdown measured at exits. Charging the LUNA loss reduces this to +149.9%, with a 25.7% drawdown.

## 6. September 2025

Funding records support scaling four-hour payments by one-half and hourly payments by one-eighth. Eight-hour payments remain unchanged. There are no subsequent two-hour settlements to verify. Several hourly settlements through 08:00 UTC on September 18 contradict immediate midnight scaling.

A −0.5% estimate now requires raw premiums of −0.5%, −1%, −2% and −4% respectively for eight, four, two and one hours.

Hourly funding deserves separate treatment. Its entire forthcoming payment depends on observations still to come. Training contains zero hourly trades, versus 1,608 second-period signals.

## 7. Chance of passing

I simulated 250,000 trials using normal variation calibrated to training’s 99.2 bp scatter of 24-moment averages, with the specified sample sizes and period-specific costs.

| Gross retained | First | Second | Pooled | All three |
|---|---:|---:|---:|---:|
| 100% | 99.6% | >99.9% | >99.9% | 99.6% |
| 70% | 83.9% | 99.5% | 99.8% | 83.5% |
| 40% | 24.6% | 19.8% | 15.6% | 4.9% |

With 50% greater scatter, joint chances fall to 89%, 44% and 1.2%. One VIDT signal cannot enter, leaving 3,704 executable second-period moments.

## Verdict

**LOCK AFTER THESE CHANGES**

1. Require exactly 24 completed trading hours of history. Remove future trading-end checks.
2. Use historical contract classifications, restoring ANT and NU.
3. Charge complete loss when an exit is impossible unless documented settlement establishes recovery.
4. Separate hourly funding into another theory. Exclude September 18 and unverified subsequent two-hour cycles.
5. Obtain the newly required SCRT minute file for 22 November 2024 before locking.

The revised training replay gives **863 trades, 596 moments, +62.77 bp net, 95% interval +23 to +107 bp**.