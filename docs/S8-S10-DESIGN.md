# S8–S10 · Design — the momentum family

**Date:** 2026-09-03
**Why these three:** the completed S1–S7 stack delivered one dominant finding —
**trades that go WITH momentum pay (S1, S2); trades that FADE it lose (S3–S7).** On
crypto-perp majors, trend persistence is the edge and mean-reversion is the tax.
These three scenarios are chosen to exploit that, from three different angles:

- **S8 · Cross-Sectional Momentum** — momentum *across* instruments (relative strength).
- **S9 · Funding Carry** — the *documented* funding edge (delta-neutral carry), not
  S5's directional fade.
- **S10 · Trend Breakout** — time-series momentum on a single instrument (Donchian/TSMOM).

**Architectural honesty up front:** S1–S7 are all *single-instrument, per-bar signal*
scenarios scored over one `analyze()` object, with a stop/target trade. **S8 and S9
are not that shape.** S8 is a cross-sectional *factor* (rank the universe, hold a
book); S9 is a *carry* position (accrue funding, no stop/target). They need new
harness machinery, described per-scenario. Only S10 drops straight into the existing
veto-only contract. This is a feature, not a problem: the finding says the edge is
structural, and structural edges are portfolio/carry-shaped, not single-signal-shaped.

---

## S8 · CROSS-SECTIONAL MOMENTUM (Relative Strength)

**Thesis:** in a universe of correlated assets, the relative winners keep winning and
the relative losers keep losing over medium horizons. Long the strongest, short the
weakest — a near-market-neutral book that harvests *dispersion*, not market direction.

**Evidence:** one of the most robust anomalies in all of finance (Asness/Moskowitz/
Pedersen, "Value and Momentum Everywhere"), and specifically documented in crypto
(cross-sectional momentum factor, e.g. Liu–Tsyvinski). This is the strongest a-priori
edge of the three, and nothing in S1–S7 is cross-sectional — it is genuinely new.

| | |
|---|---|
| **Signal** | trailing return over lookback L (e.g. 30d), volatility-adjusted (return ÷ ATR%, i.e. a crude Sharpe) to stop the highest-vol alt always topping the ranking |
| **Direction** | rank all symbols each rebalance; **LONG top-k**, **SHORT bottom-k** (or top/bottom decile) |
| **Rebalance** | periodic — daily or weekly on a 4h/1d clock, NOT every bar (turnover kills it) |
| **Exit** | the next rebalance (a *hold*, not a stop/target). Optional per-leg disaster stop |
| **Vetoes** | universe too small (< ~8 names); dispersion too low (top−bottom spread inside costs); a symbol with a data gap in the window |
| **Muted** | everything per-bar — S8 does not read `analyze()` detectors at all; it reads returns |

**Architecture — this needs a new runner.** The current runner walks ONE symbol's
bars in isolation. S8 needs all symbols aligned by timestamp, ranked cross-sectionally
at each rebalance, then a **book** marked to market to the next rebalance. That is a
new `tools/harness/xsection.js` (align + rank + hold) and a portfolio P&L (sum of leg
returns, funding-aware), NOT `simulateTrade`. The scenario contract does not express a
book, so S8 lives beside it, not inside `evaluate()`.

**Data:** already cached — 9 majors + 9 illiquid alts, 4h/1d, 2021–2026. The alt
inclusion matters here: dispersion needs a spread of names.

**Honest caveat:** cross-sectional momentum in crypto is real but **regime-sensitive**
(it suffered in 2018 and 2022 bear markets) and turnover/cost-sensitive. The backtest
must charge realistic rebalancing costs, and must be run through the bear years, not
just the up-cycle. Grade: **strong thesis, real execution risk.**

---

## S9 · FUNDING CARRY (delta-neutral)

**Thesis:** when perp funding is extreme, the paying side is compensating the receiving
side. Hold the **receiving** side **delta-neutral** (perp hedged against spot or an
opposite perp) and the price P&L cancels — what is left is the funding stream. This is
the funding edge the research doc actually documents (delta-neutral basis carry,
Sharpe ~6.1), and it is the *opposite* of S5: S5 faded the crowd directionally and
lost on price; S9 removes price entirely and keeps only the carry.

| | |
|---|---|
| **Signal** | \|funding\| persistently above a threshold (same sign for ≥ k settlements) |
| **Position** | delta-neutral: the leg that RECEIVES funding (funding > 0 ⇒ short perp / long spot; funding < 0 ⇒ long perp / short spot) |
| **Return** | the accrued funding over the hold; because the book is delta-neutral, price cancels — **return ≈ Σ funding received − 2× fees − hedge slippage** |
| **Exit** | funding decays below an exit threshold, or flips sign |
| **Vetoes** | funding not extreme; funding series gap; (live: borrow/short unavailable) |

**Why it is cleanly backtestable — and better than S5.** The delta-neutral return is
almost entirely a function of the **funding series we already fetched** — the two price
legs offset, so we do not even need a perfect spot series to get a first-order answer
(the carry is the funding sum; the hedge error is a second-order cost). So S9 is
computable from `data/perp/<sym>_funding.json` directly: a carry backtest, reporting
**annualized return and Sharpe**, not an E[R] per stop/target trade.

**Architecture — a carry simulator, not a trade simulator.** No stop, no target, no
`geometry`. A new `tools/harness/carry.js`: walk the funding series, hold while the
condition holds, accrue funding minus costs, report the equity curve. Again beside the
contract, not inside it.

**Data:** funding for 9 majors is cached. A proper hedged version wants spot klines
(the fetcher supports `--market spot`) to model hedge slippage, but the first-order
carry answer needs only funding.

**Honest caveat:** the documented Sharpe assumes clean execution of BOTH legs; real
carry is eroded by hedge slippage, funding-payment timing, and the tail risk that the
hedge breaks in a liquidation cascade (the carry's rare large loss). Model those or the
Sharpe is fiction. Grade: **strongest documented edge of the three, highest execution
subtlety.**

---

## S10 · TREND BREAKOUT (Donchian / time-series momentum)

**Thesis:** the plainest form of the winning family — a new N-bar high in an uptrend is
the trend announcing itself; go with it and ride until it breaks. Time-series momentum
(Moskowitz–Ooi–Pedersen) is the documented backbone, and this is the classic Donchian/
turtle implementation of it.

| | |
|---|---|
| **Signal** | price closes at a new **N-bar high** (long) / low (short), N ≈ 20–55 |
| **Direction** | with the break: new high → LONG, new low → SHORT |
| **Load-bearing** | the channel break, EMA stack (`bullEMA`/`bearEMA`) for trend context, `adx` for trend strength, expansion (bar range vs ATR) |
| **Vetoes** | no trend (EMA stack not aligned, or adx < ~20 — a breakout inside chop is noise); break on no volume; already extended > X ATR from the channel (you missed it — the S2 lesson) |
| **Exit** | **trailing** — the simulator already has a trail-to-e21 mode; TSMOM's edge is in the tail, so a fixed target caps it (the S1 finding) |
| **Geometry** | stop at the opposite channel edge or an ATR stop; NO fixed target — trail |

**Architecture — drops straight into the existing contract.** S10 is single-instrument,
per-bar, veto-only, with a stop and a trailing exit — exactly the S1–S7 shape. It reads
only fields `analyze()` already emits (or a channel computed in `prepare`, like S2/S3/S4
did). No new machinery. It is the low-risk, fast build of the three, and the natural A/B
against S2 (compression breakout) — both are breakouts, but S10 breaks a trend channel
where S2 breaks a volatility squeeze.

**Data:** klines for 18 symbols, already cached. **Evidence:** strong and simple.
**Caveat:** trend-following has a low win rate (~35–45%) and long flat/drawdown stretches
between the big trends — expected, not a defect; size for it.

---

## How this changes the architecture

S1–S7 proved the *signal panel* is a veto+geometry machine and the score is telemetry.
S8–S10 say the next edges are **not all signal-panel-shaped**:

- **S10** extends the panel (one more veto-only single-instrument scenario).
- **S8** adds a **cross-sectional / factor** layer — rank the universe, hold a book.
- **S9** adds a **carry** layer — accrue funding, delta-neutral.

That is the real design decision on the table: v0.9 was scoped as a seven-scenario
signal panel. The evidence is pushing toward a **three-layer** system — signals (S1, S2,
S10), a cross-sectional factor (S8), and carry (S9) — each with its own runner and P&L,
sharing the same engine and cost model. Worth deciding deliberately before building.

---

## Build order (recommended)

1. **S10 first** — it fits the existing contract, is fast, and A/Bs cleanly against S2.
   A quick win that confirms the momentum thesis a second way.
2. **S9 next** — the carry backtest is small (walk the funding series) and tests the
   single strongest documented edge; a positive result reshapes the project's ambition.
3. **S8 last** — the most machinery (cross-sectional runner + book P&L), the most
   regime risk, but the highest a-priori edge. Build it once S9's carry runner has
   proven the "beside-the-contract" harness pattern.

**And still gating everything:** none of S1/S2 (or these) has faced out-of-sample data.
The train/test harness remains the honest prerequisite before any of this is called
tradeable — it just now has more to validate.
