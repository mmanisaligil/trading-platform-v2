# Roadmap

**Proposed on 2026-12-31, waiting for the user's approval. Nothing new in it has started.** It follows the user's review of the same day and
replaces the [old roadmap](archive/ROADMAP-2026-12-31.md). An item here is a plan, not a decision; decisions are in [DECISIONS.md](DECISIONS.md).
Codex attacked the first draft; [its review](research/2026-12-31-roadmap/codex-review.md) made the plan smaller.

**The problem it solves** (the user's words): turning patterns into "a sufficiently large, persistent, executable financial advantage".

A bp is a hundredth of a percent. "±" is one standard error.

## 1. What we know before we start

### Patterns that look real before costs

Known results of the locked tests and of E3, not a new test. "Recent" is 2024 to August 2026.

| Pattern | Gain before costs | Recent | Cost | What stops it |
|---|---:|---:|---:|---|
| T19: a big hourly move leaves the 24-hour change | 58.8 ± 8 | 19.9 ± 10 | 16 | It shrank to a third |
| T20: the same from 5% on, picked by a model | 29.0 ± 4 | 11.3 ± 4 | 18 | It shrank; the model didn't help |
| T33: coins before a large funding payment | 38.8 ± 11 | not opened | 21 | Costs, and the wrong instrument: the gap to the coin closed, the coin itself didn't reliably rise |
| T1c: stock shock, boosted trees | 11.1, corrected from 13.4 ± 5 | not opened | 16 | Costs |
| E3: stock gap continues | 11.4 ± 4 | not opened | 15 | Costs |
| T29: resting orders 10% below, a day on the whole account | 13.0 ± 3 | 7.5 ± 3 | 0.5 to 0.7 | Almost gone since 2025 |

**Even with no costs at all,** E2 has nothing (0.2 ± 2.3) and E1 is doubtful (5.7 ± 2.0): neither clearly beat random entries with the same stops.

### Are Binance's costs low?

The fee looks low, but it is paid twice, on the whole position, and the patterns are just as small.

| Market order in and out, regular user | Fees | Spread and slippage | Together |
|---|---:|---:|---:|
| Bitcoin or Ether contract | 10 | about 0.5 | about 10.5 bp |
| A busy smaller coin | 10 | 4 to 8 | 14 to 18 bp |
| Stock contract, as our tests charged it | 10 | 6 | 16 bp |
| Stock contract, reported fees since 2026-12-30 | 8 (7.2 with BNB) | about 2 | about 10 bp (9) |

- **Reported, not confirmed:** nothing for resting orders on stock contracts and 0.04% for market orders, "until further notice". The source is a news site; Binance's own
  notice wasn't found.
- **With those fees E3 would go from −3.8 to about +2 ± 4 bp.** That is a sum on paper, with a spread measured on one afternoon and not at the open. It can't be proven: at about 210
  trades a year, even the two sealed years have an error of about 9 bp.
- **Our crypto simulator charges 0.04% for market orders; the regular rate is 0.05%.** S1 to S10 were flattered by up to 2 bp a trade.

### How long must a trade last?

Average move from 2024 to August 2026 ([script](research/2026-12-31-roadmap/move-sizes.mjs)), and how often the direction must be right just to pay for market orders, if wins and
losses are equally large:

| Span | Ether moves | Right at least | Typical busy coin moves | Right at least |
|---|---:|---:|---:|---:|
| 5 minutes | 13 bp | 90% | | |
| 15 minutes | 23 bp | 73% | | |
| 1 hour | 45 bp | 62% | 78 bp | 59% |
| 4 hours | 93 bp | 56% | 155 bp | 54.5% |
| 1 day | 245 bp | 52% | 396 bp | 52% |

Rare events with much larger moves can still pay within an hour. As a general forecast, seconds and minutes are out for us: order flow has to forecast hours.

### What is left to test on

- **The old years are used up for price patterns:** 35 locks and hundreds of side looks. New kinds of data help, but the price outcomes behind them have been seen, so a pass there is a
  reason to look at new months, not proof.
- **Clean months:** crypto from 2026-09-04, stocks from 2025-01-01, both sealed.
- **Conditions cost events, and coins move together.** Three conditions, each true a third of the time, leave one event in 27. For 50 coins over 2022 and 2023, one-day trades, Codex estimates that this
  leaves as little as 90 independent events. Proving a 57% hit rate at three standard errors takes about 460 to 750.

## 2. How we work from now on

1. **Two questions, in this order.** Is the pattern real before costs? Then: can it be turned into money? Nothing is called a strategy before the second.
2. **Forecast the trade, not the direction:** the result of a complete trade, with its size, its scatter and, for resting orders, the chance of a fill and the result **if** filled.
3. **Start from who must trade,** why they accept a bad price, and what risk we are paid for.
4. **One measurement per kind of information.** RSI, MACD and moving averages count as one.
5. **Compare with equals.** New information counts only for what it adds beyond the size of the move, volatility and the market.
6. **One theory at a time, one lock.** Every look at outcomes is written down and counted.
7. **Failed stays failed.** No variant of T19, T20, T29, T32, T33 or E1 to E3 on years they have seen.

## 3. The stages

Each stage ends at a gate. A missed gate stops the work after it.

### Stage 0: finish the move to Rust (running)

Live stock data and calculations; downloads and lab commands; the base of a paper book. Then Node is needed only to build and test the screens
([plan](RUST-TAURI-PLAN.md)).

### Stage 1: start recording, and fix the costs

| Step | What | Done when |
|---|---|---|
| 1.1 Recorder | A small Rust program that stores what Binance doesn't archive: liquidations and best prices, for about 20 coins and the busiest stock contracts | It runs a week and reports every gap |
| 1.2 Costs | One table by venue, contract, date and order type, with the account's real fees | Every new test takes its costs from there |

The recorder comes first: lost days don't come back. It runs beside everything else.

### Stage 2: one experiment, before costs

**Who moved the price?** After an equally large move of a coin that Bitcoin and Ether don't explain:

- if spot buyers **and** futures buyers pushed it, it should go on,
- if futures pushed it and spot did not, it should come back.

Rising or falling open interest says whether new positions were opened or old ones closed. Whoever holds a leveraged position can be forced out of it; a spot buyer can't. This joins three points of the review: order
flow, what the market doesn't explain, and conditions instead of averages. It uses all events with one graded measurement, not a chain of filters.

| | |
|---|---|
| Data | Spot and futures market buying by the hour (here); open interest every 5 minutes (free; Bitcoin from September 2020, the other coins checked from December 2021) |
| Coins, span | The 50 busiest; one holding time, planned at 4 hours |
| Compared with | The same moves without knowing who bought, matched by size, volatility and market |
| Model | A straight line first. Trees only if they beat it in the first period |
| Near relatives that failed | T11 and T20 used market buying. Round 22 tried steady one-sided flow, absorption and late reactions. None had spot against futures together with open interest |

**Before the lock,** without looking at any result: count the events, measure how much they cluster, and work out the smallest gain we could prove. If that is more than a
plausible gain, the experiment is not run.

**Gate 2, first period:** the gain before costs is at least three standard errors (clustered by time) and at least 2.5 times the cost, because we expect to keep about 40% of it. The last year is
positive and not clearly weaker than the rest.

### Stage 3: can it be turned into money? (only after gate 2)

The user's review calls execution a major weakness, and that is right. It is built here, for a pattern worth it.

- **A new trade simulator in Rust** for lab and paper book: margin, slots, funding, partial fills, without the known faults of the old ones.
- **A fill model** from Binance's record of every trade: chance of a fill, and the result after it. A resting order counts as filled only if the price trades through it. Our place in the queue can't be known from
  recorded data, only from real orders.
- **Forecasts for each trade:** result after costs, best and worst point, target before stop, time held, link to open positions, volatility ahead.
- **The whole account replayed,** including its worst moment inside the day.

**Gate 3:** passes the second period and both together as locked; survives 1.5 times the costs, and orders filled only when the price goes 5 bp past them; the account earns at least 10% a year more than Treasury bills with a
worst fall under 25%; and it survives an attack by another model. The 10% and 25% are my proposal; the user sets them.

### Stage 4: proof on new months, then a paper book in Rust

Rules, start date, smallest useful gain and an end date are written before the first trade. How long it takes depends on how steady the gain is:

| Yearly gain divided by its yearly scatter | Time for a clear answer |
|---|---|
| 1.5 | about 2.8 years |
| 2 | about 1.6 years |
| 3 | about 8 months |

The sealed crypto months can shorten this; opening them is the user's decision. **No paper book starts before this stage,** so what it should hold (T27, T29 and T32, or S1 and S2) is settled for now: nothing yet.

### Stage 5: real money

The user's decision alone, with its own plan.

## 4. Not now

| Idea | Why |
|---|---|
| "Forced selling, seen directly" | Codex calls it T29 with a filter, and I agree. Buying at the market after such falls lost 20 bp a fill since 2025. The recorder's liquidations may allow an honest new test later |
| Bitcoin first, Ether later | Too short-lived for market orders as a general rule. It is only used as the market part in stage 2 |
| Market states | First as a forecast of volatility for position size, in stage 3. The old trend filter for S1 stays failed |
| Stocks: how often SIP, IEX and Binance lead to different decisions | Right question, but it must read 2026, which is sealed. It comes before any new stock test, comparing decisions and never results |
| Macro surprises | Needs what markets expected before each release; we have no free, dated source. ALFRED solves revisions, not expectations |
| T33's gap traded with two legs | Four fees and borrowing, against 12 to 21 bp tied to the payment. Its second period stays closed |
| Slower strategies held for weeks | Best chance against costs, but against "intraday only" for stocks. A separate decision |
| More chart indicators | They repeat the same price information |

## 5. If the experiment fails

There is no second one of the same kind on the same years. We then choose between slower strategies under a new mandate, waiting for some months of recorder data, or ending the search. My own estimate, not
a measurement: about one chance in ten that this experiment leads to a paper book.

## 6. Decisions for the user

1. **Approve this roadmap,** or change it.
2. **The account's real fees:** one look at the fee page in Binance, for crypto and stock contracts.
3. **Where the recorder runs:** on this PC, which must then stay on, or on a server, which needs a separate yes.

## 7. Open from the old roadmap

- Sealed data for T27, T29 and T32 stays closed. Following them on new data: [FORWARD](research/2026-12-31-lab/FORWARD.md).
- `detectAbsorption` never fires on 4h or 1d. The panel shows some S1 setups that earn too little for their risk.
- Buybacks for holders of fewer than 100 shares, by hand: about seven a year, can't be proven.
- Disk clutter and key files in several places (hygiene audit, findings 14 and 15). `master` is far behind `feat/lab`.
