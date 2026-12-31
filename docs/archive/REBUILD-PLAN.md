# Rebuild plan: theory first, two engines, macro data

**Status: approved by the user on 2026-12-29.** Nothing here has been built or registered yet. The AI
layer in section 8 was approved the same night, with the instruction to keep looping through research, building and testing.
Background: [master report](../research/2026-12-29/MASTER-REPORT.md).

**Set by the user on 2026-12-29:** no trading until a theory is proven; the stock track stays; stocks get their own engine,
separate from crypto; look at inflation and Fed interest rates, not only at each price's own past.

## 1. Erase and restart, or fix?

**Neither. Keep the parts that work, freeze v0.9, and build a new research core beside it.**

- **Erasing would not fix the main problem.** The strategies fail because their signals don't predict, or predict too little.
  With every known bug corrected, they still fail.
- **Patching everything isn't right either.** Every serious fault we found sits in one layer: the code that decides what was
  known when, and what the account could really do. That layer exists several times: `simulator.js`, `equity.js`,
  `carry.js`, `xsection.js` and the paper engine. It should be written once, properly.
- **The two markets are already apart in the code.** Stock code imports nothing from the crypto engine, and the reverse. They
  share only general statistics and data tools.

| Part | Lines now | What happens |
|---|---:|---|
| Statistics and data loading (`tools/lib`), US session model, price adapters | about 1,400 | Keep |
| Price history (1.3 GB) | | Keep |
| Crypto engine and S1–S10 (`src/core`, `src/scenarios`) | about 4,600 | Freeze. The paper book and the panel use them until 2027-03-03, then archive |
| Simulators and account code (`tools/harness`) | about 1,450 | Replace with one new core. The old ones stay for the paper book |
| The panel | about 3,600 | Leave as it is. No new screens until a theory passes |

## 2. What changes in the method

Until now we tested whole strategies: entry, stop, targets and costs at once. When one failed, we couldn't see why. From now
on an idea climbs one step at a time, and stops at the first step it fails.

1. **Reason.** One sentence: who is on the losing side, and why would they keep losing?
2. **Prediction.** Does the information say anything about the next move? No stops, no targets, no account.
3. **Cost.** Is the predicted move clearly larger than the round trip (10–16 bp)?
4. **Strategy.** Only now entries, exits and the $50 account.
5. **Sealed data,** opened once.
6. **Forward paper test.**

A theory counts as proven after step 5. Real money is a separate decision by the user after step 6.

## 3. The new core

New folder `lab/` in this repository.

| Folder | Job |
|---|---|
| `lab/core/` | **Clock:** every value carries the time it became known, and code can't ask for anything later. **Account:** one set of rules for orders, slots, margin, fees and funding. **Test list:** every test tried is recorded, passes and failures |
| `lab/stocks/` | The stock engine: US sessions, gaps, earnings days, index and sector moves, its own costs and ideas |
| `lab/crypto/` | The crypto engine: 24-hour market, funding, Bitcoin's pull on the others, its own costs and ideas |
| `lab/macro/` | Rates, inflation and event dates, read by both engines through the clock |

The two engines may not import each other; an automatic check enforces it. They share the clock and the account rules on
purpose: a fair test means the same thing in both markets, and this is where our bugs were.

**The core must pass these before it sees a real idea:**

- **Change the future.** Alter prices after a given moment: no earlier decision may change. This test would have caught the
  S1, S9 and stock-history faults.
- **Pure noise.** On random prices, no more ideas may pass than chance allows.
- **Planted signal.** Hide a known effect in fake prices: the core must find it, at the right size.
- **Known results.** It must reproduce the corrected S1 (+0.041R or +0.033R) and stock account figures.

## 4. Inflation and Fed rates

**A good idea, with one trap.** Prices and rates often move together at the same moment. That explains a move but doesn't
predict one. Only yesterday's information against tomorrow's move counts.

**What the evidence says**

- **Stocks react to Fed and economic news within half an hour. Bitcoin mostly didn't in 2017–2022**
  ([New York Fed](https://www.newyorkfed.org/research/staff_reports/sr1052.html)). Newer studies report that Bitcoin and
  Ethereum now fall on surprise rate rises; I have only seen summaries of those. This supports separate engines.
- **Forecasting stocks with macro data is hard.** A [2024 review](https://academic.oup.com/rfs/article/37/11/3490/7749383) of
  dozens of predictors found that many stop working on new data. The Treasury-bill rate held up better than most.
- **The known rise before Fed meetings** may have faded after 2015. Studies disagree.

**Three uses, most promising first**

1. **Separate the market's move from the stock's own move.** Remove the part explained by the index and by rates, then study
   what is left. This gives thousands of observations.
2. **Know when not to trade.** Prices jump around Fed, inflation and jobs releases. That is far easier to predict than
   direction.
3. **Direction from rates.** The most tempting use, and the least data.

**How small an effect can our data show?** Computed from price volatility only. "Strict" allows for about 25 ideas tried.

| Test | Observations | Smallest average move we could detect (lenient / strict) |
|---|---:|---|
| S&P 500 fund on Fed days, 2016–2024 | 72 | 0.33% / 0.50% |
| S&P 500 fund, monthly | 107 | 1.0% / 1.5% a month |
| Bitcoin on Fed days | 56 | 1.1% / 1.6% |
| Ethereum, weekly | 353 | 1.5% / 2.2% a week |

Fed meetings and inflation reports are too few for small effects, and crypto has seen only about two interest-rate cycles.
For stocks there is a way out: the Nasdaq index is free from 1971 and the 2-year Treasury yield from 1976, so slow macro
ideas can be tested on 40 years that we have never touched.

**Data, all free**

| Data | Source | Watch out for |
|---|---|---|
| 2-year and 10-year yields, inflation-adjusted yield, dollar index, Nasdaq index | FRED | A day's yield is published later, so it counts as known the next day |
| Inflation and jobs figures | ALFRED | Figures are revised. We must use the first published value |
| Surprise in Fed decisions | [San Francisco Fed](https://www.frbsf.org/research-and-insights/data-and-indicators/us-monetary-policy-event-study-database/) | Fed events only |

We have no free source for what analysts expected before each inflation report. The move in yields after the release can stand
in for the surprise.

## 5. First round: six theories, no more

Fixing the number in advance keeps luck out. The exact rules and pass marks are written and locked before any run.

| | Theory | Why it might work |
|---|---|---|
| **Stocks 1** | After removing the index and rate move, a stock's own large move partly reverses, or continues, the next day | Buyers and sellers in a hurry move single names too far. Most data of the six |
| **Stocks 2** | After a Fed, inflation or jobs release, the first reaction continues until the close | Slow investors adjust later. Fits the intraday rule |
| **Stocks 3** | A fall or rise in the 2-year yield over the past month predicts the index over the next week | Changes in borrowing cost take time to work through |
| **Crypto 1** | Bitcoin and Ethereum follow a large US stock-market move with a delay | Different investors and opening hours |
| **Crypto 2** | The first reaction to a Fed, inflation or jobs release continues for 24 hours | As Stocks 2, in a market that never closes |
| **Crypto 3** | Weekly Ethereum trend works better when rates and the dollar are falling | Money is easier. The macro version of the Ethereum idea |

**Crypto 3 replaces the separate Ethereum test** in the master report. With our data it can only show an average effect above
1.5% a week, so it will probably end as "not proven".

**Periods**

| | Look for the effect | Confirm it | Sealed |
|---|---|---|---|
| Stocks 1 and 2 | 2016–2021 | 2022–2024 | 2025 onwards |
| Stocks 3 | 1976–2015 | 2016–2024 | 2025 onwards |
| Crypto | 2019–2023 | 2024 to 2026-09-03 | from 2026-09-04, after the paper decision |

Our earlier price tests used parts of these periods, so only the sealed data is a truly fresh exam.

**If none of the six passes,** we stop and say so. Free price and macro data would then not be enough for an account of this
kind, and the next choice is better data or a different goal, not a seventh idea.

## 6. Order of work

| Step | Work | Finished when |
|---|---|---|
| **0. Close v0.9** | Save the current state, correct the S9 and stock account records, leave the paper book running | Records match the corrected numbers |
| **1. Core** | Clock, account and test list | The four checks in section 3 pass |
| **2. Data** | Macro store with publication times; event calendar | A spot check of 20 dates matches the official sources |
| **3. Stocks and crypto, side by side** | Lock the six theories, then run steps 1–3 of the method in each engine | Each theory has a written pass or fail |
| **4. Survivors only** | Strategy, account and sealed data | One verdict per theory |
| **5. Paper test** | A new book per engine | Its own agreed number of trades |

The unfinished frontend branch waits. It doesn't help to prove a theory.

## 7. Needed from the user

- **Approval of this plan**, including the limit of six theories.
- **A free FRED key** for step 2. *Done 2026-12-29:* it is in `C:\MM\trading-platform\.env`, and the platform reads it.
- **Later, only if it matters:** Stocks 1 and 3 look at moves that last overnight. Studying them breaks no rule. Trading them
  would need a change to "flat before the close".

## 8. AI layer (approved 2026-12-29)

Evidence and reasons: [AI report](../research/2026-12-29-ai/AI-REPORT.md). It fits into the steps above and delays none of them.

| Step | Addition |
|---|---|
| **1. Core** | `lab/ai/`: one script that sends a prepared packet to headless Codex and saves input, output, model and time. The clock refuses an LLM forecast for any date before the model's cutoff |
| **3. Theories** | Codex reviews each locked test before it runs. Inside Stocks 1, a small local model must beat a simple regression on the same data. This is recorded as an extra test |
| **4. Survivors** | Codex attacks each result that passed. A volatility forecast is added for risk |

An LLM never forecasts direction, picks the regime, sizes a position or approves a trade.
