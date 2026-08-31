# Deliberate engine behaviour changes in v0.9

`test/golden/baseline.json` proved the ESM extraction byte-for-byte
behaviour-neutral against the legacy v8.2.0 engine. Every entry below is a
change made AFTER that, on purpose, which is why the authoritative target is
now `test/golden/baseline-v09.json`.

The rule for landing one: run `node tools/golden-verify.js --legacy` first and
read the diff. Every divergent field must be one the fix was meant to touch. If
an unrelated field moves, the change is bigger than it looks. Only then
`--rebaseline`.

---

## FIX-01 · `fvg.priceInFVG` was unsatisfiable

**Where:** `src/core/detectors.js` · `detectFVG`

**Defect.** Mitigation was computed as `closes.slice(i+1).some(c => inside gap)`,
and that slice includes the CURRENT bar. A gap that price is sitting inside was
therefore marked mitigated by that very fact — while `priceInFVG` only tests
*unmitigated* gaps. The flag could never be true.

*[measured]* 2,719 sampled BTCUSDT bars across 1h, 4h and 1d: **zero firings on
every timeframe**, exactly as the logic requires.

**Fix.** The mitigation scan stops before the current bar (`slice(i+1, n-1)`). A
gap filled earlier stays mitigated; price being in the gap right now is the
event, not the disqualification.

**Blast radius.** 22 of 245 golden records changed, and every divergent field
was FVG or downstream of it:

| field | effect |
|---|---|
| `analyze.fvg.priceInFVG` | `false` → `true` on 22 records |
| `analyze.fvg.all[]` | unmitigated set grows (8 → 9 on the sample record) |
| `score.mods[]` | **`Price in bull FVG zone +10pts` now fires** |
| `score.preSignal.maturity` | 45 → 53 on the sample record |
| `score.preSignal.reasons[]` | gains `Price inside FVG entry zone` |

The consequence worth noting: this was **not** only an S1 problem. A +10-point
score modifier and a pre-signal maturity contributor were dead in the live v0.8
panel for the same reason, and nothing reported it — the same class of silent
zero the audit found in C-03.

---

## Open, NOT fixed — `detectAbsorption` is structurally near-inert

**Where:** `src/core/detectors.js` · `detectAbsorption`

Not a logic defect: a conjunction that is simply too tight for higher
timeframes. It requires a volume spike ≥ 2.5× the 20-bar mean AND a body
< 0.35 ATR AND a prior 10-bar move > 0.5 ATR AND proximity to structure.

*[measured]* BTCUSDT, sampled bars:

| TF | n | vol spike ≥2.5× | small body | both | absorption fires |
|---|---:|---:|---:|---:|---:|
| 1h | 1424 | 89 (6%) | 773 (54%) | 14 (1%) | 4 (0.3%) |
| 4h | 1129 | 46 (4%) | 617 (55%) | 7 (0.6%) | **0** |
| 1d | 166 | 3 (2%) | 86 (52%) | 0 | **0** |

The binding constraint is the volume spike: as the timeframe rises, single-bar
volume outliers against a 20-bar mean become rarer, so the conjunction empties.

**Deliberately not changed.** Retuning 2.5× and 0.35 to make a bucket fire is
fitting a detector to a desired outcome, which is the failure mode this rebuild
exists to escape. It needs a designed decision — either a timeframe-aware
threshold derived from the volume distribution, or dropping
`absorptionAtExtreme` from S1's bucket list on higher timeframes — and either
way it is 12 points of S1's T3 denominator that currently cannot be earned.
