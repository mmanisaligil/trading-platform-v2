<!-- Codex gpt-6.3-astra, effort high, 2026-12-31. Unedited review of the first version of H1.md. What held up is corrected on the page. Not a decision. -->

## 1. The headline explanation is overstated

**“Taking only [relative volume] from SIP would settle 65%” conceals what settlement means.** Of 3,822 E1 disagreements resolved, 2,980 disappear because IEX stops trading. Only 842 recover a SIP trade. For E3 the split is 268 suppressed and 153 recovered. Of 2,060 SIP-only E1 trades, just **40.9%** are recovered by volume alone.

The replacement experiment excludes 36, 26 and 4 unreadable cases respectively. Actual disagreement totals are **5,923, 2,132 and 719**. Multiple replacements independently succeed on 334, 215 and 101 cases. These are overlapping sensitivities, not causal contributions.

`feeds.rs:237–289` also creates artificial days. Replacing prices leaves VWAP unchanged. Filling missing bars leaves cumulative volume and VWAP unchanged. Restoring actual SIP bars could produce different answers.

## 2. The arithmetic checks out, the interpretation doesn't

I independently recomputed all 12,271 rows, decision counts, silence shares, replacement shares, grouped agreement, returns, date-clustered errors, differences and quantiles. **No substantive numerical discrepancies.** CRWD E3 is exactly 56.25%, a rounding tie. Input distributions, pre-veto agreement and whole-universe coverage cannot be verified from this CSV.

“IEX minus SIP” correctly allows for shared dates and unequal trade counts. It compares profitability per selected trade, with different exposures. It cannot establish equivalent profitability. Approximate 95% intervals are:

| Rule | Difference, bp | 95% interval |
|---|---:|---:|
| E1 | −2.9 | −10.1 to +4.3 |
| E2 | +1.5 | −6.2 to +9.2 |
| E3 | +7.2 | −4.0 to +18.4 |

“Below 8 to 11 bp couldn't be seen” confuses significance with power. Approximate 80%-power thresholds are **10.3, 11.0 and 16.0 bp**.

“Only IEX minus same” silently uses **SIP** returns for matching trades (`feeds.rs:665`). Using IEX consistently gives **+0.1 ± 8.0, +10.4 ± 10.2 and −8.2 ± 13.2**.

## 3. The hindsight warning is itself wrong

E1/E2 simultaneous agreement is observable with both feeds. Different-time and opposite-side classifications can require future information for the earlier trader. An exclusive trade can already be identifiable after the other feed's irreversible veto. E3 classifications are contemporaneous.

“E1 breaks out earlier” is unproved. The CSV records SIP's slot whenever both trade. In **22 of 568** different-time E1 cases SIP signals at the earliest possible slot, necessarily first. The +57.2 bp explanation assumes an ordering the export doesn't establish. The time breakdown inherits this asymmetry.

## 4. Source defects and unsupported claims

- `days.rs:152–169` requires today's bars and **15 previous sessions**, including the close preceding the 14 true ranges. “952 because a session before has no bar” is unjustified. Previous close means last available print, potentially stale.
- `world.rs:51` clears stale terminal histories only for SIP. Each feed independently truncates earlier history after 30-day gaps. Seven excluded tickers need not lack historical prices.
- `feeds.rs:216` diagnoses missingness at the **other feed's slot**. Filling missing bars restores only **150/666 E1** and **63/480 E2** cases so labelled. Missing-bar percentages subtract totals instead of matching timestamps.
- E2 requires SPY's opening and contemporaneous prices (`strategies.rs:221–226`). Missing SPY can masquerade as no signal. All eight successful SPY substitutions overlap another explanation.
- “Always inside,” “same scale,” “prices would do,” and “practically every bar” exceed the reported quantiles or lack subgroup evidence. Median agreement cannot exclude exceptional errors.

## Corrections

- Keep all failed verdicts. E1/E2 non-equivalence is stronger than presented. Exact replication of SIP trades is **42.7%, 27.6%, 72.0%** respectively. E3 remains materially different.
- Replace “big stocks don't help” with agreement rising from **15.1% to 31.9%, 10.5% to 40.9%, 41.6% to 56.0%** across liquidity extremes.
- Separate trade recovery from suppression, disclose exclusions, correct timing and uncertainty claims, and remove the recommendation to abandon relative volume.
