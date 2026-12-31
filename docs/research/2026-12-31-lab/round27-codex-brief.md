You search for a trading method in data we already have. Read-only, only inside this repository; open no .env file; no web. Start no program with a window. Plain English, at most 900 words. At most four processor threads and 5 GB of memory. You have 30 minutes: finish with what you have by then.

READ FIRST: docs/LAB-FINDINGS.md (all 35 locked tests and what was dropped) and docs/research/2026-12-31-lab/round25-codex.md (the last search like this one: trades inside one session, nothing found). Don't propose anything already tested there, nor a variant of it.

THIS TIME: US stocks and funds HELD FOR 2 TO 40 SESSIONS, overnight included. DATA: every US stock's daily bars, dead ones included (read them through lab/stocks/panel.js, StockPanel.load(); lab/stocks/not-stocks.js says what is not a stock); opening and closing auctions (data/equity/auction, see lab/stocks/fetch-auctions.js); company filings with their time of acceptance (lab/stocks/sec.js); reverse splits; closed funds. Look at the header of each script for the format before you use it.

HARD LIMIT: returns only from 2016-01-01 to 2018-12-31. From 2019 on you may compute NO return, average, hit rate or direction of any rule. You may count events there and measure costs and scatter with the average taken out. Nothing at all from 2025-01-01 on.

WHAT WE LOOK FOR: something that follows from how the market is built (a rule, a payment, a deadline, a fund that must buy or sell, an index change, a tax date, a hedge), not a price forecast from past prices. Measure every trade against the equal-weighted return of the other stocks of about the same dollar volume over the same sessions, so that a rising market earns nothing. At least 200 trades and 100 separate entry days in training. Enter at an auction or a price AFTER the fact was public. Costs both ways: 6 bp among the 200 busiest stocks, 10 bp among the 500 busiest, 16 bp down to place 1,000, 30 bp down to place 2,000; shorts pay 1% a year more, and say how hard borrowing would be.

THE BAR, for each idea: needed keep = (cost + 2.58 x standard error in the later period) / gain before costs in training, per trade. The later period is 2022-01-01 to 2024-12-31; its error comes from its scatter with the average removed. Trades overlap, so take the error from the daily returns of the whole book of open trades, days in blocks as long as the holding time. Only ideas with a needed keep of 40% OR LESS are worth anything to us: our rules kept about 40% of their gain from one period to the next. The gain must also be there in each training year, and without the ten best trades.

DO THIS
1. Write down 10 to 15 ideas with their reason BEFORE computing anything, so that we can count how many were tried.
2. Test them on the training years, one plain version each. Not more than two variants an idea. Print a table of ALL of them: reason in six words, trades, entry days, gain before costs a trade with error, each training year, without the ten best trades, cost, later error, needed keep. Failures too.
3. For the best one or two, look for the fault yourself: known too early, dead companies missing or their last price wrong, splits, prices nobody could get, one sector or one month.
4. End with: which one to lock, exactly written, or NOTHING CLEARS THE BAR. That is a perfectly good answer.
