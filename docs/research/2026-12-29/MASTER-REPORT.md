# Master report: why the strategies fail, and what is worth testing next

2026-12-29. Reviews six independent research jobs. This is research, not a decision and not financial advice.
**R** is the planned risk of one trade. **bp** is 0.01% of the position.

| Report | Made by |
|---|---|
| [Crypto: new strategies](crypto-new-strategies.md), [Stocks: new strategies](stocks-new-strategies.md) | Codex Astra 6.3, high |
| [Crypto: why they fail](crypto-failure-analysis.md), [Stocks: why they fail](stocks-failure-analysis.md) | Codex Astra 6.3, extra high |
| [Crypto: posts on X](crypto-x-sentiment.md), [Stocks: posts on X](stocks-x-sentiment.md) | Grok 4.7, extra high (its command line has no "Expert" setting) |

## 1. The answer

1. **None of the 13 strategies has a proven edge.** That covers ten in crypto and three in stocks. Better exits or wider
   stops would not rescue them.
2. **None of the six new ideas justifies real money.** By the researchers' own estimates, the best one would earn about
   $1.50 a year at this account size, and the three stock ideas would lose money.
3. **The backtests flattered two crypto strategies.** I confirmed both errors. S1 is about half as good as recorded, and
   S9 has lost money since June 2024.
4. **One idea is worth a single, cheap, pre-registered test:** Ethereum, held or not held, decided once a week. Expect it
   to fail.
5. **The paper book should keep running unchanged.** Its first decision date is still 2027-03-03.

## 2. Why they fail

| Cause | Where it shows |
|---|---|
| **The signal doesn't predict direction** | S3, S4 and S7 (buying dips, selling spikes) lose before any cost. So does S5 before funding. E1 predicts that a stock will move, not which way: +0.015R before costs. E2 is +0.003R |
| **The signal is smaller than the cost** | E3 is the only stock setup that beats random dates. It earns 0.075R before costs and pays 0.099R |
| **We picked the best of many tries** | About 40 crypto and 9 stock configurations were tested. S1, S2, S6 and S10 look positive, but not by more than that much searching can produce by luck |
| **Trades that move together were counted as separate** | Nine coins mostly follow Bitcoin. Counted by four-week blocks, the likely range of all eight price-based crypto strategies includes zero or lies below it |
| **The payment faded** | S9 collects funding. That income was rich in 2021–2023 and has since shrunk below its cost |

**S2's nine paper losses in a row** are not proof that it is broken. If the backtest were true, that would happen about 4%
of the time. The older warning is stronger: its last 36 backtest trades already averaged −0.303R.

## 3. What I checked myself

I wrote separate code for the claims that change a number we rely on.

| Claim | Recorded | Corrected | Status |
|---|---|---|---|
| **S1** decides which orders were free by looking at later fills (`tools/run-s1.js`, `tools/paper/engine.js`) | +0.073R, 1,034 trades | +0.041R (1,002 trades) or +0.033R (987), depending on when a cancelled order frees its slot | Confirmed, same numbers |
| **S9** counts a payment before it could know the rate, and overweights extra settlements (`tools/harness/carry.js`, `tools/run-s9.js`, `tools/rolling-carry.js`) | +8.13% a year | +4.52% a year, and −1.25% since June 2024 (at 0.50% cost per round trip; −0.08% at 0.25%) | Confirmed, same numbers |
| **Stock account replay** has no margin check and frees a slot one bar early (`tools/harness/equity.js`) | E1 −$160.98, E2 −$104.68, E3 $32.07 | $9.74, $9.86, $33.66 (from $50) | Confirmed, same numbers |
| Simulator waits six bars, not five, and can credit a target reached before the entry | | Five S1 trades affected, average moves by 0.004R | Confirmed in the code, effect not recalculated |
| Stock history is cut at a ticker's **last** long gap, which uses the future (`src/stocks/days.js`) | | Affects NBIS and SMCI, no verdict changes | Confirmed in the code, effect not recalculated |

- **The S1 fault touches none of the 28 closed paper trades.** The live record stands. The backtest figure it is compared
  with is too high.
- **S1's "53% of orders filled"** used a misleading count. Leaving out orders the risk rule refuses, it is 67% in the
  backtest. By the report's count, the missed orders then rose 4.2% on average: the best moves leave without us.
- **None of this turns a failing strategy into a passing one.**

My first S1 recheck gave +0.015R. That was my error: I had let orders the risk rule refuses block the slot.

## 4. The six new ideas

The gain per trade is the researcher's assumption, not a measurement. The yearly amount is my arithmetic from it, using the
position size and trade count each report proposes.

| Idea | Assumed gain per trade | A year at that size | Result of the cheap first check |
|---|---:|---:|---|
| **Ethereum, weekly:** hold if the price is above its level 28 days ago, otherwise cash | +81 bp on $30 | about +$1.50 | **Passed.** Typical 35-day funding was 56 bp, limit 186 |
| **Short after Binance announces a full delisting** | +160 bp on $10 | about +$0.40 | Not run: count the usable notices first |
| **Short before a large token unlock** | +24 bp on $10 | about +$0.20 | Not run: needs 90 days of saved calendars |
| **Stock shock reversal** | −2 bp on $30 | about −$0.15 | **Failed.** 357 usable dates, 563 needed |
| **Stock earnings filing plus premarket move** | −6 bp on $30 | about −$1.70 | Not run. I expect too few dates |
| **Stock perpetual premium fade** | −6 bp on $30 | about −$0.20 | Not run: needs 60 sessions of quotes |

**The account size settles most of this.** A $30 position that gains 1% earns 30 cents. Proving the Ethereum idea at its
assumed gain would take about 5,400 trades, and it makes about six a year. A good year would prove nothing either way.

**How solid the sources are.** I looked up 12 key sources. Six say what the reports claim, two do so partly, and four could
not be opened.

- The Ethereum study tried 224 combinations, and the quoted one is among the best looking.
- The delisting drop is large (a typical −16.3% in a day), but it comes from 26 announcements, leaves out all costs, and
  half of it happens in the first hour.
- The strongest stock study uses data from 2000 to 2002.

## 5. What people on X say

113 posts, mostly from the last 90 days. **All 113 exist.** I checked each against X's own embed service, which returns the
author, text and date. In 79 posts, every number Grok quotes is in the text X returned. In the other 34, X returns only the
start of a long post, so some numbers are unconfirmed. Like counts are Grok's and unchecked.

**The careful testers report the same failures we found:**

- **Opening-range breakout (our E1):** [0 of 34 versions passed](https://x.com/moldydog/status/2135455828786208880) on US
  stocks, 2016–2026.
- **Cross-coin momentum (our S8):** [no edge after costs](https://x.com/TheQuantTape/status/2114751532369686819) on 20
  Binance perpetuals.
- **Very negative funding as a buy signal (close to our S5):**
  [19% of coins were higher a week later](https://x.com/0xNoxxx/status/2134035393523716364), against 41% normally.
- **Collecting funding (our S9):** a trading desk puts the
  [Bitcoin futures premium at 2.3–3.5%](https://x.com/tdmarketmaker/status/2137896435870048553), below a Treasury bill at
  4.46%.
- **A warning for the Ethereum idea:** a daily trend rule on 131 coins made +424%, yet its
  [timing did not beat luck](https://x.com/Hethemaniaco/status/2136723789719249276).

**People who lost money** mostly blame too much leverage, cross margin, chasing losses and fees. Few blame the setup.

**What looks crowded:** opening-range and VWAP trades in stocks, and fading Bitcoin at $50,000.

**Corrections to Grok's reading:**

- It treats [one liquidation story](https://x.com/CaioCVTS/status/2137894339418193981) as a real loss. The wallet address
  in it is the public address of the wrapped SOL token, and the post promotes a "paste your address" service. Treat it as
  an advert or a scam.
- Two posts disagree on Nvidia's 2026 fall (25% and over 35%), so market facts in these posts need checking too.

This is weak evidence. It shows which stories are loud, not what works.

## 6. What I recommend

1. **Trade no real money on any of these.**
2. **Leave `paper-v1` alone** until its decision date. Fixing S1's order handling would touch frozen files, so it belongs in
   a new book afterwards. Until then, read S1's target of +0.073R as too high.
3. **Run one test: weekly Ethereum.** Fix the rule and the pass marks in writing first. Use our own prices up to 2026-09-03
   only. Compare it with holding Ethereum and with random timing that is in the market equally often. That last comparison
   is the one that matters, because sitting in cash during a fall can look like skill.
4. **If it fails, stop searching for entry rules for this account.** More combinations on the same candles mostly add more
   chances to be fooled.
5. **Drop the stock ideas.** Keep the 2025+ stock data sealed. E3 with cheaper entries would at best break even.
6. **Correct the records that aren't frozen:** the S9 calculation and findings, and the stock account replay.

**Decisions for the user:** whether to register the Ethereum test; whether to make the corrections in point 6; and, before
2027-03-03, which pass mark applies to the paper book, since the protocol and the code disagree.

## 7. Limits

- The two failure reports were written by one model family. I recalculated the main claims, not every table.
  My S1 and stock checks use their rebuilt signal and trade lists. Run the recorded way, those lists give 1,034 S1 trades
  (one result differs) and exactly the recorded account balances.
- I ran no return test on any new idea. The two completed checks only counted events and funding.
- X posts were read through search results. x.com refuses automated page reading, and no mirror site was used.
- Scripts, raw search results and cut lists are in `results/research-2026-12-29/`, which git ignores.
