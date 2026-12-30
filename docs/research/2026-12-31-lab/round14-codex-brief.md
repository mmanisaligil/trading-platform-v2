# Round 14, Codex: design a test of funding gaps between two exchanges, and attack it

Repository: this folder. Read `docs/LAB-FINDINGS.md`, `lab/core/{run,judge,clock,sealed}.js`, `lab/crypto/{carry,panel,cross}.js` first. Read-only. Compute no return of any trading rule, not even roughly: adding up a funding gap IS the return of this rule, so don't do it. Counting coins, checking coverage, spreads and price differences at one moment is allowed. At most two processors, no windows.

**Idea.** The same coin's perpetual contract pays different funding on Binance and on Bybit. Short the one that pays more, long the other; prices cancel, the gap is collected. We hold hourly candles and funding of every Binance USDT contract since 2019, also delisted ones (see `lab/crypto/panel.js`). Bybit's public market data answers without an account (`api.bybit.com/v5/market/funding/history`, `/v5/market/kline`, `/v5/market/instruments-info`; `public.bybit.com/trading/` lists all symbols ever). First period up to 2023-12-31, second 2024-01-01 to 2026-09-03; later data is sealed and must never be requested.

1. **Data plan.** What to fetch, how many requests, how delisted contracts are found, funding intervals and caps that changed, contracts with other multiples (1000PEPE and the like), symbols that mean different coins, time stamps (is a rate known before it is paid?), gaps. How to check that both sides are the same coin at the same time.
2. **One rule, exactly.** Universe, signal (settled rates only), entry, exit, size, hours of trading, margin on both sides without borrowing beyond it, moving margin, what happens in a squeeze on one side, stop, delisting, cost per coin size, benchmark (three-month Treasury bills on all the money used), book and block length for the judge. Fixed from reason, no menu.
3. **Chance.** Smallest weekly gain after costs that passes all marks (first 5%, second 5% ÷ 8, both 5% ÷ 32) with a chance of one in three and four in five. State the scatter you assume and why.
4. **Attack.** Five ways this can pass falsely, each with the check. What a hedge fund already does to this gap, and which part it leaves.
5. **A better structural idea in the data we have or can get free**, if you see one: at most two, with reason, bets a year, cost and strongest objection. Not a price forecast.

Plain English, at most 1,500 words.
