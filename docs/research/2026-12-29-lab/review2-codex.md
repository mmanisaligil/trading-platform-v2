# Independent pre-run review

**Ten findings. All eight tests need fixes before locking.** I reviewed the source and checked cache timestamps, coverage, trade counts and duplicate records. I ran no theory, calculated no trading returns and changed no files.

I assume archived settlement timestamps are authoritative and positions hold a fixed quantity between rebalances.

## Findings, most harmful first

### 1. Future dividend adjustments influence historical stock selection

**T1a–T1c · `lab/stocks/fetch-daily.js:9–10,43`, `lab/stocks/panel.js:35–46`**

The downloader explicitly restricts adjusted prices to ratios. The panel nevertheless multiplies adjusted closing prices by volume to rank dollar liquidity. Subsequent dividend adjustments can therefore change earlier rankings.

**Example.** Two stocks originally have daily dollar volumes of $101 million and $100 million. A subsequent dividend adjustment reducing the first stock's historical prices by 2% reverses their ranking. At the selection boundary, future information changes yesterday's universe.

**Fix.** Download unadjusted dollar-volume inputs separately and use those for liquidity ranking. Reserve adjusted prices for return ratios.

### 2. Funding timestamps are rounded backwards into the decision

**T7–T11 · `lab/crypto/panel.js:43–45,99–103,126`, `lab/crypto/cross.js:117`**

`Math.round()` assigns settlements to the nearest hour. Both the funding feature and holding-cost calculation then treat those settlements as already known at that hour.

**Example.** The cached BTC settlement on Monday 2024-04-08 occurred at `00:00:00.001 UTC`. T11's midnight decision includes it one millisecond early. The same arithmetic excludes settlements just after entry and includes settlements just after exit.

**Fix.** Preserve exact settlement timestamps and use upper-bound searches over cumulative funding for `(from, to]`.

### 3. The archive ends before T9's confirmation period

**T9 · `lab/crypto/fetch-archive.js:20`, `lab/crypto/cross.js:65–75`, `lab/crypto/panel.js:101–103`**

The latest hourly bar in the entire cache is 2026-08-31 23:00 UTC. The runner schedules positions through September 3. `held()` interprets the archive boundary as a contract death.

**Example.** The August 31 daily book requires a September 1 01:00 exit. Every surviving contract instead exits at its August 31 final close. The September 1 decision can also produce a book whose entries all return `null`, which becomes zero performance with trading costs.

**Fix.** Require market-wide coverage through every scheduled exit before admitting a decision. Obtain the missing pre-seal days or explicitly shorten the confirmation window before locking.

### 4. Historical stock identities are duplicated and omitted

**T1a–T1c · `lab/stocks/fetch-daily.js:28–35,43–49`, `lab/stocks/panel.js:24–29,45–47`**

The universe uses a present-day asset snapshot and ticker strings as permanent identities. Historical aliases can coexist, and the symbol filter excludes legitimate listed shares.

**Example.** The first 415 daily records of `QBTS.bin` are byte-for-byte identical to all 415 records of `XPOA.bin`. `APXT` and `AVPT` similarly share 417 records. Both aliases can occupy separate ranking or training slots. `BRK.B` and `BRK.A` appear in the asset snapshot but are excluded by the regular expression.

**Fix.** Construct a dated security master with permanent identifiers, historical ticker intervals and listing intervals. Permit legitimate share-class symbols and enforce one observation per security per session.

### 5. Dead contracts remain priced and continue accruing funding

**T7–T11 · `lab/crypto/panel.js:49–59,99–107,115`, `lab/crypto/cross.js:42–49`**

A positive close is treated as evidence of trading. The loader already stores trade counts but never uses them to establish contract lifetime.

**Example.** BNX's last recorded trade hour is 2025-03-17 09:00 UTC. Another **12,782 positive-close hours** follow without trades. There are 40 nonzero funding records after that last active hour through March 24 01:00. A weekly position spanning that death would continue accruing funding after trading ceased.

The same positive-price logic can conceal a halt from `split()`.

**Fix.** Establish contract lifetimes from actual trading and dated listing or delisting records. End the position and its funding at the final executable observation, and reset history for each new contract lifetime.

### 6. Missing premium and funding observations silently become zero

**T7–T11 · `lab/crypto/panel.js:29–45,64–69`, `lab/crypto/cross.js:81–82,117`**

Funding starts as a zero-filled array. Missing premium observations become zero through `a[i] || 0`, while the average always divides by the full requested duration.

**Example.** ICP hourly history begins 2021-05-11, but its funding history begins 2022-09-01. BNX and TLM also have more than 90 days of price history before their first funding record. BTC's premium archive is missing four complete days from July 24–27, 2021. A weekly premium average covering that gap assigns zero premium to 96 hours.

**Fix.** Track observation coverage separately, backfill confirmed archive gaps and refuse to score or settle a position when required coverage remains unknown.

### 7. Portfolio costs use previous targets instead of actual positions

**T7–T11 · `lab/crypto/cross.js:67–75`, `lab/core/run.js:29–41`**

Turnover is calculated from successive target weights. It ignores weight drift, unsuccessful entries and periods when the book disappears. It also assumes the preceding scheduled book existed even when the runner excluded it.

**Example.** A coin targeted at 10% has drifted to 14% by the next rebalance. Restoring 10% requires trading 4% of the portfolio, but the code charges nothing. If the entire next book is absent, liquidation costs disappear altogether.

**Fix.** Maintain actual filled quantities and cash through each eligible period. Charge turnover from marked positions to new targets, including transitions to cash and period-end liquidation.

### 8. Funding is charged on constant entry notional

**T7–T11 · `lab/crypto/panel.js:40–45,99–103`**

`held()` subtracts the sum of funding rates directly from the price-based holding result. This assumes settlement notional always equals entry notional, although the position's quantity remains fixed.

**Example.** A position opened with $100 exposure has $150 exposure at settlement. The implementation charges the funding rate against $100. The actual funding payment is based on $150. The discrepancy also changes T11's training labels.

**Fix.** Store each settlement's mark price and accumulate `rate × settlementMark / entryPrice` for the holding period.

### 9. T1c can claim superiority without a paired rival observation

**T1c · `lab/core/run.js:44–46`, `lab/stocks/shock.js:36–38,97–107`**

`versus()` substitutes zero whenever T1b has no result on a T1c date. Dates present only in T1b disappear entirely. The resulting skill statistic is asymmetric.

**Example.** If all ten regression selections lack usable opening bars while the tree selections have bars, the tree is compared with zero. In the opposite situation, the date contributes nothing to the comparison.

**Fix.** Aggregate both models by date, explicitly intersect their valid dates and test paired daily differences on that intersection.

### 10. T11 manufactures distinctions between identical forecasts

**T11 · `lab/crypto/cross.js:121–123,147–149`**

Feature ranks and model prediction ranks assign distinct ordinal positions to equal values. The boosted trees naturally produce repeated predictions because observations share terminal leaves.

**Example.** If the tree gives 20 coins exactly the same probability, their tree ranks still range from 0 to 19 according to input order. This artificial ranking can overturn the logistic regression's ordering and determine both sides of the book.

**Fix.** Assign tied observations their common midrank in both feature construction and model averaging.

## Timing checks that passed inspection

The ordinary crypto `at`, `price`, `move` and `sum` boundaries correctly exclude the unfinished hour. The stock panel's `known`, `tail` and `liquid` boundaries correctly stop at the preceding closed session. The annual and quarterly training cutoffs exclude unfinished labels. I found no ordinary one-bar look-ahead in those calculations.

## Readiness

T1a — **fix first:** adjusted liquidity and historical security identities.  
T1b — **fix first:** adjusted liquidity and historical security identities.  
T1c — **fix first:** stock data defects and paired rival comparison.  
T7 — **fix first:** premium coverage, contract lifetimes, funding and turnover.  
T8 — **fix first:** contract lifetimes, funding and turnover.  
T9 — **fix first:** archive boundary, contract lifetimes, funding and turnover.  
T10 — **fix first:** contract lifetimes, funding and turnover.  
T11 — **fix first:** settlement timing, data coverage, contract lifetimes, funding, turnover and tied ranks.