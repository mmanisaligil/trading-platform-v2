**The best new lead is the Tokyo foreign-exchange fixing.** It has a compulsory buyer, thousands of historical opportunities, independent replications and unusually good evidence about execution delays. I would investigate it before spending a lock on prediction markets.

## A. Five candidates, including the ones I would reject

I read [LAB-FINDINGS.md](docs/LAB-FINDINGS.md), [judge.js](lab/core/judge.js) and [run.js](lab/core/run.js). The last matters because it merges overlapping positions before judging them.

My estimates below use \(z=\mu\sqrt{N_{\rm effective}}/\sigma\). Published results and my conservative projections are distinguished. I checked the public data pages, without downloading the datasets or running new backtests.

### 1. Sell USD/JPY after the Tokyo fixing on payment days

Japanese importers need dollars at 09:55 Tokyo time, particularly on payment days. Banks accumulate dollars beforehand, then unwind inventory. Competition should shorten the reversal, but cannot eliminate the underlying settlement demand.

**Rule:** On the 5th, 10th, 15th, 20th, 25th and last business day, adjusted backwards for Japanese holidays, sell at 09:55:10 and cover at 10:30.

[An XM broker-feed study](https://note.com/fx_ai_kantei/n/n2a8711299d26) reports 737 trades during 2016–October 2026, averaging **+2.30 pips after spread**. Its 190 actual-tick observations from March 2024–November 2026 earned 2.77 pips immediately, 1.92 after ten seconds, 1.24 after thirty seconds and 0.78 after one minute.

[An independent Dukascopy study](https://note.com/akato9699/n/nc94e2fe5638a?hl=en) found +3.15 pips after spread over 527 narrower payment dates in 2016–26, t=4.98. [Krueger's replication](https://kruegeralgorithms.com/en/research/tokyo-fix-usdjpy-forward-test) also finds substantial timing sensitivity.

- **Data:** [USD/JPY bid/ask ticks since 2003](https://www.dukascopy-node.app/instrument/usdjpy), [Japanese holidays](https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html).
- **Projection:** 68 independent days/year, 23 years, 12-pip scatter assumed. Allow 1.2 pips net including execution uncertainty. \(1.2\sqrt{1564}/12=3.95\).
- **Main danger:** The first seconds carry much of the gain. Different broker clocks, widening spreads and selected exit times could destroy it. Test against ordinary Japanese business days too.

**Verdict:** Measure the delayed execution distribution first. This is the only candidate approaching lock quality.

### 2. Fade unusually large moves into London’s currency fixing

Benchmark-driven institutional orders temporarily overwhelm liquidity. Dealer inventory unwinds afterwards.

[YuRa's GBP/USD replication](https://yuratrading.com/blogs/wmr-fix-reversal) fades moves exceeding 15 pips during the preceding fifteen minutes, entering at 16:00 London, exiting thirty minutes later with a 30-pip stop. Its 2022–26 holdout produced **$294 net on $10,000**, 142 trades, profit factor 1.225, including tick spreads and commission. Bootstrap profit interval −$344 to +$972.

- **Data:** [GBP/USD ticks since 2003](https://www.dukascopy-node.app/instrument/gbpusd).
- **Projection:** 35 independent days/year. Implied four-year z approximately \(294/[(972+344)/3.92]=0.88\). Across 23 years, \(0.88\sqrt{23/4}=2.11\).
- **Main danger:** Benchmark reforms in 2015, 48 configurations searched, and sharply declining profitability.

**Reject for now.**

### 3. Hong Kong IPO cash subscriptions

Issuers discount offerings to ensure placement. Retail allocations prevent large institutions from absorbing the entire concession.

[HK IPO Tool's 2026 backtest](https://hkipotool.com/en/backtest/) reports **10.99% cumulative net** across 129 IPOs in 44 non-overlapping application periods, using HK$100,000, charging 1.0085% at allocation and 0.13% on sale, with no application fee.

- **Data:** [Historical IPO prices and allocations](https://hkipo.io/en/ipos), [1,624 listings from 2010–26](https://hkipo.io/en/guides/ipo-returns).
- **Projection:** I calculated approximately HK$913 period scatter from the 44 published rows, giving \(250\sqrt{44}/913=1.82\). For smaller accounts and different regimes, assume 25 independent periods/year, 0.12% net and 1.5% scatter. \(0.12\sqrt{425}/1.5=1.65\).
- **Main danger:** Expected fractional allocations suppress lottery variance. The published account exceeds your budget, historical allocation rules changed, and unsuccessful applications can incur fees.

**Reject unless actual broker eligibility and allocation simulation are established.**

### 4. Football odds disagreeing with bookmaker consensus

Soft bookmakers shade prices toward customer demand. They tolerate occasional losses because they restrict successful customers.

[Kaunitz, Zhong and Kreiner](https://arxiv.org/abs/1710.02824) report **3.5% after bookmaker margins** across 56,435 historical bets in 2005–15, followed by profitable real betting through September 2016. Bet when the best available odds imply a probability at least five percentage points below the consensus estimate.

- **Data:** [Football-Data](https://football-data.co.uk/data.php), average and maximum odds since 2005/06. The original authors' Dropbox links returned errors.
- **Projection:** Assume 600 effectively independent matches/year over 20 seasons, 120% scatter and 1.5% achievable return. \(1.5\sqrt{12000}/120=1.37\).
- **Main danger:** Historical maximum prices aren't synchronized executable quotes. Winning accounts get restricted.

**Reject.** The execution evidence deteriorates precisely where the apparent edge becomes useful.

### 5. Back football teams whose recent results disappointed expectations

Customers extrapolate winning streaks, leaving unfashionable opponents overpriced in payout terms.

[Buchdahl's 2018 replication](https://www.football-data.co.uk/blog/profitable_betting_system.php) scores each preceding match as win indicator minus margin-adjusted win probability. Back the team trailing by 1.5 points over six matches. Across 16 additional leagues, the extreme comparison contained 7,795 opportunities, yielding **1.35% after Pinnacle's margin** on the cold side.

- **Data:** [Extra-league closing odds since 2012/13](https://football-data.co.uk/data.php). Pinnacle data became unreliable in July 2025.
- **Projection:** 1,000 independent matches/year, 13 years, assumed 150% scatter. \(1.35\sqrt{13000}/150=1.03\).
- **Main danger:** The significant hot-versus-cold difference conceals an insignificant executable profit.

**Reject even at published performance.**

## B. Prediction markets

There is already sobering evidence. [Anar Capital's December 2026 study](https://anarcap.co/research/kalshi-longshots.html) examined 440 million Kalshi sports trades. Selling 2–10¢ longshots earned 2.79¢ per contract after maker fees in 2025, falling to 0.38¢ in August–October 2026, before adverse selection. It assumed a fixed share of incoming trades. [Polymarket research](https://arxiv.org/abs/2609.12878) finds that grouping contracts by parent event can actually reverse the measured bias.

### The test I would register

**Universe.** Separate venues. Scheduled, binary sports winners, one position per game. Exclude live betting, parlays, overlapping propositions, discretionary resolutions, thin books and markets whose original settlement terms cannot be reconstructed. Freeze eligibility before examining outcomes.

**Entry.** Two hours before scheduled start, buy ten contracts at the existing favourite bid between 90¢ and 95¢, post-only, cancelling after thirty minutes. Hold fills to settlement.

**Information.** Kalshi's [historical candles](https://docs.kalshi.com/api-reference/historical/get-historical-market-candlesticks) contain bid and ask prices. Its [trade tape](https://docs.kalshi.com/api-reference/historical/get-historical-trades) identifies aggressors. Use the last completed candle for decisions. A transaction price alone cannot establish an executable quote.

**Fills.** Replay timestamped depth with ten seconds' latency. Join behind displayed volume under [price-time priority](https://docs.kalshi.com/api-reference/orders/get-order-queue-position). Consume preceding depth before crediting partial fills. Assume cancellations occur behind us unless identifiable. Without depth, require an opposing trade strictly through our limit as a conservative diagnostic. Never count a touch as a fill.

[Available Polymarket depth history](https://huggingface.co/datasets/Joseph3222/polymarket-orderbook) has documented coverage gaps. I could not verify a complete historical Kalshi depth archive. That limits definitive retrospective execution testing.

**Fees.** Reconstruct each series using [historical fee changes](https://docs.kalshi.com/api-reference/exchange/get-series-fee-changes). Charged Kalshi maker markets [switched July 1, 2025](https://www.ingame.com/kalshis-change-may-increase-fee-sports-traders/) from $0.0025 per contract to \(0.0175Cp(1-p)\), subject to applicable multipliers. Reproduce historical cent rounding, rebates and the [May 2026 precision change](https://docs.kalshi.com/changelog), including [per-order accumulators](https://docs.kalshi.com/getting_started/fee_rounding). [Polymarket makers](https://docs.polymarket.com/trading/fees) currently pay zero. Verify historical regimes and assume no discretionary rebates.

**Capital and independence.** Charge [one-month Treasury yield](https://fred.stlouisfed.org/series/DGS1MO) from cash reservation to release, less actual interest credited. Include unfilled reservations, cancellations, delistings, disputes and actual void payouts. Aggregate by underlying event, then non-overlapping daily settlement batches, bootstrap weekly blocks and stress-test category concentration. Require 20 independent dates per period. Compare against an otherwise identical passive strategy without the favourite preference.

### Required gain per dollar committed

At 92¢, a fair binary contract has return scatter \(\sqrt{0.08/0.92}=29.5\%\).

| Independent events | Pooled hurdle | 50% chance of passing all stages |
|---:|---:|---:|
| 1,000 | 2.75% | 3.54% |
| 10,000 | 0.87% | 1.12% |
| 50,000 | 0.39% | 0.50% |

These use \(z\sigma/\sqrt N\). I numerically integrated the three normal thresholds assuming equally informative periods. **A pooled expected z of 2.95 gives only 24% joint power.** Approximately 3.79 gives 50%, before any additional skill comparison.

The three easiest mistakes are fictitious passive fills, counting correlated contracts independently, and selecting surviving markets using information available only after settlement.

## Final ranking

Subjective probabilities of passing an honest historical test, including execution and applicable baseline comparisons.

| Rank | Candidate | Pass probability |
|---:|---|---:|
| 1 | Tokyo payment-day reversal | **28%** |
| 2 | London fixing reversal | 5% |
| 3 | Hong Kong IPO subscriptions | 4% |
| 4 | Kalshi favourite maker | 3% |
| 5 | Football consensus discrepancies | 2% |
| 6 | Polymarket favourite maker | 1% |
| 7 | Football cold teams | 0.5% |

I would spend the next research round on Tokyo execution. None yet clears your one-in-three threshold for registration.