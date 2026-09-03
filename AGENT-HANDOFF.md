# AGENT-HANDOFF — Strategy Selector v0.9

Living handoff between agent sessions. **Read this at the start of a session;
update it at the end.** Newest log entry first. See `AGENTS.md` for the protocol.
(Project = **Strategy Selector**; **V.I.V.I.E.N.N.E.** = the AI analyst entity.)

---

## Current state (keep this block accurate)

- **Branch:** `master`. Last commit `ae4972e` (veto-runner refactor). Working tree
  clean except the S3-FINDINGS addendum + this handoff (committed next).
- **Phase:** **S1 DONE**, **S2 DONE** (both veto-only, real edge). **S3 (Range
  Mean Reversion) built — FAILS its veto-only baseline, and the illiquid-alt
  precondition that might have rescued it is REFUTED** (tested this session across a
  genuinely illiquid nine-symbol basket at 1h + 15m). Next: `decide-s3-score` (the
  first such experiment with a *negative* baseline) — expected to retire S3, but the
  rigorous way to close it.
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

1. **`decide-s3-score`** — the warranted next experiment, and the first to reach a
   *negative* veto-only baseline. Hypothesis: does a gate on `reversalCandle`
   (± `vwapStretch`, the consistent positive discriminators across every cell) beat
   the veto-only baseline with a paired-bootstrap lift CI excluding zero? The bar is
   high (baselines run −0.12 to −0.29), so the honest expectation is it retires S3 —
   but it closes the scenario rigorously and answers the architecture question head
   on. Model it on `tools/decide-s1-score.js`. See `docs/S3-FINDINGS.md` addendum.
2. **If S3 retires, start S4 (Liquidity Sweep Reversal)** — the next scenario in the
   research doc (§S4), and the one that finally puts `absorption` to work. Same
   veto-only precondition.
3. **1h pooled S2 run** — still worth doing but heavy; run standalone.

### Done this session (2026-09-03)
- **DONE — veto-runner generalisation** (was next-action 3): extracted
  `tools/harness/run-veto-scenario.js`; run-s2/run-s3 are thin wrappers. Verified
  byte-identical S2 output old-vs-new. Commit `ae4972e`.
- **DONE — illiquid-alt precondition** (was next-action 2): fetched a
  quoteVolume-ranked illiquid nine-symbol basket (RLC ZRX YFI KNC QTUM KSM BAND BAT
  XTZ) at 15m/1h/4h and ran the 2×2. Refuted — see the S3-FINDINGS addendum. The
  intraday alt cache (15m/1h/4h for those 9) now exists in `data/perp/`.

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
