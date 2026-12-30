# Round 15, Codex: attack and design a test of blank-check companies bought below their cash

Repository: this folder. Read `docs/LAB-FINDINGS.md`, `lab/core/{run,judge,clock}.js`, `lab/stocks/{sec-web,company,fetch-sec,find-tickers,fetch-daily,eventbook}.js`. Read-only, at most two processors, no windows. Compute no return of any trading rule; counting, coverage, spreads and price levels against $10 are allowed. The SEC loader needs a contact address: don't call the SEC yourself.

**Idea.** A SPAC keeps about $10 a share in Treasury bills in a trust; holders may take that cash before a merger, at an extension or at the end. Buy common shares below their part of the trust, many at once, hold until the price is above the trust, or until the merger papers go out (DEFM14A, or 424B3 for the merger), or until liquidation. Must beat Treasury bills. First period 2016–2021, second 2022–2024, stocks sealed from 2025-01-01.

`data/equity/daily/<T>.bin` holds daily bars (Float64 [t,o,h,l,c,v], adjusted), `data/equity/tickers.json` tickers that were found but not fetched because their best month was under $3 million a day, `data/sec/names.json` which company used which ticker when (from insider forms). We can fetch from the SEC: `submissions` (all filings with acceptance times) and `companyfacts` (AssetsHeldInTrustNoncurrent, TemporaryEquityRedemptionPricePerShare, TemporaryEquitySharesOutstanding and so on with filing dates).

1. **Finding every SPAC without hindsight.** The industry code 6770 disappears after a merger, so a list made today would miss the merged ones. Propose the identification and check on the files how many SPACs we would have by year against the known numbers of listings (2016: 13, 2017: 34, 2018: 46, 2019: 59, 2020: 248, 2021: 613, 2022: 86, 2023: 31, 2024: 57). Does a price file end, or go on under the same ticker after the merger? Show examples.
2. **Trust value a share, known at the time.** Which facts, what to do between quarterly reports (interest, taxes, part redemptions, extension payments), before the first report, and errors in the facts.
3. **One exact rule:** when a share comes in and goes out, size, clock, costs, what counts as the end, how liquidation payments and price adjustments are handled in these files, block length for the judge. From reason, no menu.
4. **Chance** to pass (5%; 5% ÷ 7; 5% ÷ 32 for both) at a gain of 1%, 2% and 3% a year beyond bills after costs, with a scatter you justify.
5. **Attack:** five ways to pass falsely (merged companies that kept the ticker, jumps in early 2021 carrying everything, stale prices, adjusted prices, missing dead ones …), each with its check, and what would show that this is real but not worth the effort.

Plain English, at most 1,500 words.
