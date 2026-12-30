**Verdict: Change one thing before locking.** A missing exit must never erase a position already entered.

I checked all 264 monthly files through December 2024. All four unit tests pass. I calculated no test-period returns or directional results.

## 1. Code and data faults

**Clock confirmed.** I compared the unsigned high-to-low midprice range during 09:54 Tokyo against the alternative hour on bank days when American and European daylight-saving calendars disagree.

| Years | Correct clock wins | Median range, correct vs alternative |
|---|---:|---:|
| 2003–14 | 107/145 | 3.00 vs 1.60 pips |
| 2015–18 | 55/60 | 2.75 vs 0.80 |
| 2019–24 | 87/97 | 3.75 vs 1.45 |

The 2019 switch is convincing. The loader's header still describes the older clock convention.

**The serious fault is retrospective exclusion.** `fixing.js:101` and `run.js:37` discard trades without an acceptable exit.

| Period | Scheduled | Missing entry | Missing exit only |
|---|---:|---:|---:|
| Training | 860 | 10 | 49 |
| 2015–19 | 359 | 2 | 0 |
| 2020–24 | 358 | 0 | 1 |

On Christmas 2023, the entry quote was 16 milliseconds old, with an 11-pip spread. The exit quote was 68 seconds old. The trade disappears. Another quote arrived 25 seconds later.

Other findings:

- Japanese holiday adjustments, duplicate payment dates and month boundaries look correct. Christmas remains a Japanese banking day despite poor international liquidity.
- Every October from 2019 contains an exactly repeated hour, violating binary search's sorting assumption. Independent sorted lookup produced identical selections throughout.
- Early quotes look partly synthetic. December 2003 had 90% consecutive unchanged quotes. Several years have almost fixed spreads. Seven accepted training exits had unchanged quotes exceeding 60 seconds.
- Bid/ask arithmetic is correct. The loader's minimum/maximum repair conceals original crossed quotes. Last-per-second sampling also loses some executable updates.
- The lock excludes the loader and underlying data. Freeze their versions before counting.

## 2. Independence

The stated exit and payment-day selection used training data. I cannot independently establish the selection chronology. Test-period volatility informed clock reconstruction, a defensible data correction.

The overlapping outside studies influenced expectations and potentially rule selection. A pass would replicate an existing finding on another feed. The 33-test adjustment cannot account for unpublished outside experiments or selection among published results.

## 3. Retail costs

Observed median entry spreads were 0.5 and 0.6 pip respectively. HistData cannot establish executable retail prices.

Illustrative round-trip costs at USDJPY 125, before slippage:

| Broker type | Cost |
|---|---:|
| Raw spread, 0.2–0.6 pip plus $7 per $100,000 | 0.86–1.18 bp |
| Commission-free, 1–2 pip marked-up spread | 0.80–1.60 bp |
| $2 minimum commission each way | 4–20 bp on $10k–$2k positions, plus spread |

The 0.7 bp commission is correct for proportional $7 pricing. Account equity and position size differ. Allow another 0.1–0.3 bp for execution uncertainty. These are estimates, since repository evidence cannot verify broker fills.

## 4. Forecast and probability

I reproduced **801 training trades, versus 775 claimed** in `fixing.js:9`. Gross mean 2.12 bp, six-trade bootstrap 95% interval 1.44–2.81, standard deviation 9.83, t=6.03. Historical net was −1.70 bp because old spreads were enormous.

My forecast discounts gross performance by roughly 10% for selection.

| Period | Forecast arithmetic | Net bp |
|---|---|---:|
| 2015–19 | 1.90 − 0.46 − 0.70 | 0.74 |
| 2020–24 | 1.90 − 0.47 − 0.70 | 0.73 |

With 350 trades each, estimated error is 9.96/√350 = 0.53 bp. Training-based critical values imply required means around 0.89, 1.39 and 1.14 bp respectively.

Across 100,000 simulated pairs of training-block samples, approximately 40% clear the first mark, 12% the second and **4.9% all three**. Without the selection discount, roughly 12%. These forecasts exclude additional slippage.

## 5. Lock decision

Keep the entry rule. When the exit quote is stale, cover at the first subsequent ask. This restores all 49 omitted training trades, moving training gross from 2.12 to 2.17 bp.

Then lock it as a replication experiment.