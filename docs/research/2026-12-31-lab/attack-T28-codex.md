# T28 — Attack before lock

## Must change before locking

1. Rebuild eligibility from unadjusted prices and actual dollar turnover, using the previous session’s close and the first regular-session trade available by 09:35, with premarket trading counted from 04:00.
2. Price entries at executable bids and covers at executable asks, including delayed entries, stops and reopenings, and require an explicit resolution for every position that cannot be closed.
3. Match IWM to the actual entry and exit times, including overnight holds, and refuse missing benchmark prices instead of substituting zero.

## Five ways to get a false pass

### 1. Selling at a price nobody offered to pay

`jump-bars.js:41–48` sells at the first recorded trade. That could be somebody buying at the ask, an auction print, or a price already gone when the order arrives. A falling stock makes this particularly dangerous. The median spread over the following minute cannot establish what was executable at entry.

`fetch-jump-spreads.js:26–29` also requests only 1,000 quotes without pagination. Busy minutes can be truncated.

**Check:** Reconstruct the prevailing bid, ask and displayed size immediately before each intended fill. Compare against fills delayed one and five seconds. Count unavailable fills separately.

### 2. Understating the worst squeeze

The stop assumes execution exactly at twice entry whenever a minute trades through that level, unless the minute opens higher. Prices can jump through a stop within a minute. Reopening auctions need not be accessible either.

Worse, `jumpers.js:79` silently retains the last traded price if there is no subsequent daily opening price. An unresolved suspension can therefore become a fictitious exit. The recorded holding period ends that afternoon regardless.

**Check:** Audit every stop, substantial trading interruption and overnight exit against individual trades, quotes, halt records and subsequent corporate actions. Stress forced buy-ins and unresolved positions separately.

### 3. Selecting stocks with information from the future

`fetch-jumpers.js:23` calculates yesterday’s turnover from daily bars that `fetch-daily.js:59` adjusts for dividends and splits. Later dividends can change historical eligibility. The repository already recognises this problem at `fetch-daily.js:60–61`.

The gap also comes from the completed daily record, potentially incorporating corrections unavailable at decision time. The leak checker receives these fields already labelled as known.

**Check:** Reconstruct membership independently from contemporaneous records and compare the two lists, without examining subsequent prices.

### 4. Trading the wrong security or an incomplete universe

`jumpers.js:38–41,57–67` classifies historical securities using a modern asset list, ticker patterns and a hand-built exclusion list. Tickers get reused. Names change. Delisted companies can disappear. `fetch-daily.js:40` admits supplementary historical tickers only if their best month cleared another liquidity hurdle.

A genuine overnight offering priced before the decision is legitimate information, but a ticker change or share consolidation can manufacture a gap.

**Check:** Match historical security identifiers, exchange listings, split notices and offering announcements by effective date. Audit missing and renamed companies. Separate offerings announced before 09:35 from those announced later, without filtering either retrospectively.

### 5. Shorting when a broker would refuse

`jumpers.js:51–53` checks yesterday’s low and today’s last price. A stock can trigger the short-sale price restriction this morning and recover before 09:35, or trigger it between selection and entry. The restriction can prevent selling into the bid.

Borrow availability adds a separate, probably larger selection problem.

**Check:** Compare against dated restriction lists and intraday triggers, then require a legally executable short price. Collect timestamped broker locate decisions prospectively for every signal, including refusals.

## Three ways to miss a real effect

1. **The decline happens too early.** Open-to-close evidence includes the opening six minutes. A genuine reversal could be largely finished before entry.
2. **The turnover calculation misses candidates.** `fetch-jumpers.js:35` starts at 08:00. `jump-bars.js:26` substitutes minute close times volume for actual dollars traded. Both can misclassify exceptionally active mornings.
3. **Confirmation lacks power.** With 21% daily scatter, even 400 independent days imply roughly 1.05 percentage points of standard error. The second-period hurdle is about 2.5 standard errors before allowing for dependence. A worthwhile small effect can easily fail. `judge.js:23–35,53–61` also groups twenty *active* dates, potentially spanning considerably more than twenty exchange sessions.

## Costs and access

The advertised 2% is optimistic for cheap shares. The locate alone costs 2.5% at $2, 1% at $5 and 0.5% at $10. The code divides by the decision price instead of the entry price. Commission is plausible for a $600 position, expensive for larger positions and potentially insufficient for smaller ones.

Ordinary slippage may be generous on liquid names and dangerously low during squeezes. Fixed-minute spreads are especially unsuitable for stops. Paid but unused locates are missing.

My judgement, without broker records, is **10–30% executable through an ordinary international margin broker**, perhaps **40–70% through a specialist short-selling broker** with sufficient capital and rapid locate access. Some accounts will manage none.

I expect unavailable names to include disproportionate numbers of the strongest fades, alongside some disastrous squeezes.

Pre-register three access stresses for after the lock:

- Randomly deny 50% and 75% of trades.
- Deny the most profitable third.
- Deny the most profitable half.

Recalculate daily averages and all marks, retaining an additional account-level calculation with unused capital idle. The latter two are deliberately hostile bounds. Compare them with prospective locate records.

## Chance of passing

**15%**, conditional on the corrected specification and assumed borrow availability.

The outside evidence makes the reversal credible. The timing difference, exceptionally asymmetric losses and demanding confirmation threshold make a clean statistical pass considerably less convincing.

The current registry supports the stated divisors if T28 is next and passes discovery. T28 is still absent from `lab/cli.js:32`, so registration also needs wiring in.

*Read-only code review. No market data opened, returns calculated or files changed.*