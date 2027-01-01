# Roadmap

**Approved by the user on 2026-12-31 (second version). Stage 1 is being built;** the shared design is in [MAP-DESIGN](MAP-DESIGN.md). The first version of the same day held one experiment; the user found it too
narrow. This one takes up every point of the user's review; [section 9](#9-every-point-of-the-review-and-where-it-is) shows where, and names the few it answers differently. Codex attacked it too ([its review](research/2026-12-31-roadmap/codex-review-2.md)). It replaces the [old roadmap](archive/ROADMAP-2026-12-31.md).
An item here is a plan, not a decision; decisions are in [DECISIONS.md](DECISIONS.md).

**The problem it solves** (the user's words): turning patterns into "a sufficiently large, persistent, executable financial advantage".

A bp is a hundredth of a percent. "±" is one standard error.

## 1. The plan on one page

| Stage | What | Costs counted? |
|---|---|---|
| **0. Rust** | Finish the move | – |
| **1. Foundation** | One time-stamped table of facts, one set of trade outcomes, one table of costs, a recorder for what nobody archives | – |
| **2. The map** | One look back at our old rules without costs, then nine studies over the six information families, on the same moments and the same outcomes | **No,** as the user asked |
| **3. The trade engine** | Forecast the result of a whole trade, the chance of a fill and the loss after a fill; replay the whole account | Yes |
| **4. Proof** | Second period, then months nobody has seen, then a paper book in Rust | Yes |
| **5. Real money** | The user's decision alone | Yes |
| **Separate** | Slower strategies, as their own mandate, only if the user wants one | Yes |

What changed against the first version: seconds and minutes are studied, not ruled out; conditions, lead and lag, regime transitions, residuals, macro surprises and forced trading each get a study; the
comparison of SIP, IEX and Binance starts now; and a finding that is too small to trade alone can still count, as an input, for timing or for position size.

## 2. What we know before we start

### Patterns that look real before costs

Known results of the locked tests and of E3, not a new test. "Recent" is 2024 to August 2026.

| Pattern | Gain before costs | Recent | Cost | What stops it |
|---|---:|---:|---:|---|
| T19: a big hourly move leaves the 24-hour change | 58.8 ± 8 | 19.9 ± 10 | 16 | It shrank to a third |
| T20: the same from 5% on, picked by a model | 29.0 ± 4 | 11.3 ± 4 | 18 | It shrank; the model didn't bring it back |
| T33: coins before a large funding payment | 38.8 ± 11 | not opened | 21 | Costs, and the wrong instrument: the gap to the coin closed, the coin itself didn't reliably rise |
| T1c: stock shock, boosted trees | 11.1, corrected from 13.4 ± 5 | not opened | 16 | Costs |
| E3: stock gap continues | 11.4 ± 6 | not opened | 15 | Costs |
| T29: resting orders 10% below, a day on the whole account | 13.0 ± 3 | 7.5 ± 3 | 0.5 to 0.7 | Almost gone since 2025 |

E1 earned 5.7 ± 3.6 and E2 0.2 ± 3.1 before costs (errors by day; an earlier version of this page counted them by trade and had them too small). None of the three is clearly above zero: [study 0](research/map/0-stocks.md).

### Are Binance's costs low?

The fee looks low, but it is paid twice, on the whole position, and the patterns are just as small.

| Market order in and out, regular user | Fees | Spread and slippage | Together |
|---|---:|---:|---:|
| Bitcoin or Ether contract | 10 | about 0.5 | about 10.5 bp |
| A busy smaller coin | 10 | 4 to 8 | 14 to 18 bp |
| Stock contract, as our tests charged it | 10 | 6 | 16 bp |
| Stock contract, reported fees since 2026-12-30 | 8 (7.2 with BNB) | about 2 | about 10 bp (9) |

- **Reported, not confirmed:** nothing for resting orders on stock contracts and 0.04% for market orders, "until further notice". The source is a news site; Binance's own notice wasn't found.
- With those fees E3 would go from −3.8 to about +2 ± 4 bp. That is a sum on paper, not a result.
- Our crypto simulator charges 0.04% for market orders; the regular rate is 0.05%. S1 to S10 were flattered by up to 2 bp a trade.

### How large are the moves?

Average move from 2024 to August 2026 ([script](research/2026-12-31-roadmap/move-sizes.mjs)), and how often the direction must be right just to pay for market orders, if wins and losses are equally large:

| Span | Ether moves | Right at least | Typical busy coin moves | Right at least |
|---|---:|---:|---:|---:|
| 5 minutes | 13 bp | 90% | | |
| 15 minutes | 23 bp | 73% | | |
| 1 hour | 45 bp | 62% | 78 bp | 59% |
| 4 hours | 93 bp | 56% | 155 bp | 54.5% |
| 1 day | 245 bp | 52% | 396 bp | 52% |

So a forecast over seconds can hardly be a strategy of its own for us. It can still say **when** to send an order that another reason calls for, and when to pull a resting one. That is why short spans are in the map.

### Data that is really there

Checked on 2026-12-31. Three of my earlier statements were wrong and are corrected here: free liquidation data, dated inflation forecasts and IEX history do exist.

| Data | From | Limits |
|---|---|---|
| Hourly prices and market buying, spot and futures, every coin that traded | 2019 | On disk |
| Bitcoin and Ether spot prices **by the second**, with market buying | 2017 | Free download; futures only as single trades |
| Every single futures trade | 2020 | Large files |
| Open interest and long/short ratios every 5 minutes | 2020-09 for Bitcoin, 2021-12 for the other coins checked | |
| **Order-book depth every 30 seconds,** 1% to 5% around the price | 2023-01 | One year before our second period |
| **Every liquidation Binance reported,** all contracts | 2020 | Tardis gives the first day of each month free: about 80 days. Binance itself reports at most one a second for each contract since 2021, so sizes are too low |
| Best five prices of the book, tick by tick | 2020 | Also only the first day of each month |
| Gap between contract and coin, by the minute | 2020 | |
| Bybit hourly prices and funding; Coinbase by the minute | 2020; 2021 checked | Bybit for private research only |
| US stocks and funds by the minute, all exchanges (SIP) | 2016 | QQQ stands in for the Nasdaq, UUP for the dollar index. Both sleep when crypto doesn't |
| The same from IEX alone | mid-2020 | Between 0.6% and 3% of Nvidia's volume on the three days checked |
| **The Cleveland Fed's inflation forecast, day by day, with the result** | 2013 | 159 months. A model's forecast, not the market's |
| Large traders' Bitcoin positions (CFTC), weekly | 2017-12 | Published three days late |
| What the market expected for jobs, or for the Fed to the hour | – | No free, dated source found. Kalshi can't be reached from this network |

### What the old years can still tell us

Their prices have been looked at in 35 locked tests and hundreds of side looks. New kinds of data are fresh, the price outcomes behind them are not. A finding there is a reason to look at new months, not proof.

## 3. How we work

1. **Two questions, in this order.** Is it real before costs? Then: can it be turned into money? Nothing is called a strategy before the second.
2. **Forecast the trade, not the direction.** Every study is scored on the same set of outcomes (stage 1.2).
3. **What does it add?** New information counts for what it improves beyond a plain base: size of the last move, volatility, the market's move, time of day.
4. **Independent information first.** RSI, MACD, moving averages and stochastics count as one kind. Whether a kind helps is measured by taking the whole kind out of a model and seeing what is lost on later years.
5. **Every question is written down before its answer is looked at,** with measurement, span, coins, expected sign and every model choice. 30 indicators give 142,506 combinations of five; we ask only what is in the register. Its final
   length sets the bar for all of it: with 60 questions the best finding needs p below 0.04%, the second below 0.07%, and so on (Benjamini-Yekutieli, which allows for questions that depend on each other).
6. **A condition must keep enough events.** Before any result: count independent events and work out the smallest effect that could be seen. Too few means the question is reported as "can't be answered", not tried anyway.
7. **Straight line first, trees second.** Nonlinear models get the same inputs as the straight line and count only if they beat it on years they haven't seen.
8. **First ask whether it is fading.** T19 and T20 showed that a model doesn't bring back a mechanism that is dying. Every finding is shown year by year.
9. **Failed stays failed.** No variant of T19, T20, T29, T32, T33, E1 to E3 or the trend filter of S1 is tuned on years they have seen. A study may ask **why** something happened there, and may not change the rule.

**Which years.** For crypto the map uses 2020 to 2023 only. Models learn on 2020 and are scored on 2021, then learn on both and are scored on 2022, and so on; settings are chosen inside the learning years, and trades that overlap the border are left out. Errors are
counted in blocks of 14, 30 and 90 days, because coins move together. 2024 to August 2026 is the second period and stays shut for the map. Stocks: 2016 to 2021, then 2022 to 2024.
Sealed months stay sealed.

## 4. Stage 0: finish the move to Rust

Merged on 2026-12-31. Still open: comparing the stock answers of both languages for five US sessions, and what [NODE-LEFT](NODE-LEFT.md) lists. All new work below is written in Rust.

## 5. Stage 1: the foundation

| Step | What | Done when |
|---|---|---|
| **1.1 One table of facts** | One row for each coin and moment. Every fact carries the time it could be known, so nothing from the future slips in. All studies read this table and no other | The check that moves the future around changes no row |
| **1.2 One set of outcomes** | For each moment, long and short: return, best point, worst point, target before stop, time held, volatility afterwards; and for a resting order: was it filled, and what came after the fill | It gives the same trades as the old simulator where that one is right, and its known faults are written tests |
| **1.3 One table of costs** | By venue, contract, date and order type, with the account's real fees | Every later step takes costs from there |
| **1.4 Recorder** | Liquidations, best prices, depth, for about 20 coins and the busiest stock contracts; stock prices from IEX and Binance side by side, with SIP fetched later the same day | A week without an unreported gap. It runs beside everything else, because lost days don't come back |
| **1.5 Which inputs are the same?** | Sort our existing inputs into kinds of information | A list of kinds, made without looking at any return. Study I and the combined model then take out one kind at a time |

## 6. Stage 2: the map, before costs

Study 0 looks back, nine studies look for something new. Each one ends in the same kind of page: what was asked, how many independent events, what it adds before costs, year by year, and what it could be used for.

### 0. Our old rules without any costs

The question of the review, answered for everything we have: S1 to S10, E1 to E3 and the locked tests. For each one: gain before costs, how much of it is the entry and how much the exit (against random entries with the same stops, also without costs), year by year, and the
**cost at which it breaks even.** These are known years and known rules, so it changes no verdict. S1 to S10 come from their saved results, because their programs are archived. It shows which kinds of pattern had anything in them.

### A. Who leads, who follows

- **Main question:** does Bitcoin's move forecast Ether's, over **10 seconds, 1 minute, 15 minutes, 1 hour, 4 hours, 1 day and 1 week**? All seven, as in the review.
- **Others, as far as the data reach:**

| Leader and follower | Spans |
|---|---|
| Bitcoin → Ether, **and the reverse** | All seven |
| Futures → spot, for both | 10 seconds to 1 hour |
| Bitcoin and Ether → the 20 busiest coins | 1 minute to 1 week |
| Nasdaq (QQQ) → Bitcoin, while the US market is open | 1 minute to 1 hour |
| Coinbase → Binance | 1 minute to 1 hour |

- **What it must beat:** the follower's own last move. Otherwise plain momentum looks like leadership.
- **Watch out for:** a price that is simply old looks like a follower. Only prices that could have been traded after the signal count, with delays of 1, 5 and 30 seconds. Over a week there are only about 200 cases, so expect no answer there.
- **Not asked again:** US stocks before Bitcoin overnight (T4) and Bybit before Binance by the hour (round 22, −51 ± 33 bp).

### B. The same relationship under conditions

The table of the review, measured. **A breakout** is fixed beforehand: Bitcoin closes an hour above its highest price of the last 20 days. Ether is followed for 4 hours and for 1 day. Then step by step: all breakouts; with high volume; with Ether falling against Bitcoin.
From there two branches, as in the review: with rising spot demand, **or** with crowded leveraged longs. For each step: chance that Ether rises, average gain, worst fall, and the number of independent events.

Steps shrink the numbers quickly: three conditions, each true a third of the time, leave one event in 27, and telling 57% from 50% takes about 900 independent events. **The table will therefore describe, not prove.** The proof is sought another way: the same question is asked with all moments and graded measurements, once with a straight line and once with trees that may combine conditions. **That comparison is the
test of nonlinear learning.** It follows Gu, Kelly and Xiu, who found the gain mostly in how momentum, liquidity and volatility work together.

### C. Order flow: candle A against candle B

After an equally large move that the market doesn't explain: if spot **and** futures buyers pushed it, it should go on; if only futures did, it should come back. Both candles of the review are rebuilt in full, with open interest and liquidations, and compared with equally large moves. All ten measurements of the review:

| Measurement | How | Years in the map |
|---|---|---|
| Aggressive buyers against sellers; cumulative volume delta | Market buying by the hour, by the second for Bitcoin and Ether | 2020 to 2023 |
| Spot against futures demand | The same, side by side | 2020 to 2023 |
| Contract's price gap, and its change | By the minute | 2020 to 2023 |
| Open interest, change | Every 5 minutes | 2021-12 to 2023 (Bitcoin from 2020-09) |
| Other exchanges first | Bybit, Coinbase | 2021 to 2023 |
| Depth on both sides, change | Every 30 seconds | 2023 |
| How fast the book refills after a large trade | From depth and single trades | 2023, coarse |
| Order-flow imbalance: orders added, orders taken back and trades, each by itself; and the plain imbalance at the best prices | Tick by tick | 48 free days, 2020 to 2023 |
| Liquidations | Real ones on the 48 free days. For other days an estimate from falling open interest and one-sided trading, **used only if it matches the real ones on those days** | 48 days, 25 of them with open interest for the smaller coins |

**48 days are 3% of the time,** and the first of a month may be a special day. They can check a measurement and show a mechanism, not prove a gain. Large one-sided flow that goes on for hours, and resting orders that absorb it, were tried in round 22 without result; here they count only for what they
add to spot against futures.

Signals that last less than a second are out: we have neither the machine nor the place for them.

### D. Changes of regime

Does the **change** from one state to another say more than the state? The six changes of the review: calm and thin to a burst of volatility; rising price with falling open interest; falling price with rising open interest; wild with
improving liquidity; strong Bitcoin with weak smaller coins; strong stock index with weak members.

- **Each change has a start, an end state and a time limit** (1 day and 1 week), written down first. Two things are measured: how well the chance of the change is forecast, and whether knowing it says more than knowing today's state alone.
- **What it should improve:** forecasts of volatility, how far coins or stocks spread apart, whether moves last, and the risk of a large fall. Not direction.
- **Methods, simplest first:** a plain volatility forecast; detection of break points; hidden Markov and Markov-switching models; probabilities updated by Bayes' rule with each new bar; trees that depend on the state. When a model says 30%, it must happen 30% of the time. A model may use only what was known then, never the smoothed history. Each has to beat the one before it.
- **Use if it works:** position size, and a warning that a model is outside the conditions it learned from.
- The trend filter that failed on S1 stays failed, and no new gate is fitted for it.

### E. What the market doesn't explain (residuals)

Ether's move = Bitcoin's + Nasdaq's + the dollar's share + a rest. The shares are estimated from the past only. Outside US hours only Bitcoin is used. The five questions of the review: does an unusually low rest recover; does it last when spot selling
is strong; does a high rest go with new money (open interest, spot buying); is it different during liquidations; and can the rest be held by itself? The last one is worked out with real hedges: Bitcoin and Nasdaq contracts by their estimated shares, their costs, funding and borrowing, and how much of the market is still left in it. The dollar part can't be hedged by us.

**Stocks,** after study H: the same with sector, size, how strongly a stock follows the market, days around results, trading volume and spread, and how these work together. T13 and T14 already used peers and failed, so only new information counts here.

### F. Macro surprises

- **Inflation:** the Fed's forecast is a model's, so this measures how far the model was surprised, which is not quite how far the **market** was. A free, dated market expectation is still missing; the search for one goes on beside this. Surprise = first published figure (ALFRED) minus the Cleveland Fed's last forecast before it. We keep apart the level, its change, the surprise, positioning before it, the size of the first reaction compared with earlier ones, and how long it lasts.
- **Positioning:** funding, open interest and the contract's gap for crypto; the CFTC's weekly figures. For stocks, its weekly figures on index futures.
- **The limit:** 48 inflation releases in the crypto years and 72 in the stock years. Only an effect of about half to two thirds of the usual scatter can be seen, so there is one pooled question and no splitting into regimes. Jobs and the Fed wait for a source that says what was expected.
- T2 and T5 asked whether the first reaction lasts, and failed. This asks something else: whether the surprise and the reaction fit together.

### G. Who must trade?

For every mechanism the four questions of the review: who trades, why must they, why do they accept a bad price, and what risk are we paid for? And two more: how has it changed over the years, and can our instruments reach it?

| Mechanism | What we already know | What the map asks |
|---|---|---|
| Liquidations | T29 worked and faded. Hours with five or more coins filled gave 77% of its fills before 2025 and 13% since | Were there fewer waves, or did prices fall less far in them? By quarter: number of waves, fills, funding, rebound. Counting only, the rule stays as it is |
| Margin limits | Not measured | Who must sell when margin runs short? Falls after which open interest drops by a lot, against equally large falls where it doesn't |
| Temporary lack of liquidity | Round 24: sudden falls in stocks came back, +37 ± 11 bp at real quotes, too little to survive our 40% rule | Does thin depth before a fall say how much comes back? New data |
| Funding payments | T33 failed. Of the 55 bp by which the gap closed, about 14 belong to the payment, 37 come from extreme gaps without a comparison | **What are those extreme gaps?** And a sum on paper: both sides traded together, with four fees, borrowing and one side failing. Only on 2020 to 2024, which T33 has already used; its second period stays shut |
| Exchange rules | T19 and T20 faded | How they faded: fewer events, smaller ones, or known to more people? Is it still the 24th hour? Then: which other displayed numbers or rules force or attract trades: changes of margin steps, funding limits, listings and delistings. A list first, then at most two questions |
| Index changes, fund mandates | Shares joining the S&P 500: gone since 2011. T27 and T32 not good enough | A list of forced dates with new data (index changes in crypto funds, large fund closings). At most one question. T27 and T32 aren't repeated |
| Option hedging | Round 22: strikes and expiry gave nothing | Deribit's trades show who bought and who sold, so the dealers' position can be estimated. Does volatility grow when they must follow the price? |
| Corporate actions | Rounds 9, 11, 25 and 27: results, buybacks, splits, new shares, lock-ups, takeovers; nothing large enough | **Different from the review:** nothing more on these years. New data would reopen it |

### H. Three price sources for stocks: SIP, IEX, Binance

**Before any new stock model,** as the review asks. How often do they lead to a different decision, and to a different result?

1. **SIP against IEX, August 2020 to 2024. Can start at once.** For each day and share: does E1, E2 or E3 give the same signal? How far apart are relative volume (E3 needs 1.5) and the volume-weighted price (E2 needs it)? Which signals exist only on one side? These rules
   have failed already, so their results on these years may be looked at.
2. **Binance against both, on days the recorder collects from now on.** Which price could really be had at the moment of the signal? Binance's stock contracts exist only since 2026, which is sealed. We compare decisions, missed trades, and the prices at which each could have been entered and left. **What each would have earned** is worked out only if the user allows it for these new days.

**Result:** either one feed may stand in for another, with a measured error, or stock signals have to be computed from the feed that is there live.

### I. Direction against trade result

The strongest recommendation of the review, tested by itself. The same crypto facts, the same moments, the same model; one version learns "will it rise?", the other learns the result of the whole trade. Which one picks trades with more expected value on later years, first before costs, then after them? Both must trade equally often with the same money, and both may say "no trade".
This is about the method. It can't bring T11 back.

### Order

| Wave | Studies | Why |
|---|---|---|
| 1, side by side | 0, A, C, H1 | Most new information; data is there. H comes before any stock model |
| 2, side by side | B, E, G | They use what A and C built |
| 3, side by side | D, F, I | D and I need the common table complete |
| Last | **All together** | One combined model of what survived. Does it beat the best single finding? |

### Gate 2: what counts as found

**Result of 2027-01-01: nine real findings, all timing within a minute, none a trade of its own.** [GATE-2](research/map/GATE-2.md)
**The user's decision of 2027-01-01: wait for new data.** The recorder collects for some months; no new research until then.

**Real,** all of these:

- it clears the bar of the **whole** register (section 3, point 5);
- it adds something beyond the plain base, measured in blocks of time;
- it stays positive whichever year is left out;
- its last year keeps at least half of the average of the years before.

**Useful,** decided only then, with the table of costs beside it:

| Size before costs | What it may become |
|---|---|
| At least 4 times the cost of trading it | A trade of its own. So far about 40% of a gain found this way was left later, so 2.5 times would only break even |
| Smaller, but real | An input to the trade forecast, together with others |
| Real over seconds or minutes only | Timing: when to send, when to pull a resting order |
| Forecasts volatility or risk only | Position size |

If nothing is real, stage 3 isn't built, and we talk about section 8.

## 7. Stages 3 to 5: from finding to money

### Stage 3: the trade engine

Expected value of a trade = chance to win × average win − chance to lose × average loss − costs.
For a resting order = chance of a fill × result **if** filled. What a missed trade costs is seen by comparing three complete answers to the same moment: **market order, resting order, no order.**

| | Forecast | Checked how |
|---|---|---|
| 1 | Expected return | Against what came, on later years |
| 2 | Volatility | The same, against a plain volatility forecast |
| 3 | Best point on the way | A range said to hold 80% of the time must hold 80% of the time |
| 4 | Worst point on the way | The same |
| 5 | Target before stop | When it says 60%, it must happen 60% of the time |
| 6 | How large a loss gets, once it is a loss | Average and worst tenth of the losses |
| 7 | Chance of a fill, and the result after it | From every single trade. An order counts as filled only if the price goes through it. T19 is the measuring stick: resting orders saved 13 bp there and lost 15 |
| 8 | Slippage | Against recorded prices |
| 9 | Time held | Against what came, with trades still open counted properly |
| 10 | Link to open positions | How positions move together, on normal days and on the worst ones |
| 11 | Chance that the regime changes | From study D, checked like number 5 |

- **They are judged together, by the account.** Whole account replayed with margin, slots, funding, partial fills and its worst moment inside the day. A forecast stays only if the account does better with it than without it, on the same moments.
- **Our place in the queue** can't be known from recorded data, only from real orders. So results are shown for optimistic and strict fills, and only the strict one counts.
- **Gate 3:** at most three rules are locked for the second period. Each has to pass it and both periods together as locked (with three more rules on our list, p below 0.42% and 0.13%); survive 1.5 times the costs and fills only when the price goes 5 bp past the order; earn at least 10% a year more than Treasury bills with a worst fall
  under 25%; stay positive without its five best days; and survive an attack by another model. The 10% and 25% are my proposal; the user sets them.

### Stage 4: proof, then a paper book in Rust

Rules, start date, smallest useful gain and an end date are written before the first trade. If the yearly gain is twice its yearly scatter, a clear answer takes 1.6 years for one rule and 2.2 for three; at three times, 8 months and one year. The sealed crypto months can shorten this; opening them is the user's decision (2026-09-04 to 12-31 was opened once for the 24-hour range only).
No paper book starts before this stage.

### Stage 5: real money

The user's decision alone, with its own plan.

## 8. Beside the main line

**Slower strategies are a separate mandate.** Trend, momentum across assets, carry, value, quality, profitability, low risk, managed volatility. They trade rarely, so costs hurt less. The rule for stocks is intraday only, and the review doesn't ask to change it.
What we know: the weekly crypto versions of momentum, low risk and carry failed (T7, T8, T10 to T12, T15), and trend over many markets needs more markets than a small account can hold (round 21). If the user wants this mandate, it starts with one page: which broker, which
instruments, how much money, how long a holding, and what it must beat. It has to compare how often each of the eight trades, how much money it needs and how well they spread risk. **Nothing is tested before that.**

**T29** stays exactly as locked, for a forward study that the user would have to allow separately. Since 2025 about 94% of its profit was funding, and one event would have cost an estimated 51.7% of the account within a day. **T33** keeps its failed verdict and its unopened second period.
How new data for T27, T29 and T32 could be followed: [FORWARD](research/2026-12-31-lab/FORWARD.md).

**If the map finds nothing,** the same years aren't searched a second time. We then choose between slower strategies, waiting for the recorder's months, or ending the search.

**Honest odds.** My estimate for the first version was one chance in ten to reach a paper book. This one looks in more independent places, but at the same prices. I would put it only a little higher. That is a judgement, not a measurement.

**Open from the old roadmap:** `detectAbsorption` never fires on 4h or 1d; the panel shows some S1 setups that earn too little for their risk; buybacks for holders of fewer than 100 shares, by hand, about seven a year; disk clutter and key files in several places (hygiene audit, findings
14 and 15); `master` is far behind `feat/lab`.

### Decisions for the user

1. ~~Approve this roadmap.~~ Approved on 2026-12-31, with the word not to wait for further decisions. Until the user says otherwise: regular fees, the recorder on this PC, 10% and 25% in gate 3, no slower mandate.
2. **The account's real fees:** one look at Binance's fee page, for crypto and stock contracts.
3. **Where the recorder runs:** on this PC, which must then stay on, or on a server, which needs a separate yes.
4. ~~Slower strategies, waiting, or ending the search.~~ Decided on 2027-01-01: wait for new data, no new research until then.
5. ~~Show the 24-hour range in the Predictive Engine?~~ Built on 2027-01-01 with the repaired range of point 6: each coin's range and how often it held in the last 30 days. Watchdog shows it beside each plan's target and stop. **Still open: the label calm, normal or wild, after 7 January.** The unrepaired range held on [2021 to 2023](research/2027-01-01-range/RESULT.md) and on [2024 to August 2026](research/2027-01-01-range/RESULT-NEWER.md), opened once for it. Bitcoin and Ether are a little too narrow (76 and 77%).
   Those years are no longer unseen for the volatility and range forecasts of stage 3 (numbers 2 to 4). Calm, normal or wild needs 120 days,
   more than `src/adapters` can fetch now, and that folder is off limits until the stock comparison is over. [NODE-LEFT](NODE-LEFT.md) lists this screen among those that go if the old crypto screens are given up.
6. ~~Test a repair of that range on the sealed months September to December 2026?~~ Done on 2027-01-01, [passed](research/2027-01-01-range/RESULT-SEALED.md): calm and wild coins now hold equally often (80 and 79%). Point 5 uses this repaired range
   (`repair.json`). Those months stay sealed for everything but range and volatility forecasts.

## 9. Every point of the review, and where it is

| Point of the review | Where |
|---|---|
| Patterns into a large, lasting, executable advantage | Gates 2 and 3 |
| Faults in the simulation; execution a major weakness | 1.2, 1.3, stage 3 |
| Risk from choosing what to research | Section 3, points 5, 6 and 9 |
| Portfolio-level economics | Stage 3, whole account |
| Leading and lagging, seven spans from 10 seconds to a week | Study A |
| Conditional relationships; expected gain given the state | Study B |
| Nonlinear learning, interactions | Study B, and the combined model |
| Predict the trade, not the direction; expected value | 1.2, study I, stage 3 |
| Chance of a fill, adverse selection | 1.2, stage 3 |
| Eleven forecasts, judged together on the account | Stage 3 |
| Look without transaction costs first; are Binance's costs low? | Study 0 and all of stage 2; section 2 |
| SIP, IEX and Binance before another stock model | Study H, first wave |
| More indicators are a danger; independent information first | Section 3, points 4 and 5; step 1.5; study I |
| Order flow, ten measurements, candle A and B | Study C |
| Book history, delay, place in the queue | Studies A and C, stage 3. **Only in part:** depth from 2023 on, tick by tick only for the first day of each month |
| Regime transitions, six changes, methods | Study D |
| S1's failed filter is not replaced | Study D; section 3, point 9 |
| Residuals in crypto, five questions; hedge costs | Study E |
| Residuals in stocks: sector, size, beta, results, liquidity | Study E, after H |
| Macro surprises, positioning, reaction, ALFRED | Study F. **Only in part:** what the market expected is still missing, a model's forecast stands in |
| Forced trading, nine mechanisms, four questions | Study G. **Different:** corporate actions get no new study, because five rounds found nothing large enough |
| Slower strategies as a separate mandate | Section 8 |
| T29 unchanged; how its opportunities changed | Study G; section 8 |
| T33: failed stays failed, second period shut; why the gap closes | Study G; section 8 |
| T19 and T20: fading, and a model doesn't help | Section 3, point 8; study G |
