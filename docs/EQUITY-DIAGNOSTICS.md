# Stock track P1 — does the venue track the tape?

_2026-10-11 · `npm run equity:diag` (`tools/equity-diagnostics.js`) · universe us-eq-v1, all 60 tickers ·
each perp from its Binance listing (2026-01-28 at the earliest) to 2026-10-09 · Alpaca SIP
5-minute bars against Binance USDT-M TradFi perp 5-minute klines, matched on the bar open.
Raw output is in `results/equity-diagnostics.json` (git-ignored)._

**Question.** The stock track researches on the US tape (Alpaca SIP, from 2016) but trades
Binance TradFi perps (from 2026). Is a signal computed on the tape a fair stand-in for a
trade on the perp, and what does the perp add in cost or risk?

**Answer.** During regular hours, yes, and closely. The perp tracks the tape bar for bar,
carries a small, consistent premium, and neither leads the other. Its risks are elsewhere:
the funding tail on crypto-linked names, corporate actions in its price history, and thin
pre-market trading.

## 1. Tracking in regular hours

Medians across the 60 tickers:

| measure | value | reading |
|---|--:|---|
| 5m return correlation, perp vs tape | **0.985** | The same price path. 54 of 60 are ≥ 0.95. |
| \|basis\| (perp last vs tape last, same bar) | **9.3 bp** | A small premium. |
| basis p05 … p95 | −2.6 … +20.0 bp | The perp is **above** the tape in all 60 (median basis > 0 everywhere). |
| lead/lag correlation at one bar | −0.004 / +0.015 (max \|·\| 0.097) | Neither leads. There is **no free signal** in the perp-vs-tape lag at 5m. |
| perp 5m range ÷ tape 5m range | 0.94 (0.80–1.00) | The perp's bars are slightly calmer: fewer outlier prints. |

The six weaker trackers (correlation < 0.95) are BNC 0.83, GME 0.87, PENG 0.91, LLY 0.92,
NOK 0.95, and CRWD (see §4). These are thin perps, or names whose tape is dominated by a
few venues.

**Consequence for P2.**
- Backtesting on SIP and trading on the perp is sound for regular-hours entries and exits.
- Add the measured premium as a cost. A long buys about 9 bp rich and sells about 9 bp
  rich, so it mostly cancels round-trip. The variation of the basis (its p05–p95 spread
  of about 23 bp) is a slippage term to charge.

## 2. Pre-market (04:00–09:30 ET)

| measure | value |
|---|--:|
| 5m return correlation | **0.85** |
| \|basis\| | 11.4 bp |

The tape is thin before the open, and so is the perp. A strategy that triggers on
pre-market bars inherits that noise. Prefer regular-hours triggers, or require confirmation
after the open.

## 3. The open

| measure | value |
|---|--:|
| median \|overnight gap\| (stock open vs previous close) | **184 bp** |
| perp move, previous close → bar before the open, vs that gap: correlation / slope | **0.999 / 1.00** (weekdays and weekends alike) |
| median miss \|gap − perp pre-move\| | **8 bp** |

By 09:30 the perp has already priced the gap, because it trades through the pre-market
session. That rules something out: **the perp's pre-open move is not a forecast of the gap,
it IS the gap.** A "perp predicts the open" strategy has nothing to harvest here. The gap
itself is large, though: a median of 1.8%, which is larger than a typical intraday stop.
That is why the intraday-only rule matters. An overnight hold would mostly be gap risk.

## 4. Corporate actions: the perp's history is NOT split-adjusted

CRWD split 4:1 effective 2026-07-02. Alpaca's bars are split-adjusted, but Binance's perp
klines are not: for the 17 trading days before the split the perp sits at **4.00×** the
adjusted tape. The tool now flags any day whose median perp/tape ratio is off by more
than 5% and excludes it, counted in `corporateActionTickers`. CRWD is the only ticker
affected in this window.

**Consequence.** Never compute indicators on raw perp history across a corporate action.
The research data is Alpaca (adjusted). Any live indicator that reaches back over a split
date has to be rebased.

## 5. Liquidity

- 55% of the perp's quote volume trades inside regular hours (31–67% by ticker). The rest
  trades in pre-market, after-hours and the 24/7 off-hours.
- The off-hours share is real activity, but it carries no tape.

## 6. Funding

| measure | value |
|---|--:|
| median \|rate\| per settlement | **0.0000%** |
| settlements with a nonzero rate | 31% |
| mean rate per 8h, by ticker | −0.006% … +0.054% (median +0.005%) |
| settlements with \|rate\| ≥ 0.10% | **871 of 28,270 (3.1%)**, of which 215 at 16:00 UTC |
| largest | **2.0% (the cap)** on BNC and MSTR; 1.9% COIN; 1.7% CRCL; about 1.1% HOOD and EWY |

- Settlements are at 00/08/16 UTC. **16:00 UTC is inside US regular hours** (12:00 ET in
  summer, 11:00 in winter), so most intraday holds can cross one.
- At the cap Binance also settles **hourly**: there are a few dozen off-schedule
  settlements at 20–23 UTC, which overlaps the afternoon session in winter.
- The typical cost is negligible. The tail is not. With a 1% stop, a 2% settlement is
  **−2R in one print**. The tail clusters in crypto-linked equities: BNC (95 large
  settlements), MSTR 60, CRCL 58, COIN 48.

**Consequences.**
- The Order Ticket now shows the next settlement, its rate and its estimated dollar cost,
  with a warning when \|rate\| ≥ 0.05% falls inside the hold. This is
  `fundingExposure`, and it is tested.
- P2 must charge funding on every simulated hold that crosses a settlement, using
  `tools/lib/funding.js`.
- Before the backtest, decide whether crypto-linked names (BNC, MSTR, CRCL, COIN, BMNR,
  HOOD) need a funding veto. That decision is a diagnosis, not a fit.

## What this does NOT say

- Nothing about whether any strategy has an edge. That is P2.
- The perp's history is at most nine months, one regime. These tracking numbers describe
  2026, not the 2016–2025 tape the research will use.
- Spread was not measured historically. Stock Recon shows the live book spread; measure it
  across a few regular sessions before fixing a slippage number.
