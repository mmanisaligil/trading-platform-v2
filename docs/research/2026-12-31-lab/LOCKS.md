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

## T30 Dollars sold against yen just before the Tokyo fixing of 09:55 on payment days, bought back at 10:20

- **Reason.** Importers must buy dollars at the banks' fixing, most of all on payment days. The banks buy ahead, so the price is pushed up until 09:55 and falls back once the orders
  are filled. The buyers have no choice of time and don't look at the rate.
- **Training years 2003 to 2014, no test period.** Before costs 2.8 ± 0.35 bp a trade, 846 trades, 2.7 and 2.9 in the halves. All times were chosen there.
- **Outside evidence, before costs.** 2015 to 2019 about 2.1 bp, 2020 to 2024 2.5 bp (Mk, to 10:15); 2016 to 2020 about 2.3 bp and more since then (Akato, to 10:20). These years are our test
  years, so a pass confirms a published claim. It isn't a discovery.
- **Costs.** Quoted spread at the sale and at the end plus 0.7 bp commission: 1.16 and 1.15 bp on average in the two periods.
- **Expected after costs.** About 1.0 bp in 2015 to 2019 and 1.4 to 2.1 bp in 2020 to 2024.
- **Bets.** 357 and 358 trades, one a payment day, months apart in what moves them.
- **Chance to pass all three marks,** from the scatter of the test years with the average taken out: 29% at 1.0 and 1.4 bp, 42% at 1.0 and 1.8, 64% at 1.2 and 2.2. My estimate 40%.
- **Attacks before the lock.** Two readings each by [Codex](attack-T30-codex.md) ([second](attack-T30-second-codex.md)) and [Grok](attack-T30-grok.md) ([second](attack-T30-second-grok.md)). Changed because of them: a missing price at
  the end had erased the trade; the files' clock follows New York until 2018 and Europe from 2019; the second half of the trade (buying at 09:30) was added after the first
  attack and dropped again after the second, because published figures for 2015 to 2026 leave nothing of it after costs. That choice used published results from the test years. Codex gave the first
  version 5% and the two-sided version 27%, and advised to lock.
- **Seen of the test years before the lock:** coverage, spreads, scatter, and the size of moves without their sign. No average, no direction.
- **What a pass would mean.** Small: about 70 trades a year at 1 to 2 bp. It needs borrowed money (ten times the account is usual in currencies) to matter, and a broker who charges no more than this.

## T32 Stocks against Treasuries, ahead of funds that go back to 60/40

- **Reason.** Pension, target-date and balanced funds hold fixed shares of stocks and bonds. When stocks have risen more they must sell stocks and buy bonds, when a limit is passed or
  at the end of the month, whatever the price. The rule stands ahead of them. Forced flows on a calendar are also the kind of effect that held best in our own record: over the eight
  rules that reached a second period, the gain before costs shrank to about 40% (middle value); the two calendar rules kept 57% and 160%.
- **Outside evidence.** Harvey, Mazzoleni and Melone (2025), September 1997 to March 2023: 10.2% a year at 9.2% scatter before costs, Sharpe ratio 1.11, 0.90 without the two crashes. One rebuild
  got 0.94. After their data it is mixed: one rebuild shows gains in 2023 and 2024, two checks with futures are weak or negative, and the month-end part has lost two thirds of its size (Grok).
- **Expected after costs.** 3.65 bp a day at the published size; I expect about that in the first period and 60 to 100% of it in the second.
- **Bets.** 3,322 days and 3,495 days, scatter 62 and 48 bp.
- **Chance to pass all three marks:** about 89% if the published size holds in both periods, 58% at 70% in the second, 30% at half, 10% at Sharpe ratios of 0.6 and 0.4. My estimate 50%. Codex: 90%, 52% at three quarters
  in both, 11% at half.
- **What a pass would mean.** The paper's years cover all but 21 of our 328 months. A pass confirms a published result with our own code and costs. It isn't a discovery, and it says little about today.
- **Attacks before the lock.** [Codex](attack-T32-codex.md): lock after changes. Changed because of it: the make-believe fund is carried on from 1994 without a restart (yesterday's position had been remembered wrongly on
  2,787 days), and the bond is one of seven years, like the future. Not changed: how a fund goes back to 60%. Codex reads the paper's formula so that a limit of zero never gives a signal; the
  paper's table D.6 shows the opposite, to the last digit (leaving the zero limit out moves the coefficient of the day's own return by 0.0039, and 0.4144 × 0.24 / 26 is 0.0038). [Grok](attack-T32-grok.md): 30% that it
  earns more than its costs in the next two years.
- **Seen of the test years before the lock:** days, sizes, turnover, scatter. No return of the rule. The checks to be made after a pass were written first (`t32-checks.mjs`).

## T33 Coins bought in the last hour before a large funding payment to longs: prepared, first not locked, then locked (see the end)

- **Reason.** When a contract trades far below its coin, everyone who is short pays everyone who is long at a fixed second. The amount is on the screen before. Shorts who don't want to pay
  buy back in time, so the price climbs before the payment and falls by it afterwards. The rule buys in minute 2 of the last hour and sells in minute 59.
- **Training years 2020 to 2022** (everything was chosen there): 87 ± 24 bp a moment before costs, 64 after, 548 moments. Without the ten best moments 26 ± 15, without the best twenty 10 ± 15, without
  the best three months 17 ± 19. 2021 alone 7 ± 31. A person with at most a fifth of the money in one coin: 18 bp of the account a moment.
- **What is solid in it.** The contract closes its gap to the coin by 59 ± 10 bp in that hour, and by nothing in the hour before. The other half of the gain is the coin itself rising, and that part is noisy.
- **Seen of the test years:** 861 and 2,425 moments, scatter, costs, exits without a trade (none). No gain, no direction. **2023 to 2026 are still unseen for this rule.**
- **What it would need.** The second period needs about 48 bp before costs for an even chance, 54% of the training gain. Our own rules that reached a second period kept a middle value of 40% from the first to the second,
  and here a step from training to the first period comes on top. The second period is mostly four-hour payments; training had five such moments. Stricter thresholds or busy coins only need 50 to 77%
  (`payment-variants.mjs`).
- **My chance of passing: 25%** in the middle case (training taken down by 15%, 50 to 100% of it kept in the first period, 30 to 100% of that in the second), 9% and 14% in two harsher ones (`payment-chance.mjs`).
  My first feeling was 45%, before the assumptions were written out. **Below one in three, so not locked.**
- **Codex** ([attack](attack-T33-codex.md)) rebuilt it with its own code: all 843 trades of the first version the same. "Lock after these changes." Its 84% at 70% and 5% at 40% of the training gain say what
  follows from a gain that holds, not how likely that is, so they don't count as an estimate of the chance. Taken over: contracts that pay every hour are left out (training had none and the second period 1,608);
  a contract that stops trading counts as a complete loss (LUNA on 12 May 2022 had been sold at a price nobody could get); 24 full hours of trading; no use of the day a contract ended; the change of formula at
  its exact time; all minute files fetched. Not taken over: bringing back ANT and NU. Both names later became stock contracts and share a file with them; leaving them out has nothing to do with their results,
  and with them Codex got 68.8 instead of 69.6 bp.
- **Grok** ([attack](attack-T33-grok.md)): 15% that it earned more than 0.25% a trade in 2023 and 2024, 8% since 2025. It found no study of large payments in either direction; what exists is on big coins with ordinary payments and shows a few bp. I read that
  as missing evidence, not as evidence against, but it points the same way as my own figure. Taken over: Binance counts later premiums more. This was settled on recorded payments without any price: the typical miss falls from
  20.6 to 13.8 bp in 2022 and in every other year too. The training gain is the same with both (69.5 and 69.6).
- **What to do with it.** The rule, its test and its checks are finished (`lab/crypto/payday.js`, `t33-checks.mjs`). Keep it as it is for new data. That is Melih's decision.

### T33 is locked after all (added before the lock and before any return from 2023 on was seen)

- **Why the limit was lifted.** One in three was the main session's budget rule, meant to stop weak ideas from using up tonight's locks. It is not one of the lab's marks. Five locks are left and nothing better is
  waiting. The main session lifted it for this rule only. The bar moved after my 25% estimate, but before anyone had seen a return from 2023 on, so it can't favour the result.
- **The estimate stays 25%.** The lock counts like any other: the 35th test, so 5% / 35 for both periods together, and the usual mark for the second.
- **Why it is worth the test.** The reason is the best supported of tonight: the contract closes its gap to the coin by 59 ± 10 bp in that hour and by nothing in the hour before. A wrong answer now is worth more than an open question for months.
- **Nothing is changed:** rule, costs, periods and judge are those of commit 7bdd4a6.
- **Side figures that will be reported whatever happens** (`t33-checks.mjs`): at most a fifth of the money in one coin; without the ten best moments; the contract against the coin, that is how much of the gain is the gap closing;
  2025 on alone; every year. They explain the result and can't change the verdict.
- **If it fails, it is finished on these years:** no variant, no other threshold, no other minute. If it passes, it is called nothing until Codex has attacked it and the main session has rebuilt it.

**Outcome, 2026-12-31: failed the first period.** +17.5 ± 10.7 bp a moment after costs, p 6.9% against 5%. The second period was not opened, so there is no figure for 2025 on. My 25% stood for all three marks; I had given the first one 75%.
The other side figures: 2.8 bp of the account a moment with at most a fifth of the money in one coin; 1.8 ± 10.1 without the ten best moments; 19.0 in 2023 and 15.7 in 2024; the contract closed its gap to the coin by 55 ± 8 bp, as in training (and by 30 ± 6 in the hour before, against 3 ± 12 in training),
while the coin itself moved −8 ± 14.

**Correction, later the same night.** The gap did close as in training, but that alone doesn't show that the payment caused it. Codex compared with hours of the same coin and gap without a payment
([report](attack-T33-result-codex.md)): about 14 of the 55 bp can be tied to the payment, 5 came without one too, and 37 come from extreme gaps that have no comparison.

## Round 24: nothing reached a lock

Four directions were measured on training years only; none came under the 40% limit, so there was no rule to send to the second critic (a fresh Opus 5.6 agent of the main session, standing in for Grok, which is out of its weekly limit).
Numbers in `docs/LAB-FINDINGS.md`, round 24.
