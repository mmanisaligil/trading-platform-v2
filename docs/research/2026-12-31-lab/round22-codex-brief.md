You search for a trading method in data we already have. Read-only, only inside this repository; open no .env file; no web. Plain English, at most 900 words. At most three processor threads.

READ FIRST: docs/LAB-FINDINGS.md (all 34 locked tests and what was dropped) and the last section of docs/research/2026-12-31-lab/LOCKS.md. Don't propose anything already tested there, nor a variant of it.

DATA: the hourly archive of every Binance USDT coin contract, dead ones included (read it through lab/crypto/panel.js, Panel.load()): price, dollars traded, number of trades, dollars bought by takers, premium against the coin, funding payments. Also data/vision (spot-1h, some 5m and 1m files), data/bybit, data/deribit. US stocks (data/equity) and funds with 2016 to 2018 as training years.

HARD LIMIT: crypto returns only before 2023-01-01, US stock returns only before 2019-01-01. From those dates on you may compute NO return, average, hit rate or direction of any rule. You may count events there and measure costs and scatter with the average taken out.

WHAT WE LOOK FOR: something that follows from how the market is built (a payment, a rule of the exchange, a forced or careless trader, a hedge that must be made at a known time), not a price forecast from past prices. Many independent moments (at least 500 in 2020 to 2022), with market orders and realistic costs: 0.20% for both ways above $100 million traded a day, 0.30% from $10 to 100 million. Two legs cost twice.

THE BAR, for each idea: needed keep = (cost + 2.58 x standard error in the later period) / gain before costs in training. The later period is 2025-01-01 to 2026-09-03; its error comes from its scatter with the average removed, moments averaged in blocks of one day. Only ideas with a needed keep of 40% OR LESS are worth anything to us: our rules kept about 40% of their gain from one period to the next. The gain must also be there in each of 2020, 2021 and 2022, and without the ten best moments.

DO THIS
1. Write down 10 to 15 ideas with their reason BEFORE computing anything, so that we can count how many were tried.
2. Test them on the training years, one plain version each. Not more than two variants an idea. Print a table of ALL of them: reason in six words, moments, gain before costs with error, 2020 / 2021 / 2022, without the ten best, cost, needed keep. Failures too.
3. For the best one or two, look for the fault yourself: known too early, dead coins, one mania, prices nobody could get.
4. End with: which one to lock, exactly written, or NOTHING CLEARS THE BAR. That is a perfectly good answer.
