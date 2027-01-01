# Project chronicle

What happened, what was measured and what was believed at the time. **Descriptive, possibly wrong, never binding.**
Decisions are in [DECISIONS.md](DECISIONS.md). Don't turn an entry here into a rule without validating it first.

Oldest first. An entry that was later disproven stays, marked **Corrected**, with a link to the correction.
Add new entries at the end. E[R] is the mean result per trade in units of risk; brackets are 95% intervals.

Built on 2026-12-28 from the archived handoffs
([research](archive/AGENT-HANDOFF-2026-08-31_to_2026-09-03.md),
[paper and panel](archive/AGENT-HANDOFF-2026-09-13_to_2026-09-14.md)), the findings docs and `git log`.

## Before this repository

- **Engine v5.0 to v8.1.** Calibration history, including values moved and reverted more than once, is in
  [ENGINE-CHANGELOG-v5-v8](ENGINE-CHANGELOG-v5-v8.md). One open-gate calibration value was left in the config on
  several timeframes and had to be found again each time.
- **The v0.8 audit** estimated that backtest and live disagreed on 25.8% of bars.
  **Corrected 2026-08-31:** measured one factor at a time, the gap is 34.6% ([H-01](archive/H-01-CALIBRATION-LOOP.md)).

## 2026-08-14: v0.9 starts

- The engine was extracted from the single-file `engine.js` into modules, checked against a golden baseline
  (`e1440be`, `6fdbc0b`).

## 2026-08-31: harness and S1 calibration

- **Divergence.** Two switched-off engine flags caused most of the live-vs-backtest gap (30.0% of bars alone). The
  higher-timeframe score bucket had never fired with the old data shape ([H-01](archive/H-01-CALIBRATION-LOOP.md)).
- **FIX-01, a deliberate engine change.** `fvg.priceInFVG` could never be true. The fix changed 22 of 245 golden
  records, so `test/golden/baseline-v09.json` became the comparison target ([ENGINE-FIXES-v09](ENGINE-FIXES-v09.md)).
- **S1, first runs.** No timeframe gave a gate worth committing. On 1h the whole loss was trading cost
  ([S1-R1-FINDINGS](S1-R1-FINDINGS.md)).
- **Assumed:** a maker entry would most likely rescue 1h.
  **Corrected the same day:** 1h got slightly worse, −0.193 to −0.205 ([S1-VALIDATION](S1-VALIDATION.md), section 1).
- **S1, nine symbols.** 4h LONG with a limit entry gave +0.232R [0.060, 0.438] over 1,192 trades. The composite score
  didn't rank trades at all ([S1-VALIDATION](S1-VALIDATION.md), sections 3 and 5).
  **Corrected 2026-09-03:** from 2021 on it is +0.073 and spans zero. The edge was mostly 2020
  ([WALK-FORWARD-FINDINGS](WALK-FORWARD-FINDINGS.md)).

## 2026-09-02: S1 decided, S2 built

- No percentile gate beat taking every S1 signal ([S1-SCORING-DECISION](S1-SCORING-DECISION.md)).
- S2 gave +0.241R [0.021, 0.468] over 365 trades on nine symbols, both directions positive. A resting limit entry
  filled none of about 580 signals ([S2-FINDINGS](S2-FINDINGS.md)).

## 2026-09-03: S3 to S10, then the honest tests

**Scenarios**

- **S3** lost under market entry, with a win rate near 29% against a predicted 60–70%. The idea that illiquid coins
  would rescue it was tested and refuted ([S3-FINDINGS](S3-FINDINGS.md)). Its score did rank trades on 15m, but not
  enough to make them profitable ([S3-SCORING-DECISION](S3-SCORING-DECISION.md)).
- **S4** had the strongest-ranking score of the project. On three majors its best gate looked like +0.17R.
  **Corrected the same day:** on nine majors the best gate was −0.121R ([S4-FINDINGS](S4-FINDINGS.md)).
- **S5** could only be tested on funding, because open interest and long/short history is about 30 days. That part
  showed no edge ([S5-FINDINGS](S5-FINDINGS.md)).
- **S7** lost on both timeframes ([S7-FINDINGS](S7-FINDINGS.md)).
- **Assumed:** S6 couldn't be built without an engine change (S7-FINDINGS still says so).
  **Corrected the same day:** it was built in the scenario layer. 4h gave +0.074R [−0.001, 0.152]; 1h was negative
  ([S6-FINDINGS](S6-FINDINGS.md)).
- **S8 to S10** came from the reading that trades with momentum pay and trades against it lose
  ([S8-S10-DESIGN](archive/S8-S10-DESIGN.md)).
- **S10** was planned with a trailing exit. **Corrected by its first run:** a fixed target did better, +0.055 against
  −0.016 on 4h ([S10-FINDINGS](S10-FINDINGS.md)).
- **S9** looked like the first clean edge: +8.1% a year, and still +0.75% on 2024–2026
  ([S9-FINDINGS](S9-FINDINGS.md)). **Corrected the same day:** the four most recent one-year windows are negative
  ([WALK-FORWARD-FINDINGS](WALK-FORWARD-FINDINGS.md)), and a realistic hedge cost gives −1.06% a year
  ([COST-MODELING-FINDINGS](COST-MODELING-FINDINGS.md)).
- **S8** was positive but weak, with a Sharpe near 0.2 on 18 names ([S8-FINDINGS](S8-FINDINGS.md)).

**Tests across scenarios**

- **Walk-forward** read S2 as "confirmed out-of-sample": +0.39R [0.07, 0.74] from 2024
  ([WALK-FORWARD-FINDINGS](WALK-FORWARD-FINDINGS.md)). **Corrected the same day:** S2 doesn't survive the correction
  for the number of things tried ([STAT-HARDENING-FINDINGS](STAT-HARDENING-FINDINGS.md)).
- **Assumed:** S1 does best in a trend. **Corrected:** its sideways-market trades did better, 0.127 against 0.063, and
  the trend gate slightly hurt ([PORTFOLIO-FINDINGS](PORTFOLIO-FINDINGS.md)).
- **Combining S1 and S2:** weighting by risk beat equal weights, but nothing beat S2 alone. With 32 test months, the
  ranking is only suggestive ([RISK-ALLOCATOR-FINDINGS](RISK-ALLOCATOR-FINDINGS.md)).
- **Funding cost** was small for these short holds: −0.006R for S2 and −0.022R for S1 LONG
  ([COST-MODELING-FINDINGS](COST-MODELING-FINDINGS.md)).
- **Outcome:** no scenario was a confirmed edge, so the project moved to forward testing.

## 2026-09-13 and 14: paper book and panel

- The paper book was built. Re-run over 2021–2026, its engine matched the backtests trade for trade: S2 328 of 328,
  S1 1,019 of 1,019.
- The panel was rebuilt on the v0.9 engine: Paper Book, TradeRecon, Watchdog and Predictive Engine.
- **TradeRecon showed LIVE on a silent stream**, because it judged the connection and not the data. Binance had moved
  its streams to `/market` and `/public`. Fixed on the 13th.
- **Order-flow windows of 1, 5 and 15 minutes showed the same value**, because the feed was seconds old. The screen now
  flags windows that aren't full.
- First forward readings: day 10, S1 with nine closed trades at −0.78R on average, S2 with one loss.

## 2026-10-11: stock track

- Binance was found to list 179 US-equity perps. The user chose to start a stock track
  ([STOCKS-PLAN](STOCKS-PLAN.md)).
- In regular hours the perp followed the US tape closely (5-minute correlation 0.985). By the open it had already
  priced the overnight gap, which ruled out a "perp predicts the open" idea
  ([EQUITY-DIAGNOSTICS](EQUITY-DIAGNOSTICS.md)).
- Perp price history isn't adjusted for splits (CRWD showed 4.00 times the tape), and funding reached the 2% cap on
  some names.
- Stock Recon measured weekend moves against Thursday's close. Fixed the same day.

## 2026-11-12: paper reading

- Day 69 of 180, no drift. S1: 26 closed, +0.219R [−0.931, 1.983]. S2: 5 closed, all losses, −5.4R in total
  (`paper/REPORT.md` at `9dd2bb5`).

## 2026-12-28: move, rename, audit

- The project moved to `C:\MM\trading-platform` and was renamed Trading Platform.
- An audit found 16 issues, the most urgent being that the dev server could hand out `.env`
  ([audit](archive/HYGIENE-AUDIT-2026-12-28.md)). Five parallel sessions started on the fixes.
- The work done since 2026-09-14 was committed on `feat/stock-trading`, `9dd2bb5` to `de4ac3d`.
- The paper book ran through the 12:00 UTC bar with no drift: day 115 of 180. A daily Windows task was set up for it.
- Four of the five audit branches were merged. The leak is closed: Vite 8.4.6 answers 403 where 5.4.21 returned `.env`.
- The new tests showed that the Order Ticket could price one ticker with another's price, prefill an entry from when the
  screen was opened, and accept a stop or target of zero. Fixed the same day.
- Stock P2 was pre-registered at 2026-12-28T20:14:22Z, before any strategy had been run on real data
  ([STOCKS-P2-SPEC](STOCKS-P2-SPEC.md), SHA-256 `f55b3e27c7e4efca…`, full hash in `docs/STOCKS-P2-SPEC.sha256`).
- **Stock P2 ran the same evening. None of the three passed.** E1 −0.073R and E2 −0.124R a trade, about what random
  entries lose. E3 −0.024R: better than random (p 0.004), but its edge is smaller than the costs. The holdout stayed
  closed ([STOCKS-P2-FINDINGS](STOCKS-P2-FINDINGS.md)).
- Rebuilding E1 and E3 in Python from the spec exposed a rounding bug: days with exactly 90% of their bars were refused.
  Fixed and rerun; six more E1 trades, no verdict changed.
- Three stricter tests on the crypto family left S2 unconfirmed. S6's earlier p of 0.027 rose to between 0.06 and 0.10
  once trades that move together were counted as one ([STAT-HARDENING-FINDINGS](STAT-HARDENING-FINDINGS.md)).
- S1's limit orders filled at 53% on paper, the same as in its backtest.
- Stock Watchdog was built.

## 2026-12-29: back to the drawing board

- Six research jobs ran at the user's request: Codex on new strategies and on why the current ones fail, Grok on posts from
  X, each for crypto and stocks. The review is in [MASTER-REPORT](research/2026-12-29/MASTER-REPORT.md).
- Measured: with one real order at a time, S1's backtest mean is +0.041R or +0.033R instead of +0.073R. S9 is +4.52% a year
  instead of +8.13%, and −1.25% since June 2024. The stock account replay had no margin check. All three were recalculated
  with separate code. Nothing was fixed yet.
- Two feasibility checks, counts only: stock shock reversal has too few dates (357 of 563 needed). Funding costs leave room
  for a weekly Ethereum momentum test (median 56 bp, limit 186).
- The 2026-12-28 note that S1's fill rate is 53% used a denominator that includes orders the risk rule refuses. Without
  them the backtest filled 67%.
- **AI as a predictive layer was researched the same evening** ([AI-REPORT](research/2026-12-29-ai/AI-REPORT.md)). Measured: headless
  Codex Astra 6.3 recalled the direction of 117 of 120 random S&P 500 days and 122 of 160 single-stock days without tools,
  so it can't be backtested on dates before its cutoff (18 May 2026). It scored Fed statements almost identically each time.
- An extra paper run happened at 19:06 UTC, started by mistake with `npm run paper -- --help`: the script has no help option
  and does a normal update.

## 2026-12-29, night: the new research core and its first rounds

- `lab/` was built on `feat/lab` while the user slept: locked tests, a check that no decision uses later data, real costs,
  two periods, and a mark that rises with every attempt. Codex Astra 6.3 and Grok 4.7 did the research, and Codex reviewed the
  code before most locks. All results are in [LAB-FINDINGS](LAB-FINDINGS.md).
- 28 tests were locked and nothing passed both periods. Six passed the first and failed the second: coins ranked by premium
  (T7), the same payment hedged (T15), the turn of the month in the S&P 500 (T18b), and the hour in which a 10% move drops out of a
  coin's 24-hour change (T19, T20, T24). Observed pattern: the effects were there and then shrank to the cost of trading them.
- T24 was picked by a split that looked perfect in the first period (68 against 6 bp, about five standard errors) and earned
  nothing in the second.
- Asked where a very small account has an advantage, Codex and Grok each answered that they don't expect a repeatable edge with
  our means, apart from the rare offers that favour holders of fewer than 100 shares.
- Our "all stocks" list missed companies that had been bought or gone bankrupt, 216 of the 1,000 busiest in January 2017.
  A review by another model found it, our own tests didn't. The first stock tests were run again and still fail.
- The SEC refuses automated requests without a contact address, so earnings dates and insider purchases are untested.
  **Corrected 2026-12-30:** the user gave an address and both were tested, see below.

## 2026-12-30: SEC filings, and a rule that nearly passes

- Earnings drift (T25) and clustered insider purchases (T26) were locked, run and failed in the first period
  ([LAB-FINDINGS](LAB-FINDINGS.md), round 9). Drift was zero before costs; the insider rule made 1.1 bp a day with an error of 1.5.
- 63 past buyback offers with priority for holders of fewer than 100 shares were rebuilt from the filings. Codex and Grok had
  expected one to nine a year; there were seven. Average +2.2%, one loss of 47% when MGM withdrew its offer in March 2020.
- Grok and Codex were each asked for ideas unlike the failed ones. Both advised against almost everything they listed. Grok named
  Treasuries at the end of the month as the best and still advised against it, because it judged the nine-year window too short.
- That idea was locked as T27 with 49 years of yields and passed both periods, the first of 31 tests to do so. The fund IEF
  gave the same on real prices (+19.9 bp a month after costs, 2016 to 2024).
- Codex's attack found that T27 knew two hurricane closures in advance (1985 and 2012). Our own leak check had reported no leaks; it
  changes values and never dates. Corrected, T27 still passes each period, and ties with the mark for both together (0.00163 against 0.00161).
- Round 10 looked for other trades with a forced buyer and a long history. Codex and Grok each advised against every one they
  found, and the search stopped without a lock.

## 2026-12-30, evening: Rust and Tauri approved, frontend merged

- The user decided to move the software to Rust with a Tauri 2 desktop app and approved the plan the same day. Claude had
  advised waiting, because the heaviest stock test takes only about two minutes in Node.
- Phase 0 took 19 minutes against an estimate of 20 to 30. Its table of awkward values caught `Math.exp(1)`, which two million random values had missed.
- The user looked at the reworked frontend and approved it. Merged into `feat/lab`, 389 tests pass with none skipped, and lint is clean.

## 2026-12-30 to 31, night: rounds 11 to 27 of the lab, the first rule that passes, and no method

- The user asked for research, tests and feedback in a loop until about 07:00, with Codex and Grok, unattended. Four rules were locked; details in [LAB-FINDINGS](LAB-FINDINGS.md).
- T29 (resting buy orders 10% below busy coins) passed every mark, the first rule to do so. Since 2025 it earned 2.6 ± 2.8 bp a day, most of it funding, and stood 52% down for some minutes on 10 October 2025.
- T30 (Tokyo fixing) failed its first period. T32 (stocks against Treasuries ahead of 60/40 funds) missed its second mark by a hair: p 0.64% against 0.56%.
- T33 (coins before a large funding payment) was first left unlocked, because Claude put its chance at 25%, then locked when the main session lifted its own limit, and failed the first period: +17.5 ± 10.7 bp, p 6.9%.
  The contract closed its gap to the coin by 55 bp, as in training (59), but Codex could tie only about a quarter of that to the payment itself. The other half of the training gain, the coin itself rising, did not come back.
- Claude's first feeling for T33's chance was 45%. Written out as assumptions it came to 25%.
- Codex measured twelve new ideas on the training years, written down beforehand. None came near the bar. Grok found no public forward record that beats holding the market under our conditions.
- Lighter, the cheapest venue found, had added Turkey to its barred countries two weeks earlier. On coins that have just moved, a venue without fees was about three times as dear as Binance for small coins and about equal for the busiest.
- Auction prices as traded had been mixed with split-adjusted five-minute bars. A gain of 6.8 bp in five minutes was really 1.9. Entered in the bug ledger.
- Grok reached its weekly limit during round 23.
- Rounds 24 to 27 brought no rule worth a lock. US stocks that fall suddenly do come back (about 90 bp in ten minutes), but the spread takes too much. Two contracts on the same coin gave nothing after costs even when followed within a second. 25 more ideas
  of Codex, written down beforehand, failed on the training years, 13 of them held for 5 to 20 sessions.
- The research session stood at a confirmation prompt for a recursive delete from about 04:00. The main session noticed at 05:45, because its watcher looked only for windows and the time. It finished rounds 26 and 27 itself.

## 2026-12-31, morning: the desktop app and the Rust lab merged

- The user approved both merges into `feat/lab`. There were no conflicts and the engine files are unchanged.
- Two Rust tests failed at first: their saved answers came from a test list two locks shorter. After JavaScript wrote them again, everything passed.

## 2026-12-31, midday: the paper book is ended

- The user ended `paper-v1` on day 117 of 180, to be free of Node and start a new book in Rust. Claude had advised letting it run, because it was
  the only forward test. S2 stood at 9 losses out of 9, S1 at +0.128R over 28 trades. No verdict was due before 3 March 2027.
- Phases 3 and 4 of the Rust plan were started the same morning in two parallel sessions.

## 2026-12-31, afternoon: both Rust branches merged, unused JavaScript archived

- The user approved the merge of phases 3 and 4 and the first archive step. No conflicts. 64 files went to `archive/node-2026-12/`, one of them a copy of a test whose other half stays.
- The user refused the first new roadmap as too narrow for their review. Claude had put off several of its points for lack of data without checking. Checked now: Binance's liquidations are free for the first day of each month since 2020 (Tardis), the
  Cleveland Fed publishes its daily inflation forecasts since 2013, and Alpaca has IEX history from mid-2020.

## 2026-12-31, night: the 88 questions of the map are frozen

- The last download the questions needed (order book depth, 167 contracts) ended at 23:18. All but G03 were counted, without a look into the future; F02 and G04 have too few dates.
- G02 had been allowed comparisons twice as far away, because four coins gave only 47 dates. With all coins the usual distance gives 550, so the exception was taken back before the freeze, from counts alone.
- Frozen at 23:32, with no result seen until then.

## 2027-01-01, night: the map is answered

- All 88 questions were asked one at a time. Nine are real, all within a minute and at most 0.1 bp against costs of 10.5 to 24 bp. None of the 50 answered questions about money and none of the 18 about risk held.
- 13 of the money questions had too little data to see even four times the cost. The nearest was F01, inflation surprises: +38 ± 29 bp on 48 releases.
- The first of five sessions of Rust against JavaScript for stocks ended without a difference in 80 checks.
- The user chose to wait: the recorder collects for some months, no new research until then. The descriptions (5 of 46 written) and the last download, which no question used, were stopped.

## 2027-01-01, afternoon: a range for how far a coin moves, 2021 to 2023

- Checked with the user's yes, as an exception to the pause: a range from the volatility of the last day, week and month held 80.8% of the time over 24 hours and 79.7% over 4 hours (goal 80%), 2021 to 2023, and passed all rules written beforehand. A constant range held only 67 to 69% when coins were wild. Direction wasn't asked. [RESULT](research/2027-01-01-range/RESULT.md)
- Found only after the rules were passed: the 4-hour range holds 74% from 12:00 UTC and 85% from 04:00. The 24-hour range holds from all six starting times (78 to 79%, eight large coins).
- On 11% of days more than half of the 50 coins broke their 24-hour range together.
- Later that day the user allowed one look at 2024 to August 2026: 80.7% [79.3, 82.2], all seven rules passed. Bitcoin held 76%, Ether 77%, a little too narrow. [RESULT-NEWER](research/2027-01-01-range/RESULT-NEWER.md)
- Why Bitcoin and Ether are too narrow, on 2021 to 2023: they are calm. The other calm coins miss by as much (78.4% in the calmest fifth, 83.4% in the wildest). A factor for each coin was the first idea and was dropped.
- The user allowed one look at the sealed months 2026-09-04 to 12-31 for a repair: the range that expects calm coins to get wilder and wild ones calmer. It held 79.8% for the calmest and 79.1% for the wildest ten coins, the old one 77.7% and 85.5%. 119 days, so support and no proof. [RESULT-SEALED](research/2027-01-01-range/RESULT-SEALED.md)
- The repaired range was built into the Predictive Engine the same day, with each coin's record of the last 30 UTC days. On 2 to 31 December the nine majors held on 23 to 27 of 30 days.
- The same range was added to Watchdog, beside each plan's target and stop.
- The recorder was found stopped: the PC was shut down at 01:24 local time (22:24 UTC on 2026-12-31), and nothing starts it after a reboot.
