# The 24-hour range on newer years: method

Written on 2027-01-01, after [the result for 2021 to 2023](RESULT.md) and **before any forecast for 2024 or later was scored.** The user allowed 2024 to August 2026 to be opened for this one question on the
same day. `newer.mjs` prints this file's SHA-256.

**Question:** does the 24-hour range, whole way, still hold 80% of the time from 2024-01-01 to 2026-08-31?

- **Nothing about the forecast changes.** Same coins rule, same volatility, same way to learn the one factor as in [METHOD](METHOD.md): learn on 2020 to 2023 and score 2024, learn up to 2024 and score 2025, learn up to 2025 and score 2026.
- **Only the plain forecast is judged.** The fitted one is not a reserve any more. The constant range is there for comparison.
- **The 4-hour range is not looked at.** It failed by time of day, and a repaired version would need these years unseen.
- The sealed months from 2026-09-04 stay sealed.

## When it passes

The six rules of METHOD, word for word, for 2024 to August 2026 (rule 2: for 2024, 2025 and the eight months of 2026), and a seventh that was missing there:

7. Started at 00, 04, 08, 12, 16 and 20:00 UTC, with the same factors: 75% to 85% at each, all 50 coins.

**Which factor decides:** the one learned anew for each year. An app would then ship the factor learned in the same way from all years up to August 2026, and learn it again every year. The unchanged factor of 2023 only shows
what happens if nobody does that; it can't rescue or sink the result.

**The odds of a wrong "no":** on 974 days, 78% to 82% is about two standard errors to each side, so a perfect range would miss rule 1 about once in twenty times, and a little more often with the other rules. The bands stay as they are, and a near miss is a miss.

**One look.** If a rule fails, the range has failed on newer years. It is then not repaired on them and not shown as "80%".

**Also shown, without a rule:** the price at the end of the span; each quarter; the factor of 2023 kept unchanged, as an app would that never learns again; how often most coins break their range together; the spread between coins; typical width; coins with their first forecast after 2023.

## Checks first

The new program must give exactly the old numbers for 2021 to 2023, and for starts at 00 UTC the same as the main run. After the run, a separate count from the raw files for Bitcoin and Ether.
