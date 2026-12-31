# Roadmap

**Proposed on 2026-12-31, waiting for the user's approval. Nothing in it has started.** It follows the user's review of the same day and
replaces the [old roadmap](archive/ROADMAP-2026-12-31.md). An item here is a plan, not a decision; decisions are in [DECISIONS.md](DECISIONS.md).

**The problem it solves** (the user's words): turning patterns into "a sufficiently large, persistent, executable financial advantage". The
platform finds patterns. What it can't do yet is say whether a pattern can be turned into money.

A bp is a hundredth of a percent. "±" is one standard error.

## 1. What we know before we start

### Patterns that are real before costs

From the 35 locked tests and E1 to E3. "Recent" is 2024 to August 2026 for crypto. This is a list of known results, not a new test.

| Pattern | Gain before costs | Recent | Cost of trading it | What stops it |
|---|---:|---:|---:|---|
| T19: a big hourly move leaves the 24-hour change | 58.8 ± 8 | 19.9 ± 10 | 16 | It shrank to a third |
| T20: the same from 5% on, picked by a model | 29.0 ± 4 | 11.3 ± 4 | 18 | It shrank; the model didn't help |
| T33: coins before a large funding payment | 38.8 ± 11 | not opened | 21 | Costs, and the wrong instrument: the gap closed, the coin didn't rise |
| T1c: stock shock, boosted trees | 13.4 ± 5 | not opened | 16 | Costs |
| E3: stock gap continues | 11.4 ± 4 | not opened | 15 | Costs |
| T13: stocks ranked at 10:00 | 3.2 ± 1.5 | not opened | 10 | Too small at any fee |
| T29: resting orders 10% below, a day on the whole account | 13.0 ± 3 | 7.5 ± 3 | 0.6 | Almost gone since 2025 |

**Even with no costs at all, E1 (5.7 ± 2.0) is doubtful and E2 (0.2 ± 2.3) has nothing.** Against random entries with the same stops, neither
was better.

### Are Binance's costs low?

The fee looks low, but it is paid twice, on the whole position, and the patterns are small.

| Market order in and out, regular user | Fees | Spread and slippage | Together |
|---|---:|---:|---:|
| Bitcoin or Ether contract | 10 | about 0.5 | about 10.5 bp |
| A busy smaller coin | 10 | 4 to 8 | 14 to 18 bp |
| Stock contract, as our tests charged it | 10 | 6 | 16 bp |
| Stock contract, reported fees since 2026-12-30 | 8 (7.2 with BNB) | about 2 | **about 10 bp (9)** |

- **Reported, not confirmed:** since 30 December Binance charges nothing for resting orders on stock contracts and 0.04% for market orders,
  "until further notice". The source is a news site; Binance's own notice wasn't found. The account's fee page settles it.
- **With those fees and the spread we measured, E3 would go from −3.8 to about +2 ± 4 bp.** Not provable: it trades about 210 times a year,
  so the two sealed years would have an error of about 9 bp. E1 stays at about −4, E2 at −9.
- **Our crypto simulator charged 0.04% for market orders, the regular rate is 0.05%.** S1 to S10 were flattered by up to 2 bp a trade.
- $30 positions change nothing here: costs are a share of the position, so they are the same percentage at any small size.

### How long must a trade last?

Average size of a move from 2024 to August 2026, and how often the direction must be right just to pay for a market order in and out,
if wins and losses are equally large:

| Span | Ether moves | Right at least | Typical busy coin moves | Right at least |
|---|---:|---:|---:|---:|
| 5 minutes | 13 bp | 90% | | |
| 15 minutes | 23 bp | 73% | | |
| 1 hour | 45 bp | 62% | 78 bp | 59% |
| 4 hours | 93 bp | 56% | 155 bp | 54.5% |
| 1 day | 245 bp | 52% | 396 bp | 52% |
| 1 week | 706 bp | 51% | 1,108 bp | 51% |

**So 10 seconds, 1 minute and 15 minutes are out for market orders.** Order flow has to forecast hours, not seconds. Short spans stay useful for
choosing the moment of an entry.

### What is left to test on

- **The old years are used up for price patterns.** 35 locks and hundreds of side looks went over 2020 to August 2026. A new formula on the same candles is worth little.
- **New kinds of data are worth more,** because no test has seen them. Clean new months are few: crypto from 2026-09-04, stocks from 2025-01-01, both sealed.
- **Conditions cost events.** A pattern right 57% of the time needs about 320 separate events to be seen once, and about 800 to survive a search. Three conditions, each
  true a third of the time, leave one event in 27.

## 2. How we work from now on

1. **Two questions, in this order.** First: is the pattern real before costs? Then: can it be turned into money? The first question ignores costs, as the user asked. No pattern is
   called a strategy before the second.
2. **Forecast the trade, not the direction.** Every model predicts the result of a complete trade after costs: gain, loss, target before stop, time held and, for
   resting orders, the chance of being filled and the result **if** filled.
3. **Start from who must trade.** A theory names who is trading, why they must, why they accept a bad price, and what risk we are paid for. No answer, no test.
4. **One measurement per kind of information.** RSI, MACD and moving averages count as one. At most eight inputs in a model, from at least three families.
5. **A simple model comes first.** Trees must beat a straight-line model in the first period, or they are dropped.
6. **A fixed budget.** Three theories in the first round, one lock each. Every look at outcomes is written down and counted. Lab rules stay: lock, first period, second period, both, attack, sealed data only by the
   user's decision.
7. **Failed stays failed.** No variant of T19, T20, T29, T32, T33 or E1 to E3 on years they have seen.

## 3. The stages

Each stage ends at a gate. A missed gate stops that line of work.

### Stage 0: finish the move to Rust (running)

Live stock data and calculations; downloads and lab commands; the base of a paper book. Then Node is needed only to build and test the screens.
Details: [RUST-TAURI-PLAN](RUST-TAURI-PLAN.md).

### Stage 1: a measuring instrument we can trust

The review calls execution a major weakness, and it is right. This comes before any new theory.

| Step | What | Done when |
|---|---|---|
| 1.1 Costs | One cost table by venue, contract, date and order type; the account's real fees | Every test reads costs from it; old results shown again with it, marked as a side calculation |
| 1.2 Trades | One new trade simulator in Rust for lab and paper book: margin, slots, funding, partial fills. It leaves out the known faults of the old ones (S1 orders that knew later fills, stock account without margin check) | It gives hand-worked examples exactly, and a planted fault is caught |
| 1.3 Fills | A fill model from Binance's record of every trade: chance of a fill, and the result after it, by distance and wait | It predicts fills and losses after fills on months it hasn't seen |
| 1.4 Three price sources for stocks | How often SIP, IEX and Binance lead to a different decision for the E3, relative-volume and VWAP rules | A table of decisions that differ. It must read 2026, which is sealed, so it compares **decisions only, never results** |
| 1.5 Recorder | A small Rust program that stores what Binance doesn't archive: liquidations, best prices and depth, for about 20 coins and the busiest stock contracts | It runs a week without a gap it doesn't report |

**Gate 1:** costs and fills predicted for a week of recorded data are within 20% of what the recorded prices show.

The recorder should start early: its data is new by nature, and lost days don't come back.

### Stage 2: is the pattern real before costs? (crypto first)

Crypto comes first because its order-flow history is free and long enough. Stock contracts exist only since January 2026.

| Data | Since | Use |
|---|---|---|
| Buying and selling at market, spot and futures | 2020, already here by the hour | First round |
| Open interest and long/short ratios, every 5 minutes | Bitcoin September 2020, the other coins checked December 2021 | First round |
| Every single trade | 2020 | Fill model |
| Depth of the order book in steps | 2023 | One training year only: support, not a theory of its own |
| Liquidations | No archive | Recorder |

**The first three theories,** in this order:

1. **Who moved the price?** The user's candle A against candle B. A move carried by spot buying with rising open interest should last; one made by futures
   positions being closed should fade. Who must trade: holders of leveraged positions. Span: 4 hours to 3 days, the 50 busiest coins.
2. **Forced selling, seen directly.** T29 bought every deep fall, and only falls across many coins paid. Open interest shows whether positions were really closed by force.
   Span: 1 to 24 hours. It is close to T29, so before its lock Codex has to agree in writing that it isn't a variant, or it is dropped.
3. **What the market doesn't explain.** The part of a coin's move that Bitcoin and Ether don't account for, together with who bought it. This is also where "Bitcoin first,
   Ether later" is tested, under stated conditions only. Span: 4 hours to 3 days.

**Beside them, a risk forecast.** Changes of market state (calm to wild, rising price with falling open interest) are tested on whether they forecast **volatility and
losses**, not direction. That is much easier to prove, and stage 3 needs it for position size. The old trend filter for S1 stays failed.

**Gate 2, for each theory:** in the first period the gain before costs is at least three times its error, at least twice the cost of trading it, no weaker in the last year than in the
whole, and there are enough separate events. A gain that is real but too small goes on a list with its size, as in section 1, and stops there.

### Stage 3: can it be turned into money?

Only for a theory that passed gate 2. The outputs, each checked against what really happened:

| Output | Used for |
|---|---|
| Result after costs, and how wide it scatters | Trade or not |
| Best and worst point on the way; target before stop | Stop, target, size |
| Chance of a fill, result if filled | Market or resting order |
| Time held, link to open positions, volatility ahead | Size and number of positions |

Then the whole account is replayed: margin, slots, worst moment inside the day, idle cash. The mark is the account's result after all costs against Treasury bills, not the hit rate.

**Gate 3:** passes both periods and both together as locked, survives costs 1.5 times higher and fills one step worse, and an attack by another model.

### Stage 4: a new paper book in Rust

Rules and start date in writing first. At least three months of recorded fills compared with the simulator. **No paper book starts before this,** so the
question of what it should hold (T27, T29 and T32, or S1 and S2) is settled for now: nothing yet.

### Stage 5: real money

The user's decision alone, with its own plan. Nothing in this roadmap leads to it automatically.

## 4. Not now

| Idea | Why |
|---|---|
| New stock models | Costs, three price sources and few trades come first. After 1.1 and 1.4 the user decides whether stocks go on |
| Macro surprises | Needs what markets expected before each release, dated, and we found no free source. T2 and T5 failed without it. ALFRED solves revisions, not expectations |
| Trading T33's gap with two legs | Two contracts, borrowing and four fees against a gap of 12 to 21 bp tied to the payment. Its second period stays closed |
| Slower strategies held for weeks | The best chance on paper against costs, but against the rule "intraday only" for stocks and probably needs another broker. A separate decision |
| Hidden Markov models and similar | Only if the simple risk forecast in stage 2 works and leaves something to improve |
| More chart indicators | They repeat the same price information |

## 5. If nothing passes

If all three theories stop at gate 2, there is no second round of the same kind. We then choose between slower strategies under a new mandate, collecting recorder data for some
months, or ending the search. My own estimate, not a measurement: about one chance in ten that the first round brings something worth a paper book.

## 6. Decisions for the user

1. **Approve this roadmap,** or change it.
2. **The account's real fees:** one look at the fee page in Binance, for crypto and stock contracts.
3. **Where the recorder runs:** on this PC, which must then stay on, or on a server, which needs a separate yes.

## 7. Open from the old roadmap

- Sealed data for T27, T29 and T32 stays closed. Following them on new data: [FORWARD](research/2026-12-31-lab/FORWARD.md).
- `detectAbsorption` never fires on 4h or 1d. The old panel shows some S1 setups that earn too little for their risk.
- Buybacks for holders of fewer than 100 shares, by hand: about seven a year, can't be proven.
- Disk clutter and key files in several places (hygiene audit, findings 14 and 15). `master` is far behind `feat/lab`.
