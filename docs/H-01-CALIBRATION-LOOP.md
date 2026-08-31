# Closing the calibration loop — H-01 / C-06 measured

**Date:** 2026-08-31
**Reproduce:** `npm run divergence -- --symbol BTCUSDT --tf 1h --from 2025-01-01`
**Raw output:** `results/divergence_BTCUSDT_1h_2025-01-01.json`

The v0.8 audit found that the backtest did not run the system that trades, and
measured the combined gap at **25.8 % of bars** disagreeing on `signalState` —
while noting the figure was probably an understatement, because it passed `null`
HTF data to both sides and so hid C-06 entirely.

This is that measurement redone on the v0.9 core, **one factor at a time**, over
14,586 BTCUSDT 1h perp bars (2025-01-01 → 2026-08-31).

## Reference

v0.9 live-faithful: perp klines · unified `ANALYZE_OPTS` · live 300-bar window ·
keyed HTF with a synthesised forming bar.

```
states   CHOP 2992 · HUNT 5081 · FORMING 4935 · CONFIRMED 868 · WAIT 577 · WATCH 125 · EXTENDED 8
regimes  NORMAL 7247 · LOW 4266 · ELEVATED 2299 · CHAOS 774
```

## Divergence by factor

Each row changes exactly one thing from the reference. `state` is the share of
bars where `signalState` — the thing the panel renders and the trader acts on —
comes out different.

| Factor | What v0.8's harness did | state Δ | dir Δ | Δscore \|mean\| | range |
|---|---|---:|---:|---:|---|
| **opts** | `useCrossEvents`/`useWyckoff` off "for speed" | **30.0 %** | 0 | 0.68 | −10 … +5 |
| **market** | spot klines (`api/v3`) instead of perp | **11.6 %** | **205** | 1.61 | −60 … +69 |
| **htfShape** | raw `analyze()` result as `htfData` (C-06) | 5.5 % | 0 | 6.90 | −14 … +19 |
| **window** | growing `slice(0, i+1)` vs live's 300 bars | 1.4 % | 0 | 0.16 | −15 … +15 |
| **htfTime** | completed HTF candle (lookahead) | 0.3 % | 0 | 0.40 | −32 … +23 |
| **combined** | all five — the actual v0.8 harness | **34.6 %** | 205 | 2.44 | −60 … +65 |

**The combined gap is 34.6 %, not 25.8 %.** The audit predicted its own figure was
low for exactly the reason confirmed here: C-06 was invisible with HTF nulled on
both sides.

### What the ordering changes

1. **`opts` is the dominant term, at 30 %.** Two flags, disabled with the comment
   *"expensive — O(n²) cross detection, off for speed"*. [measured] the real cost
   on the extracted core is **0.05 ms/bar** — 0.52 with everything on against 0.47
   with both off, or about two seconds across a 44,000-bar run. One bar in three
   was classified differently to save two seconds. The audit's own L-07 had
   already established that the actual batch cost is `detectBBKCSqueeze`, which
   both profiles left enabled.

2. **`market` is the only factor that changes direction** — 205 bars resolve to a
   different side, with a score range of −60 … +69. Spot and perp differ most in
   volume, and volume drives `volRatio`, `calcPoCFull`, `calcCVD`,
   `detectAbsorption` and `detectWyckoff`. On a sampled 1h bar, perp volume ran
   ~10× spot.

3. **C-06 is total, as claimed.** The HTF bucket fires on **10,033 of 14,586 bars
   (68.8 %)** with the correct keyed shape and on **0 of 14,586** with the raw
   `analyze()` result. Not "rarely" — never. Every `htfReq` value in `TFC`, carried
   since v5.1, has been inert in production.

4. **The growing window matters less than expected (1.4 %).** It is still wrong —
   live analyses exactly `TFC[tf].candles` trailing bars and every EMA/RSI/ATR/ADX
   is a recursion seeded at the start of its input — but it was not a major driver
   of disagreement. Fixing it is worth doing chiefly because it makes the run O(n)
   instead of O(n²): the reference pass over 14,586 bars takes **10.3 s**.

5. **The HTF lookahead is small in aggregate (0.3 %) and real in the tail**
   (−32 … +23). v0.8 fed the *completed* higher-timeframe candle that the primary
   bar sits inside — up to four hours of future price on every 1h bar. The replay
   reconstructs what live actually sees instead: closed HTF bars plus a forming
   bar aggregated from the primary bars closed inside it.

## Consequence for the calibration lineage

Every `minConf`, `minConfShort`, `atrMult`, `entryBandMult` and `beMult` in `TFC`
was fitted in the left-hand column and executed in the right-hand one. They remain
provisional. They are not a starting point for S1's gates either — S1 scores a
different bucket set over derived denominators behind eight vetoes, so its five
numbers come from runs R1–R4 and from nowhere else.

## Data admissibility

- **Perp** (`data/perp/`) — the only market admissible for gate calibration.
  Fetched BTC/ETH/SOL at 1h/4h/1d from 2020-01-01: 169k 1h bars, **zero gaps,
  zero duplicates** across all nine series. USDT-M futures launched Sept 2019, so
  history before ~2020 does not exist at any price.
- **Spot** (`data/spot/`, and the whole `01 - Engine Backtesting v2/historical-data`
  archive reaching back to 2015) — structure and regime sanity checks only. Never
  a threshold.
- The golden-master fixture corpus still points at the old spot archive on
  purpose: it proves legacy-vs-extracted equivalence, where the market is
  irrelevant and the bytes must never move.
