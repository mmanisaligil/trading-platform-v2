# Stocks P2: pre-registration

_Written 2026-12-28, before any strategy result existed. Its SHA-256 and time are recorded in
[CHRONICLE](CHRONICLE.md) before the first run. After that, this file doesn't change: corrections go in a dated
"Amendments" section at the end, and results go in `STOCKS-P2-FINDINGS.md`._

**Question.** Does any of three simple intraday entries make money on this universe, after real costs, beyond what
random entries with the same exits would make?

**What this can't settle.** The universe is today's popular names (`src/stocks/universe.js`), so absolute returns are
flattered. A pass here earns a forward paper test and nothing more. Real money is the user's decision.

## 1. Data

- Alpaca SIP 5-minute bars, regular hours only, split-adjusted (`npm run equity:history`), universe us-eq-v1.
- **Research sample:** 2016-01-04 to 2024-12-31. **Holdout:** 2025-01-01 to 2026-12-24.
- The holdout is opened only for a candidate that passes every test in section 6. Otherwise nobody looks at it, so it
  stays usable for the next idea.
- If a ticker has a gap of more than 30 days, only the bars after its last such gap are used (reused tickers).
- A ticker-day counts only if its 14 previous sessions exist and at least 90% of its own bars up to the signal exist.

## 2. Definitions

- **ATR:** the mean true range of the 14 previous regular sessions. Today is never in it.
- **Relative volume:** volume from the open to a given time, divided by its mean over the same window on the 14
  previous sessions.
- **VWAP:** from the open, using each bar's (high + low + close) / 3.
- A signal is read at the **close of a 5-minute bar**. Entry is the **next bar's open**.
- Times below are New York time on a full day. On early-close days "minutes before the close" still applies.

## 3. Shared trade rules

| | rule |
|---|---|
| Sides | Long and short, mirror images. Both are always reported. |
| Trades | At most one per ticker, day and candidate. The day's first signal is the only one: if it is vetoed, there is no trade. |
| Targets | TP1 at 1R for 50%, TP2 at 2R for the rest. The stop moves to entry after TP1. These are the Order Ticket's defaults. |
| R | The distance from the signal bar's close to the stop. Levels and the size of 1R don't move after the fill. |
| Exit | Whatever is open leaves at the open of the last 5-minute bar. Nothing is held overnight. |
| Same bar | If a bar touches both the stop and a target, the stop counts. |
| Gap past a stop | Filled at the bar's open, not at the stop. |

**Costs.** Taker 0.05%, maker 0.02%. Targets pay maker; entry, stop and the forced exit pay taker plus slippage.
Slippage per market fill is **3 bp**. If the median half-spread measured by `npm run equity:spread` is above 2 bp, it is
that median plus 1 bp, rounded up to 0.5 bp. The number is fixed in the run log before the first run. A trade open across
16:00 UTC also pays **1 bp** of funding on either side, whatever its direction (the measured mean is 0.5 bp).

**Shared vetoes**

- **Too tight for costs:** the stop is closer than 4 times the round-trip cost of a losing trade. With 3 bp slippage
  that is 64 bp. Below it, costs take more than a quarter of the risk.
- **Too wide:** the stop is further than 1.0 ATR. Intraday price rarely covers 2R from there.

## 4. Candidates

One main version each. The numbers are round values from the public literature or from the plan, not fitted.

### E1: opening-range breakout

- The opening range is the first **15 minutes**.
- **Signal:** the first bar to close above the range high (long) or below its low (short), up to 120 minutes after the open.
- **Veto:** relative volume of the first 15 minutes below **1.5**.
- **Stop:** the other side of the opening range.

### E2: relative-strength pullback

- **Leader:** the ticker's move since the open, minus SPY's, is at least **0.5 ATR** (long) or at most −0.5 ATR (short).
  ATR is taken as a share of the previous close. SPY itself is never traded here.
- **Signal:** from 60 minutes after the open to 120 minutes before the close, the first bar whose low reaches VWAP or
  below and which closes above both VWAP and its own open. Shorts are mirrored.
- **Veto:** relative volume since the open below **1.0**.
- **Stop:** the lowest low of the last 6 bars, less 0.05 ATR (shorts mirrored).

### E3: gap continuation

- **Gap:** the open against the previous close, at least **0.5 ATR** either way. Up is long, down is short.
- **Signal:** the bar that closes 30 minutes after the open, if its close is beyond the open in the gap's direction.
- **Vetoes:** more than half the gap was given back at any point in the first 30 minutes; relative volume of those 30
  minutes below **1.5**.
- **Stop:** the extreme of the first 30 minutes against the trade.

### Variants

Two per candidate, to see whether the main version sits on a lucky spot. They **can't pass**, and they count as trials.

| | variant a | variant b |
|---|---|---|
| E1 | 5-minute range | 30-minute range |
| E2 | leader at 0.25 ATR | leader at 1.0 ATR |
| E3 | gap of 0.25 ATR | gap of 1.0 ATR |

## 5. Controls

- **Random-entry null.** Each real trade is matched with one on the same ticker, in the same direction, at the same time
  of day, with the same stop distance in ATR, on a random other session within 60 sessions either side that passes the
  shared vetoes. All trades of one day move to the same random session where possible, so the null keeps the way trades
  bunch together. Exits and costs are identical. 500 repeats give the null distribution of mean R. This removes drift, time of day, geometry and cost,
  and leaves the signal.
- **Clusters.** Trades on one day move together. Intervals come from resampling whole days, never single trades.
- **Trials.** 49 are charged: about 40 configurations from the crypto search and the 9 here. The spread of trial Sharpes is
  the larger of the spread across the 9 and what pure chance gives, 1/√days.
- **Account.** The 5-slot, $50 account is replayed in time order at $30 a position. When signals compete for the last
  slot, the higher relative volume wins. Step rounding is ignored, because old split-adjusted prices would distort it.

## 6. What counts as a pass

A main version passes on the research sample only if **all** of these hold:

1. Mean net R is above zero and the lower end of its 95% day-clustered interval is above zero.
2. It beats the random-entry null with p below 0.0167 (0.05 over three candidates).
3. The deflated Sharpe ratio on daily mean R, charged for 49 trials, is at least 0.95.
4. Mean net R is positive in at least 6 of the 9 calendar years.
5. Mean net R stays above zero with all costs 1.5 times higher.
6. The 5-slot account ends above its start.

A candidate that passes is then run **once** on the holdout. It is confirmed if mean net R is above zero and it beats the
null with p below 0.05.

**If nothing passes,** that is the result. Nothing is retuned on this sample, the holdout stays closed, and the next
idea needs its own spec.

## 7. Also reported, not decided on

- Long and short separately, by calendar year, exit types, and what each veto removed.
- The six crypto-linked names (BNC, MSTR, CRCL, COIN, BMNR, HOOD) apart from the rest. The measured funding tail is
  theirs, so this informs the open funding-veto question without answering it.

## Amendments

None.
