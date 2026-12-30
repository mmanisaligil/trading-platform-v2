## 1. Code review

**No material fault remains for the counted test.**

- Clock conversion and month selection are correct. Independent linear searches matched every selected test-period quote, including the two May 1 dates requiring April files.
- The revised fallback restores two training turns and 47 exits. Christmas 2023 now closes 25.120 seconds late.
- The 1:2:1 quantities, spread weighting and 1.40 bp total commission are correct. Normalizing each leg separately introduces a negligible approximation versus exact fixed-dollar cash arithmetic. Mean absolute difference was 0.0067 bp in training.
- Two latent defects remain in `fixing.js:94–123`. Waiting cannot cross a file boundary, and `end` records the scheduled exit even when execution is delayed. Neither affects these counted observations.
- Update the obsolete 819-day training claim in the header.

## 2. Is the reversal executable?

I reproduced **805 trades, gross 4.70 bp**, six-day block-bootstrap 95% CI [3.60, 5.81].

| At 09:55:01 | Training | 2012–14 |
|---|---:|---:|
| Available contemporaneous quotes | 803 | 210 |
| Median age | 277 ms | 213 ms |
| 90th percentile age | 6 s | 547 ms |
| Median spread | 4 pips | 2 pips |
| Mean spread | 3.20 pips | 1.89 pips |

Mean midprice in bp relative to 09:55:01, each successive second, 796 days with continuous acceptable coverage:

```text
54:50–59  -.11 -.10 -.04 -.03 -.03 -.02 -.03 -.06 -.07 -.11
55:00–09  +.02  .00 -.16 -.26 -.36 -.44 -.50 -.54 -.55 -.59
55:10–19  -.60 -.60 -.59 -.60 -.62 -.61 -.62 -.62 -.61 -.62
55:20–29  -.63 -.65 -.64 -.68 -.69 -.68 -.69 -.71 -.69 -.66
55:30     -.66
```

The spread barely changes. On 275 days with recently changed quotes at both endpoints, selling ten seconds later loses **1.34 bp [0.95, 1.75]** using actual bids.

The reversal looks genuine. Executability remains uncertain. In 2012–14, taking the next recorded bid instead loses 0.23 bp [0.08, 0.37], retaining 0.77 bp [0.47, 1.07] of the timing advantage. These are indicative, second-sampled quotes. Earlier timestamps are also predominantly whole seconds.

## 3. Forecast

I discount training gross to 4.3 bp for selection and persistence uncertainty.

| Period | Measured costs | Forecast net |
|---|---:|---:|
| 2015–19 | 2.28 bp | 2.02 bp |
| 2020–24 | 2.38 bp | 1.92 bp |

**Chance of passing all three marks: approximately 27%**, interpolating your supplied probabilities. Additional execution slippage lowers the live expectation.

No test-period returns or directional statistics were calculated.

## 4. Verdict

**Lock unchanged.** The timing advantage survives the fresh-quote challenge. Treat a pass as replication evidence, with executable fills still requiring independent validation.