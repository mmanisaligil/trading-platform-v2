<!-- Codex gpt-6.3-astra, effort high, 2026-12-31. Unedited review of the first version of 0-stocks.md. What held up is corrected on the page. Not a decision. -->

## The biggest problems

1. **“None of the three clearly earns anything, even for free” is too broad.** E3 earns +0.0752 ± 0.0263 R gross, with a day-clustered 95% interval of **+0.024 to +0.127 R**. Its bp interval includes zero. These measure different weightings because dividing by risk gives proportionally greater weight to tight stops. Say “None clearly earns positive gross bp. E3 shows positive gross R on these years.” The registered failures stand.

2. **“E3 did well” conceals extraordinary concentration.** Just 2020 and 2024 contribute **99.0% of its summed gross bp and 97.4% of its advantage over random**. The remaining 1,316 trades earn +0.17 ± 6.85 bp, or +0.42 ± 6.96 above random. And 2022 was negative too (−0.4 bp). Describe the concentration instead of counting good years.

3. **“Entry alone” is a misleading attribution.** It embeds another exit, the last-bar open. The subtraction is a valid paired accounting identity, but cannot isolate entry skill or separate stops from targets. E2’s two components have a −0.86 correlation between their daily contributions. Its ten largest held winners supply 55% of the held gain. Holding raises trade-level standard deviation from 172 to 308 bp. Its corresponding registered costs are **16.57 bp**, leaving −4.53 bp net, rather than the implied comparison with 14.61.

4. **“The exits add nothing” mistakes cancellation for irrelevance.** E3’s exits improve 666 trades and worsen 648, contributing +46.80 and −46.62 bp respectively across all trades. Their mean effect has a 95% interval of −10.1 to +10.5 bp. E2’s second-target trades contribute −16.22 bp to its exit effect, break-even exits +8.13 and original stops −3.82. Report those offsets. E1’s “same picture, only weaker” is equally unsupported as an attribution.

## Errors and random comparisons

5. `errors.rs` correctly squares summed within-day deviations for a trade-weighted mean, including the finite-cluster correction. It assumes independent days. The paired differences reuse overlapping ±60-session controls across days, so neither daily nor monthly clustering fully resolves dependence. A 60-lag Bartlett estimate gives whole-trade difference errors of 2.98/3.04/6.16 bp versus 3.62/3.11/6.00 daily. These are descriptive comparisons against ordinary eligible dates, not clean tests of directional skill.

6. **“The random repeats are too sure of themselves” is unproved.** E1’s paired one-sided normal p is 0.058 versus 0.0245 simulated. The draws test a different null, condition on observed trade shapes, and sometimes split clusters. The earlier analysis §6 found 25,520 of 224,500 grouped E3 draws split despite common alternatives. Volatility is plausible, but the CSV lacks individual control outcomes to establish that explanation. `random.rs:177` also computes (exceedances + 1)/10,001. E2’s 0.9999 measures the upper tail of a negative effect.

## Numerical and source audit

7. I independently reproduced all 13,280 trades’ reported aggregate means, daily/monthly errors, annual and side tables, break-even intervals and best-day exclusions wherever recoverable. **Three random-column rounding discrepancies** arise because `old_rules.rs:178,240` mixes exact controls with simulations. E2 held rounds to −0.6 rather than −0.7, E3 gross and exit both +0.0 rather than +0.1. Random R, simulation probabilities and last-digit published identity cannot be independently reconstructed from this export.

8. `trade.rs:107–132` ignores the newly moved stop within the target bar, sometimes charges full funding after half exits, and substitutes stale closing prices. Earlier §6 documents nine definite crossings, 715/225/257 funding errors and two stale fills. “Takes the better order” is false for PLTR, which lost 0.384 R unnecessarily. `random.rs` also omits coverage checks.

## Corrections I would make

- Qualify gross earnings by unit, concentration and uncertainty.
- Rename the components “held return” and “paired exit effect.”
- Replace “longs carry all three” with long-minus-short advantages over random of 9.9 ± 8.7, 17.1 ± 6.6 and 11.1 ± 12.4 bp.
- Remove claims that drift is excluded, selection necessarily flatters longs, or E2’s effect is exclusively long.
- Label break-even as historical equal-notional averages, reconcile controls, disclose simulator defects and retain every registered verdict.
