# What was written down before each lock (night of 2026-12-30 to 31)

At most eight locks. Each needs a reason, the expected gain after costs from outside evidence, the number of independent bets, and a chance to
pass of at least about one in three. Written before any average return of the rule was seen.

## T29 Resting buy orders 10% below the price, 50 busiest coins, sold five hours later

- **Reason.** Forced closing of borrowed positions and stop orders sell into an empty book. An order that already waits there buys from them. It pays for
  standing ready, needs no speed, and the way in costs a fifth of a market order.
- **Outside evidence.** (1) Binance's spot market from November 2017 to August 2019, before both periods: 418 ± 90 bp a fill after costs, most of it in the first half.
  (2) AlgoLab, 2026-12-17, 5,770 fills on the same contracts: net 3.21, 4.51, 1.46, 3.42, 3.81, 0.57, 0.83% a fill in 2020 to 2026. Weighted with our own fill counts that is
  367 bp in the first period and 146 bp in the second. Against it: EdgeDepth found that buying *after* a cascade doesn't pay; AlgoLab's last 329 fills made −3 bp.
- **Bets.** 2,414 fills on 1,387 days, then 2,771 on 972. One day of the whole book is one observation. Fills bunch: 101 on 19 May 2021.
- **Needed for an even chance at each mark:** 131, 115 and 133 bp a fill.
- **Chance to pass all three:** 75% if the outside figure carries over whole, 50% at 0.8 of it, 37% at 0.7, 13% at half. AlgoLab's nine variants of depth, holding time and number
  of coins gave between about 0.55 and 1.35 of its main result, and our fill counts match theirs year by year. With one chance in five that the study is wrong altogether: my
  estimate 45%. **Codex says 25%, Grok 20%, and both advise against the lock.** The average is about one in three. Locked at the edge of the bar.
- **What a pass would mean.** The study's years cover both of ours and 10% was chosen to match its number of fills. A pass confirms it with our own code, prices and
  costs. It is not a new discovery, and the study's own latest weeks are flat.
- **Attacks before the lock.** Two rounds each by [Codex](attack-T29-codex.md) ([second](attack-T29-second-codex.md)) and [Grok](attack-T29-grok.md) ([second](attack-T29-second-grok.md)). Changed because of them: from 5% and two
  hours to 10% and five; a contract that was settled and relaunched had been held for 960 hours; holdings that leave the list keep their place. Binance's price limits
  don't forbid a low buy order. Real spreads at the sale: half of the spread is 1.5 bp on average and 3.4 at the 90% point (60 sampled fills), so the assumed 10 to 15 bp is careful.
- **Recomputed** from the raw files with separate code before the lock (`t29-replay.mjs`, fills only): 5,179 of 5,185 fills are the same, none with a result more than 1 bp apart. The rest are
  relisted coins, whose age the two codes count differently, and one fill on the first day of 2024.
