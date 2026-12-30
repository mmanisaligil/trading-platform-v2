# Round 13, Codex: design and data

Repository: this folder, read `docs/LAB-FINDINGS.md` (what was tested, how the judge works) and `lab/core/judge.js` first. Read-only. Don't compute the return of any trading rule, not even a rough one: looking at returns needs a lock. Counting, checking data, measuring turnover, scatter, correlations between funds on the same day, and spreads is allowed. Node is available. Use at most two processors, start no program with a window.

## Job 1: closed-end funds that lag their own kind
`data/equity/daily/<TICKER>.bin` (Float64 rows [t, open, high, low, close, volume], split- and dividend-adjusted, 2016 to 2024) and `data/equity/all-assets.json` (names, listed and delisted) already hold about 300 to 400 exchange-listed closed-end funds. Funds of one kind hold nearly the same things, so a fund's return minus its group's return is mostly a change in its discount, and discounts are said to come back over weeks.
1. Propose how to find these funds and sort them into groups from the names alone, without look-ahead. Count them by group and year. List the traps (interval funds, exchange-traded funds, trusts, reused tickers, merged funds, funds missing because they are unnamed).
2. Measure: daily dollars traded, the share of a fund's daily scatter that its group explains, scatter of the weekly return against the group, and how many truly independent bets a week this gives.
3. Write ONE rule precisely: lookback, one-day gap against bid-ask bounce, number of funds, weights, holding time, when it trades (closing prices are thin here), costs, the simpler rule it must beat, the hedge. Fixed from reason and from published evidence, no menu.
4. Work out the smallest average weekly gain after costs that passes the marks (first period 2016–21 at 5%, second 2022–24 at 5% ÷ 8, both at 5% ÷ 33) with a chance of one in three and of four in five.
5. Say what can fake a pass here and how to check it.

## Job 2: one more idea with many independent bets
Prefer something built on data already in `data/` (list the folder) or on a free source without an account: other relative-value groups (two share classes of one company, holding companies, funds on the same index, preferred shares of one issuer), or crypto structure that isn't a price forecast. At most two ideas: reason, evidence, bets a year, scatter, cost, chance to pass, the strongest objection.

Plain English, short, no more than 1,500 words.
