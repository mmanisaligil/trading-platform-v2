A rule has PASSED our judge for the first time: T29, `lab/crypto/dips.js` (resting buy orders 10% below the last hourly price on the 50 busiest Binance USDT perpetuals, sold five hours later). Read-only for the repository; you may compute anything from the local data now, because the result is known (write scripts only to your own temporary folder or run them inline; at most two processors; no window may open). At most 900 words.

What was locked, why, and the odds: `docs/research/2026-12-31-lab/LOCKS.md`. Results: `node lab/cli.js list | tail -4`. My own checks: `docs/research/2026-12-31-lab/t29-checks.mjs` (run it, about a minute) and `t29-replay.mjs --result` (separate code). In short: 2020-23 +12.6 ± 2.8 bp a day on the whole book, 2024 to August 2026 +6.8 ± 2.7, but 2025 to August 2026 only +2.6 ± 2.8 (37 bp a fill), and there it is negative when a fill needs the price to go 1% beyond the order.

BE THE PROSECUTOR. Find what makes this result false or worthless:
1. Data faults: verify the 30 largest gains and 30 largest losses against `data/vision/1m`, `data/vision/spot-1h`, funding files and each other. Erroneous lows, contract unit changes, wrong last prices, funding outliers.
2. Hidden look-ahead or selection: the 50 busiest list, the age, the funding condition, coins missing in the archive, the 24-hour halt handling, relisted coins, the last days.
3. Is it only a long position in a rising market? Compare with holding the same coins for the same hours bought at the hour's close (market order after the fall), and with the average five-hour return of the same coins.
4. The judge: blocks of 14 days, clustering in crashes. Try months and quarters as blocks, and leave whole crashes out.
5. The real account: loss inside the day when every place is filled, margin, what a $1,000 to $10,000 account would have earned a year, minimum order sizes with 50 places.
6. The decay: is 2025-26 a new state (test for a break), and what best explains it?
Then answer: is the pass sound for 2020-2024? What probability do you give that the rule as locked earns more than Treasury bills on the whole account over the next two years? What single test, decided in advance, would best tell whether something is left?
