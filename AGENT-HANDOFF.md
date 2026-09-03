# AGENT-HANDOFF — Strategy Selector v0.9

Living handoff between agent sessions. **Read this at the start of a session;
update it at the end.** Newest log entry first. See `AGENTS.md` for the protocol.
(Project = **Strategy Selector**; **V.I.V.I.E.N.N.E.** = the AI analyst entity.)

---

## Current state (keep this block accurate)

- **Branch:** `master`. Last commit `abf3b08` (S4 gate resolved → parked). Working
  tree clean except this handoff + memory (committed next).
- **Phase:** **S1 DONE**, **S2 DONE** (veto-only, real edge). **S3 CLOSED — retired**
  (`tradeable:false`, proven anti-edge). **S4 CLOSED — PARKED** (`tradeable:false`):
  the strongest score-gate candidate in the project (order-flow ρ≈+0.20, gate beats
  baseline) but RESOLVED on 9 liquid majors — no gate clears the tradeable bar (best
  gated −0.121; the +0.17 on 3 majors was small-sample). Parked, NOT retired-as-loser
  — revisit via geometry/out-of-sample, not more scoring. **Architecture verdict now
  firm: scoring never yields a tradeable gate; edge is vetoes+geometry.**
  **Next: S5, or the out-of-sample harness.**
- **S1 headline:** vetoes+geometry carry the edge, score does not. `4h·LONG·limit`
  = +0.232R [0.060, 0.438], n=1192. SHORT dropped. `docs/S1-SCORING-DECISION.md`.
- **S2 headline:** veto-only, direction from the squeeze release, stop at the
  broken level, target = measured move, **market entry**. Survives nine-symbol
  pooling: 4h market E[R] **+0.241 [0.021, 0.468]**, n=365, two-sided.
  `docs/S2-FINDINGS.md`. Tool: `npm run s2`.
- **S3 headline:** veto-only, direction from the BB boundary being pressed
  (`bollingerPctB`), stop **beyond** the boundary, target = value (POC/mid). **No
  edge as specified — a significant ANTI-edge under market entry.** 4h market
  pooled-9 = **−0.126 [−0.229, −0.02]**; 1h majors −0.295 [−0.386, −0.203]; 4h
  limit +0.132 but CI crosses zero and one trade = 30% of R (mirage). **WR ~29%,
  not the doc's predicted 60–70% — the fade is run over 70% of the time.** Detail
  in `docs/S3-FINDINGS.md`. Tool: `npm run s3`.
- **Code:** `contract.js` has `signalModel` + `directions`. S1/S2/S3 all
  veto-only. New: `s3-range-mean-reversion.js`, `s3-geometry.js`, `run-s3.js`,
  `test/s3.test.js`. Also fixed `run-s3.js`'s CI verdict to report a NEGATIVE
  exclusion (a two-way `lo>0` test buried the anti-edge). Engine core untouched
  (`golden:verify` byte-identical); full suite **70/70**.

## Next actions

1. **Walk-forward / out-of-sample harness** — the real money-question gap, and now
   the highest-value work. S1/S2 are positive net of fees but thin at the lower CI
   bound (S2 +0.021R), funding uncosted, nothing faced held-out data. Split train/test
   by time; confirm S1/S2 survive. This is what stands between "backtest edge" and
   "tradeable" — more scenarios don't change that.
2. **S5 · Positioning Unwind** (doc §S5) — the next NEW scenario, the doc's most
   differentiated edge (funding/OI positioning). Likely needs funding + OI data not
   yet cached (the replay accepts funding/oi/ls providers — check what's available).
3. **S4 revisit (optional, research lead)** — S4 is parked, not dead. Its limit is the
   negative baseline, not the score. Untried levers: `--entry limit` (reclaim retest,
   better fills) and a partial-at-mid target. If geometry lifts the baseline, the
   already-strong gate might then clear zero. Only worth it if S4's setup is wanted;
   otherwise the score-gate question is settled.
4. **1h pooled S2 run** — still worth doing but heavy; run standalone.

### Done earlier this session (2026-09-03)
- **S3 built, then CLOSED/retired** (`tradeable:false`; precondition refuted;
  decide-s3-score → no rescue). `docs/S3-FINDINGS.md` + `docs/S3-SCORING-DECISION.md`.
- **veto-runner generalisation:** `tools/harness/run-veto-scenario.js`; run-s2/s3/s4
  thin wrappers. Commit `ae4972e`.
- **Data added:** intraday illiquid-alt cache (15m/1h/4h for the 9 alts) + 15m majors
  in `data/perp/` (git-ignored, regenerable).

## Open / carried-forward questions

- **Architecture:** v0.9 assumed score-then-gate for all 7 scenarios; the
  best-evidenced one is veto-only. Watch whether S2–S7 can gate at all, or whether
  the whole set is veto + geometry. This is the real open question of the rebuild.
- `detectAbsorption` too tight on 4h/1d (fires 0 there) — needs a TF-aware
  threshold decision, not a quiet retune. (S1-VALIDATION §2.)
- 1d is not calibratable (spec §9.2 predicted it).

## Open items / watch-outs

- `detectAbsorption` is a conjunction too tight for 4h/1d (fires 0 times there).
  Left alone deliberately — needs a timeframe-aware threshold decision, not a
  quiet retune. See S1-VALIDATION.md §2.
- 1d is not calibratable (455 trades across 9 symbols, everything spans zero) —
  as spec §9.2 predicted.

---

## Log

### 2026-09-03 — S4 Liquidity Sweep Reversal built — strongest gate candidate yet
- Built S4 end to end: `s4-liquidity-sweep.js` (`detectSweepReclaim` against sr
  clusters; direction from which pool was swept-and-reclaimed; vetoes V1 no-volume,
  V2 sweep-too-deep), `s4-geometry.js` (stop just beyond the sweep wick, target the
  opposite pool — best-in-set R), `run-s4.js` (thin wrapper), `test/s4.test.js` (11
  tests). Suite 86/86, golden byte-identical. Declared gap: live `forceOrder`
  liquidation feed absent in backtest → volume veto is the proxy. Commit `b71b4ec`.
- **S4 is the first scenario whose SCORE ranks hard.** 1h majors: baseline −0.224
  but the score bands are monotonic and the top is positive (40–50 = +0.234R, WR
  47%); order-flow scoring (absorption+choch+cvd) hits ρ≈+0.20 (S3 peaked +0.09).
  `decide-s4-score.js` (two-flag test): gates reliably BEAT the baseline (15m: every
  keep's lift CI excludes zero) but haven't cleared TRADEABLE — 1h best gated +0.17
  [−0.16, 0.55] @5% (positive point est, level CI spans zero, n=110); 15m baseline
  −0.403 too deep (best gate −0.129).
- **Pooling 12 symbols to grow n BREAKS the gate** (absorption is a liquid-name
  footprint, noise on illiquid alts). So grew the LIQUID sample instead: fetched
  BNB/XRP/ADA/LINK/AVAX/DOGE at 1h, re-ran on **9 majors**. **Resolution: the gate
  does NOT clear the tradeable bar** — best gated −0.121 [−0.20, −0.04]; the +0.234
  top band on BTC/ETH/SOL is not shared by the other six; the +0.17 on 3 majors was
  small-sample flatter. ρ holds at +0.20 and the gate beats baseline, but the level
  never crosses zero. Commits `1d59ecc`, `abf3b08`. `docs/S4-FINDINGS.md`.
- **S4 PARKED** (`tradeable:false`) — distinct from S3's retirement: strong ranker,
  tightest gate trends positive, limited by the negative BASELINE not the score.
  Revisit via geometry/out-of-sample, not more scoring.
- **Architecture verdict now firm:** S4 was the first genuine score-then-gate
  candidate — the mechanism WORKS (score ranks ρ+0.20, gate beats baseline) — and it
  is STILL not enough to lift a negative veto+geometry baseline positive. Across S1
  (score doesn't rank), S3 (ranks weakly), S4 (ranks strongly), **scoring never
  yields a tradeable gate.** The edge is vetoes+geometry; the score is telemetry.

### 2026-09-03 — S3 CLOSED: decide-s3-score → retired to telemetry
- Built `tools/decide-s3-score.js` (mirrors decide-s1-score, adds the two-flag
  test S3's negative baseline demands: BEATS baseline via paired-bootstrap lift CI,
  AND TRADEABLE via the gated set's own level CI clearing zero).
- **Verdict across all three real populations: no rescue.** illiquid·1h best gate
  −0.011 (break-even, CI spans 0); 4h pooled-9 no gate beats; illiquid·15m
  (n=10,086) the score genuinely RANKS (ρ≈+0.09, lift CIs exclude zero, best gate
  lifts +0.139) but the best gated E[R] is still −0.151 [−0.259, −0.034] — negative.
  The score is real; the fade is too deep for it to lift across zero.
- **Retirement made structural:** added a `tradeable` flag to `contract.js`
  (default true; validated boolean). A not-tradeable scenario still computes
  eligibility + geometry (stays measurable in backtests) but `scoreScenario` reports
  **RETIRED**, never TRIGGERED. S3 sets `tradeable: false`. Same discipline as
  `gates: null` — the proven loser can't emit a live signal. Tests +5 (75/75),
  golden byte-identical, S3 backtest unchanged (run keys on geometry, not state).
- **Architecture:** three scenarios, and the tradeable edge is in vetoes+geometry
  every time — S3 is the strongest form (score demonstrably ranks and still can't
  rescue an edgeless fade). Working conclusion hardening: scoring is telemetry, not
  a gate. `docs/S3-SCORING-DECISION.md`.

### 2026-09-03 — S3 illiquid-alt precondition tested (refuted) + veto-runner refactor
- **Precondition test.** The doc's core S3 claim is *fade illiquid alts, not liquid
  majors* (liquid majors show intraday momentum). Made "illiquid" objective by
  ranking all 526 USDT-M perps by quoteVolume (the metric the veto names): the 9
  majors sit in the top 7.6%; picked a 9-symbol illiquid basket ~10,000× smaller
  (RLC ZRX YFI KNC QTUM KSM BAND BAT XTZ, all listed 2020), fetched 15m/1h/4h.
- **Result — refuted for a tradeable S3.** 2×2 veto-only baseline (market entry):
  majors 1h −0.295 / 15m −0.483; illiquid 1h −0.116 / 15m −0.290 (every cell's CI
  excludes zero, negative; no outlier dependence). The doc got the **cross-section
  right and the timeframe backwards**: illiquid is consistently ~0.18R better than
  majors (both TFs — directionally confirms the veto), but 15m is ~0.18R worse than
  1h for both (refutes "lower TF is better"), and the two cancel. No cell is
  positive; best is illiquid·1h at −0.116. WR ~30% everywhere. Detail in
  `docs/S3-FINDINGS.md` addendum.
- **Refactor.** Collapsed run-s2/run-s3 into `tools/harness/run-veto-scenario.js`
  (both now thin wrappers). Verified byte-identical S2 output old-vs-new. Suite
  70/70. Commit `ae4972e`.
- **Net:** S3 is not tradeable veto-only on crypto-perp in any cell tested. Only
  `decide-s3-score` remains before retiring it.

### 2026-09-03 — S3 Range Mean Reversion built — fails its veto-only baseline
- Built S3 end to end: `s3-range-mean-reversion.js` (direction from the BB
  boundary via `bollingerPctB`; vetoes V1 trending/adx, V2 squeeze-release, V3
  BoS-against-fade, V4 volatile-regime, V5 range-too-shallow), `s3-geometry.js`
  (stop beyond the boundary, target = value POC/mid, reward floor lowered to 1.0R
  because reversion is a high-WR/low-R shape — declared, not fitted), `run-s3.js`
  (`npm run s3`), `test/s3.test.js` (13 tests). Full suite **70/70**, golden
  byte-identical (engine untouched).
- **Result: S3 has no edge as specified — a significant ANTI-edge under market
  entry.** 4h market pooled-9 = −0.126 [−0.229, −0.02]; 1h majors −0.295 [−0.386,
  −0.203]; 4h limit-retest +0.132 but CI crosses zero, n=248, one trade = 30% of
  total R (the S1-style mirage). WR ~29% everywhere vs the doc's predicted 60–70%
  — the fade is run over ~70% of the time. Detail in `docs/S3-FINDINGS.md`.
- **Runner fix:** `run-s3.js`'s veto-only-baseline verdict was a two-way `lo>0`
  test that reports a CI excluding zero on the NEGATIVE side as "includes zero" —
  it buried exactly S3's result. Now three-way (positive edge / negative anti-edge
  / includes zero). (run-s2.js still carries the two-way form; harmless there
  because S2 is positive, but worth folding into the runner generalisation.)
- **Architecture signal turns:** S1 and S2 were veto-only with a *positive*
  geometry edge; S3 is the first with **no geometry edge at all** as a filter. This
  is the first evidence a scenario might need its score to be tradable — or not be
  tradable. `decide-s3-score` (next action 1) is where that fork resolves.
- Not yet committed at time of writing (committed next).

### 2026-09-02 — S2 Compression Breakout built (veto-only, two-sided edge)
- Built S2 end to end: `s2-compression-breakout.js` (direction from squeeze
  release; vetoes V1 no-release, V2 weak-vol, V3 extended, V4 shallow-range),
  `s2-geometry.js` (stop = broken level, target = measured move), `run-s2.js`
  (`npm run s2`), `test/s2.test.js` (12 tests). Full suite 57/57, golden
  byte-identical (engine untouched).
- **Result:** survives 9-symbol pooling — 4h market E[R] +0.241 [0.021, 0.468],
  n=365, top trade 11%, two-sided (LONG +0.271 / SHORT +0.202). Contrast S1 whose
  market effect collapsed under pooling. Detail in `docs/S2-FINDINGS.md`.
- **Entry model settled:** market. The maker-retest run filled 0 of ~580 signals
  — breakouts run, they don't retest. Thesis-confirming, not a bug.
- **Architecture signal strengthens:** the two best-evidenced scenarios (S1, S2)
  are both veto + geometry, no scoring. Watch this across S3+.
- Not yet committed at time of writing (committed next).

### 2026-09-02 — branding rename + S1 scoring decision (#2, #3, #4)
- **Branding:** project renamed **Strategy Selector**; V.I.V.I.E.N.N.E. is the AI
  analyst entity, not the project. Updated `package.json` (name
  `strategy-selector`), `CLAUDE.md`, `AGENTS.md`, this file, and memory.
- **Decision #2 (score vs veto-only):** built `tools/decide-s1-score.js` — paired-
  bootstrap test of "does a percentile gate beat taking everything?" on the R4 4h
  LONG limit population. Result: **no** — three-bucket ρ falls to +0.058 on
  LONG-only, composite +0.112, t3Norm +0.104, and every gate's lift CI includes
  zero. → S1 is a **pure veto filter**.
- **Decision #4 (SHORT):** baseline −0.118 [−0.204, −0.028]; scoring can't rescue
  a negative-mean population. → **LONG-only.**
- **Decision #3 (T2 inverted):** superseded for S1's live path (veto-only doesn't
  blend tiers); kicked up to an architecture question.
- **Code:** added `signalModel` + `directions` to `contract.js`; S1 now
  `signalModel:'veto-only'`, `directions:['LONG']`. New `test/contract.test.js`
  (11 tests). Full suite 45/45, `golden:verify` byte-identical (engine untouched).
- **Docs:** `docs/S1-SCORING-DECISION.md` written; `S1-VALIDATION.md` banner-linked
  as resolved; `AGENTS.md` rule 1 now carries the veto-only-until-proven precondition.
- **Not yet committed.** **Next:** commit, then start S2.

### 2026-09-02 — session bootstrap
- Reviewed status at user request; project had no memory or agent docs.
- Created persistent memory and the `CLAUDE.md` / `AGENTS.md` / `AGENT-HANDOFF.md`
  doc set. No code changes; working tree clean at `8d199d3`.

### 2026-08-31 — R1→R4 calibration loop (pre-existing, reconstructed from git)
- Built S1 harness (geometry, trade simulator, replay), ran R1 calibration, then
  R2/R3 pooling and R4 across nine symbols; wrote the findings and validation
  docs. Fixed `fvg.priceInFVG` (unsatisfiable — dead detector that had silently
  scored +10pts in live v0.8) and restored the 0.30-ATR risk floor the rewrite
  dropped. Ended at the verdict commit `8d199d3`.
