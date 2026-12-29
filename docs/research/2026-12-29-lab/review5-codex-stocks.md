**Do not lock any of the five theories yet.** I found ten material issues. The most serious allows a reopening price from the second period to change the first period's result.

I inspected the requested source and tests and ran synthetic, in-memory counterexamples using the actual calculation functions. I changed nothing and opened neither historical period nor any excluded path. The effect sizes below demonstrate possible errors. Their historical frequency remains unmeasured.

## 1. T14, T16 — Halted positions import future prices into earlier results

**Verified with synthetic prices.**

`lab/stocks/weekly.js:62–66,76–78,98–106` · `lab/stocks/drift.js:56–58,70,81` · `lab/core/run.js:34–35`

`held()` searches up to 20 sessions beyond the scheduled exit. Both theories nevertheless report the scheduled exit date. T14 also admits the resulting return into training based on the scheduled date.

I bought at $100, scheduled exit on session 90, and reopened on session 94. Changing only that reopening from $100 to $20 produced:

| Effect | Change |
|---|---:|
| T14 raw training label | 0% → −80% |
| T14 book, one 1% long | −80 bp |
| T16 book, one single-stock twentieth | −400 bp |

With the period boundary at session 91, the runner accepted the changed T16 result into the earlier period.

Capital is also released prematurely, and additional borrowing during the halt is omitted.

**Smallest fix.** Return the actual exit and resolution timestamps from `held()`. Admit only resolved labels into training. Carry outstanding positions until resolution, booking their price changes when observable. Enforce period boundaries against actual resolution.

## 2. T16 — Opening failures retrospectively increase the other orders

**Verified with synthetic prices.**

`lab/stocks/drift.js:47–51,65–71`

The order list is fixed before the opening, but `sessionOf()` divides the money by the number of stocks subsequently found to have opened.

I supplied two signals. One never opened. The other gained 20% against flat SPY.

| Allocation | Gross book return |
|---|---:|
| Two predetermined 2.5% orders | +50 bp |
| Implemented allocation | +100 bp |

The executable order doubled because another order failed. With ten signals and one opening, the surviving order can receive ten times its predetermined size.

**Smallest fix.** Calculate `w` from `bets.length` before filtering fills. Leave unfilled allocations idle. Charge only filled positions.

## 3. T17 — Missing settlements become executable prices, and missing sessions disappear

**Verified mechanism. Historical incidence unmeasured.**

`lab/stocks/fetch-cboe.js:40–43` · `lab/stocks/index.js:50–59,62–63,75–79`

The downloader substitutes the last trade for a missing settlement. Its own comment identifies months of this in 2013. The resulting file loses the distinction between the two prices.

If neither price exists, `curve()` drops that date. `grow()` then bridges the gap and can substitute yesterday's price for the old front contract. The outcome still charges one day's holding cost.

For example, a stale last trade of 20 followed by an executable settlement of 22 can manufacture a 10% futures move. At full front-contract weight, that is **250 bp of book return**. Conversely, an omitted adverse movement can flatter the short.

The reported VIXY correlation cannot establish that individual entry and exit prices were executable.

**Smallest fix.** Preserve price provenance and the complete session calendar. Reject unverified settlement fills, explicitly resolve outstanding positions across missing observations, and charge costs for actual elapsed holding sessions.

## 4. T17, T18 — The realized future calendar determines earlier decisions and holdings

**Verified in code and synthetic calendars. Historical calendar incidence unmeasured.**

`lab/stocks/index.js:44–53,85–93` · `lab/core/clock.js:63–68`

T17 computes roll weights using all subsequently observed SPX dates. T18 identifies the penultimate session by inspecting two future observations.

Unexpected closures and missing prices therefore rewrite history. The change-the-future check preserves dates and cannot detect this.

I removed two future sessions from a synthetic 20-session roll interval while keeping every price through the tested return unchanged.

| T17 | Original | Future sessions removed |
|---|---:|---:|
| Front weight | 47.37% | 41.18% |
| Book return | −209.30 bp | −179.49 bp |

That is **29.81 bp** from information unavailable at the time.

T18 also hardcodes 15:00 New York. With November 27, 2015 as the penultimate session, the generated decision is at 15:00, after the 13:00 early close. The entire entry is retrospective.

**Smallest fix.** Use the exchange schedule known at each decision, including scheduled early closes and announcement times for exceptional closures. Derive T18's decision from the scheduled close minus one hour. Never infer closures from missing price rows.

## 5. T16 — The expanded universe still has a future-dependent eligibility filter

**Verified mechanism. Actual affected membership unknown.**

`lab/stocks/find-tickers.js:31–34` · `lab/stocks/fetch-daily.js:39–40,59–68` · `lab/stocks/panel.js:37–39`

The added tickers repair much of the missing-company problem. A separate selection fault remains.

Split-only dollar histories are downloaded only if the stock ever exceeded $5 million over 60 rows measured using dividend-adjusted prices. The panel discards stocks without that file.

A stock historically averaging $6 million can fall to $4.8 million after a subsequent 20% dividend adjustment. Give it a later liquid quarter and it qualifies again, including on earlier dates.

This matters particularly for T16's expanded 2,000-stock universe. An omitted single-stock twentieth losing 50% would remove **250 bp** from the book.

**Smallest fix.** Obtain split-only dollar histories for every candidate and apply liquidity eligibility exclusively from the preceding 60 sessions. Establish that any remaining acquisition prefilter cannot exclude a historical top-2,000 constituent.

## 6. T14, T16 — The bankruptcy repair still permits retrospective liquidation

**Verified with synthetic prices.**

`lab/stocks/weekly.js:12–14,62–67` · `test/lab-stock-model.test.js:57–67`

A halt exceeding 20 sessions is treated like permanent disappearance. The fallback sells at a close preceding the scheduled exit unless the long satisfies the bankruptcy heuristic.

I supplied a $100 last close and a reopening at $20 exactly 21 sessions after the scheduled exit. `held()` returned zero.

That hides **80 bp for a T14 long or 400 bp for a single-stock T16 twentieth**.

The 50% decline rule cannot establish bankruptcy or takeover consideration. It can also assign a complete loss to a stock that subsequently recovers.

**Smallest fix.** Distinguish confirmed terminal events from unresolved halts. Use documented terminal proceeds where available. Otherwise retain the outstanding position or apply a predeclared conservative unresolved-position treatment without inventing an earlier sale.

## 7. T13, T14 — The judge still does not resample whole quarters

**Verified counterexample using the actual `meanTest()`, 20,000 resamples.**

`lab/stocks/morning.js:23,107` · `lab/stocks/weekly.js:23,112` · `lab/core/judge.js:53–73`

Changing block lengths to 63 and 13 did not implement whole-quarter resampling. The judge starts blocks at arbitrary observations, crossing model-refit boundaries and splitting quarters.

I generated 12 independent quarterly shocks, each equally likely to be +10 or −10 bp, repeated across every observation of its quarter. The observed arrangement was `−+++ −+++ −+++`.

| Test | Observations | Judge p | Exact one-sided p |
|---|---:|---:|---:|
| T13 | 756 | 0.04015 | 0.07300 |
| T14 | 156 | 0.03975 | 0.07300 |

**Both incorrectly clear the 5% threshold under this null.** Actual quarterly dependence remains unknown.

T17 has a related header discrepancy. Its 63 observations are active trading dates, potentially spanning substantially more than 63 exchange sessions.

**Smallest fix.** Group T13 and T14 by actual refit quarter and resample intact groups with their observation counts. Calibrate the resulting test against quarterly shocks. For T17, preserve calendar spacing when constructing session blocks.

## 8. T16 — SPY and the stocks use incompatible dividend treatment

**Verified in the source.**

`lab/stocks/fetch-daily.js:59` · `lab/stocks/drift.js:70,80` · `lab/macro/sessions.js:29–45` · `tools/lib/alpaca.js:17–20,44`

Stocks use dividend-adjusted prices. SPY comes from the split-only intraday store.

A long stock hedged with short SPY receives the stock's dividend treatment but does not pay SPY's dividend. A short stock with long SPY suffers the opposite distortion.

For a 40 bp SPY distribution, with no economic market movement, a fully long stock book receives **40 bp of fictional excess return**. One active twentieth receives 2 bp. The effect depends on directional imbalance.

**Smallest fix.** Construct SPY opening returns on the same total-return basis as the stocks, or explicitly account for distributions on both legs.

## 9. T16 — The final nineteen daily returns disappear

**Verified by indexing.**

`lab/stocks/drift.js:48–51,78–82` · `lab/core/run.js:29–35`

The runner scores one opening-to-opening interval per decision. Nevertheless, `times` removes the final 20 sessions as though each decision required an additional complete 20-session holding period.

With 100 sessions, the last scored interval is 79→80. Intervals 80→81 through 98→99 disappear. Existing positions and their previously charged costs remain only partially represented.

This removes **19 daily returns**, approximately 2.5% of a three-year confirmation sample. A 20% adverse move in an omitted single-stock twentieth hides 100 bp.

**Smallest fix.** Generate daily outcome times through the penultimate opening. Separately control whether new twentieths may enter near the boundary, and specify how existing positions finish.

## 10. T18 — The benchmark compares arithmetic returns against logarithmic growth

**Verified with synthetic prices.**

`lab/stocks/index.js:24,89–93` · `lab/core/run.js:36–37`

The trade earns a simple four-session return. Its benchmark is four times the five-year daily mean log return.

I alternated closes between 100 and 101 for 1,260 sessions, finishing where the sequence began.

- Implemented four-day benchmark before costs: **0 bp**.
- Four average arithmetic daily returns: **1.98 bp**.

The difference grows with volatility. At approximately 2% daily volatility, the arithmetic-versus-log difference is roughly **8 bp over four sessions**, exceeding the stated 3 bp trading cost.

The mismatch generally flatters measured skill.

**Smallest fix.** Benchmark against the historical mean of comparable simple four-session returns known before entry, or consistently use log returns for both sides and define the corresponding cost treatment.

## Repairs and arithmetic that checked out

- **T13 peers:** `morning.js:73–75` now obtains peers from the daily panel independently of the first morning file.
- **T13 filled trade without daily close:** `mornings.js:69` and `morning.js:99–100` retain the entry-bar close and charge costs. A synthetic $100 entry and $99 fallback produced −2.5 bp gross and 0.25 bp cost at 2.5% weight. The fallback remains a valuation convention with unverified execution.
- **T16 rotation:** The twenty opening-to-opening increments telescope correctly for ordinary, fully filled positions. The SPY subtraction sign and stated round-trip cost arithmetic are correct.
- **T17:** The short sign, benchmark sign and cost subtraction are correct. The expiry switch and weight endpoints agree with the stated formula. Exact correspondence to the fund's official rolling methodology remains unverified.
- **T18:** On complete, ordinary sessions the entry and exit indices cover the promised four returns. The 3 bp cost is deducted once from both net performance and skill.

**T13 DO NOT LOCK | T14 DO NOT LOCK | T16 DO NOT LOCK | T17 DO NOT LOCK | T18 DO NOT LOCK**