You are the critic. Work read-only, only inside this repository; open no .env file; no web. Plain English, at most 900 words. At most two processor threads.

A rule is about to be locked: lab/crypto/payday.js (T33). It buys a coin contract one hour before a large funding payment to longs and sells a minute before it. Trained on 2020 to 2022 only (lab/crypto/panel.js reads the hourly archive; minutes are in data/vision/1m). NOBODY HAS SEEN ITS RETURN FROM 2023 ON AND YOU MUST NOT COMPUTE ONE: no average, sum, median, hit rate or yearly gain of the rule, or of prices around payments, for any day from 2023-01-01 on. For those years you may count events, check files and dates, measure volume, spreads and scatter with the average removed. On 2020 to 2022 you may compute anything.

Training result: 843 trades at 579 moments, +92.7 bp a moment before and +69.6 ± 20 bp after costs.

Attack it:
1. Write your own code for the training years from the description at the top of the file and compare trades and result.
2. Anything known too early: the premium hour, the payment that is booked at the very hour of the decision, the cycle worked out from the last two payments, the 24-hour volume, coins that stopped trading, the list of contracts itself, a contract relisted in new units (BNXUSDT#2 style names).
3. Is it what we say it is? Compare in training: the same coins at hours without a payment next; estimates taken from the contract premium against the price of the coin itself (data/vision/spot-1h) - does the contract climb against the coin, or does the coin climb? Is it only a rebound after a crash, or a few manias (May 2021, November 2022)? How much hangs on the ten best moments?
4. Costs: 0.20% above $100 million a day, else 0.30% for both ways. Estimate real spread and slipping for a $1,000 order from the minute bars (for example the size of moves between neighbouring trades, or Roll's measure), in training years and, spreads only, in 2023 to 2026.
5. The judge averages all coins of one hour and gives each hour the same weight. What would a person have earned who puts at most a fifth of the money in one coin?
6. The change of formula on 18 September 2025: right for all cycles? Is −0.5% still the same thing after it? With hourly payments the claim is built up in one hour; does the reason still hold?
7. Chance to pass: first period p <= 5% (905 moments), second p <= 0.5% (3,705 moments), both together p <= 0.143%, if the gain before costs keeps 100%, 70%, 40% of its training size. State the scatter you assume or measure it with the average removed.
End with: LOCK, LOCK AFTER THESE CHANGES (list them exactly), or DON'T LOCK.
