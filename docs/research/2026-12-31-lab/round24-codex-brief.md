You measure one idea on training years. Read-only, only inside this repository; open no .env file; no web. Plain English, at most 900 words. At most two processor threads; the stock panel needs --max-old-space-size=5000.

IDEA. Shares are bought some days before the company's quarterly results are due and sold before they come out. Published reasons: attention and buying before a known date, and short sellers and market makers cutting risk. The position never holds over the results.

DATA. data/sec/results.json (acceptance time of every 8-K with item 2.02, UTC, from about 2004), lab/stocks/company.js (company to ticker by date), lab/stocks/panel.js (daily bars of all US stocks from 2016, dead ones included), lab/stocks/eventbook.js and earnings.js (how the lab built an event book). Read docs/LAB-FINDINGS.md on T25 and T18b first.

HARD LIMIT. Stock returns only before 2019-01-01. From 2019 on: no return, average, hit rate or direction. There you may count events, measure how well the date is predicted, and measure scatter with the average taken out. Nothing at all from 2025-01-01 on.

THE DATE must be predicted only from the company's earlier filings (for example the same quarter's date a year before, moved to the same weekday, or a rule of your own fixed before you look at returns). Nothing announced later may be used, not even whether the results in fact came earlier. If the results come out while the position is open, it is held through them and counts. Say how often.

DO
1. Quality of the date by year, 2016 to 2024: share of events with an error of 0, 1, 2, 3 to 5 and more sessions, and how often a position would be caught by early results for exits 1, 2, 3 and 5 sessions before the predicted day.
2. Write down at most FOUR plain versions before computing any return (for example buy at the open N sessions before, sell at the close M sessions before; hedge with SPY at the same times or with the average stock of the same size). Universe: the 1,000 and the 2,000 busiest stocks by dollar volume over 60 sessions, dead ones included.
3. 2016 to 2018 only, a table of all versions: events, trading days, gain a day of the whole book before costs with error (moments averaged, blocks of 63 sessions), by year, long side against hedge, without the ten best days, with and without events caught by early results. Also the same stocks at another time of the quarter, so that we see whether the days are special or the stocks.
4. Costs: 10 bp there and back for places 1 to 1,000 by volume, 16 bp for 1,001 to 2,000, plus 1 bp for the hedge. Turnover is high, so state the cost a day of the book.
5. THE BAR: needed keep = (cost + 2.58 x standard error in 2022 to 2024) / training gain before costs. Error from the scatter of 2022 to 2024 with the average removed. It must be 40% OR LESS. Also the first period 2019 to 2021 with 1.65 errors.
6. Attack your best version: known too early, dead companies, one quarter or one industry, small prices.
End with the exact rule to lock, or NOTHING CLEARS THE BAR.
