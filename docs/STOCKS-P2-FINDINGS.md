# Stocks P2: findings

**Run 2026-12-28**, against the registration in [STOCKS-P2-SPEC](STOCKS-P2-SPEC.md) (SHA-256 `f55b3e27c7e4…`, frozen
before any strategy had seen real data). Tool: `npm run equity:p2 -- --slippage 3`.

**None of the three candidates passes. There is no stock strategy to trade or to forward-test yet.** The holdout
(2025-01-01 to 2026-12-24) was not opened and stays usable for a new idea.

> **Correction 2026-12-29.** The $50 account replay had no margin check and freed a slot one bar too early. With both
> fixed, the account ends at **$9.74 (E1), $9.86 (E2) and $33.66 (E3)**. All three still lose, so the verdict stands.
> `node lab/proof.js` reproduces the figures.

## Result

Research sample 2016-01-04 to 2024-12-31, 60 tickers, after fees and 3 bp slippage. R is the planned risk of one trade.

| | trades | mean R | 95% interval | random entries | p against random | long | short |
|---|--:|--:|---|--:|--:|--:|--:|
| **E1** opening-range breakout | 7,758 | −0.073 | [−0.095, −0.048] | −0.086 | 0.08 | −0.055 | −0.090 |
| **E2** relative-strength pullback | 3,626 | −0.124 | [−0.160, −0.089] | −0.126 | 0.44 | −0.095 | −0.155 |
| **E3** gap continuation | 1,896 | −0.024 | [−0.074, +0.030] | −0.099 | **0.004** | +0.001 | −0.055 |

| Pass mark (all six needed) | E1 | E2 | E3 |
|---|:-:|:-:|:-:|
| Mean R and its interval above zero | no | no | no |
| Beats random entries, p < 0.0167 | no | no | **yes** |
| Deflated Sharpe at least 0.95 | no | no | no |
| Positive in 6 of 9 years | 0 of 9 | 0 of 9 | 4 of 9 |
| Positive at 1.5 times the costs | no | no | no |
| The $50 account ends above its start | no | no | no ($32) |

E1 and E2 would have lost the whole $50. The replay lets the balance go below zero, so it ends at −$161 and −$105.

The variants, which can't pass, say the same. Eight of the nine trials are negative. E3 with a gap of at least 1 ATR is
the exception at +0.030 [−0.043, +0.102] over 729 trades: not distinguishable from zero, and the best of nine by
construction.

## What it means

- **E1 and E2 carry no usable signal.** Their loss is about what random entries with the same stops lose, and that loss is
  the cost of trading.
- **E3 has a real but small signal.** It beats random entries by 0.075R a trade. Costs are 0.099R a trade. Continuing
  after a gap is real in this sample and too small to pay for a market entry at these stops.
- **Costs decide everything at this size.** A losing round trip costs 0.16% of the position, against a typical risk of 1.5
  to 2.7%.
- The universe is today's popular names, which flatters long trades. Even so, no main version made money.

## Checks on the result

- **Independent rebuild.** E1 and E3 were written again in Python from the text of the spec, sharing no code. After the
  fix below, the E1 trades are the same one for one (7,758), and E3 gives the same count and mean R (1,896, −0.0241).
  E2 was not rebuilt.
- **One bug found that way, and fixed.** The code refused days with exactly 90% of their bars, which the spec allows
  (0.1 × 10 is stored as slightly less than 1). It cost six E1 trades and three E2 trades. Both runs are kept in
  `results/`; every verdict is the same in both.
- **Slippage** was fixed at 3 bp in `results/equity-p2-runlog.txt` before the first run. The median half-spread was
  0.92 bp when the number was fixed (97 samples, 20:10 to 20:50 UTC) and 0.94 bp by the close. Fourteen of the 60 tickers were above 2 bp, the worst
  about 8, so 3 bp flatters those names. The open, when E1 trades, was not sampled.
- **The six crypto-linked names** (mean R against the rest): E1 −0.046 and −0.074, E2 −0.158 and −0.122, E3 −0.115 and
  −0.019. They have few trades (E3 only 99), so the differences are within noise. This doesn't settle the funding veto.

## What must not happen next

- No retuning of E1, E2 or E3 on this sample. The numbers above are now known, so any adjustment would be fitted to them.
- No look at the holdout for any of them.

## What could come next (needs its own registration)

E3 is the only lead. An idea worth registering has to change the cost, not the threshold: for example a resting limit
entry, which pays 0.02% instead of 0.05% plus slippage. The crypto track is a warning here: limit entries filled mostly
on the trades that went on to fail ([S1-VALIDATION](S1-VALIDATION.md)). Such a test would count as new trials on top of the
49 already charged.
