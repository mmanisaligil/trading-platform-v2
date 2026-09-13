# AGENT-HANDOFF — Strategy Selector v0.9

Living handoff between agent sessions. **Read this at the start of a session;
update it at the end.** Newest log entry first. See `AGENTS.md` for the protocol.
(Project = **Strategy Selector**; **V.I.V.I.E.N.N.E.** = the AI analyst entity.)

---

## Current state (keep this block accurate)

- **Branch:** `master`. Last commit = the Tier-A regime/portfolio build (after `5fe8459`
  handoff-pointer, `2e6c553` rolling+cost). Working tree CLEAN. Read order: `CLAUDE.md` →
  this file → memory.
- **TIER-A IMPROVEMENT (regime layer + allocator) DONE** (`docs/PORTFOLIO-FINDINGS.md`,
  `tools/harness/regime-layer.js`, `tools/portfolio.js`). See [[regime-portfolio-verdict]].
  User picked Tier-A items 1+2 from the "how to improve the system" menu.
  - **Regime layer:** tags every trade with volatility (engine `computeRegime`, verbatim)
    + trend (harness 50/200 EMA stack). Engine regime is volatility-only — trend lives in
    the harness to keep golden intact.
  - **Diagnostic payoff (overturned an assumption):** S1's CHOP trades (E 0.127) BEAT its
    BULL trades (0.063), fires 0 BEAR; S2's edge concentrates in BEAR (0.33)/CHOP (0.28),
    weak in BULL (0.07).
  - **Allocator verdict:** equal-risk S1+S2 combination does NOT beat S2 alone OOS (combined
    test ~0.12 spans 0 vs S2 test 0.39 ✓). My regime-GATE slightly hurt (dropped S1's better
    CHOP trades); naive union is as good/better and smoother (16/20 rolling windows +).
    Diversification buys consistency, not peak return.
  - **Next (a-priori, forward-test not fit):** S2-core + S1-satellite, RISK-weighted
    (inverse-vol / regime-sizing / fixed 2:1), never equal risk. Let the forward paper test
    set the ratio.
- **TIER-A item 3 (STAT HARDENING) DONE — S2 does NOT survive the search**
  (`docs/STAT-HARDENING-FINDINGS.md`, `tools/stat-harden.js`). See [[stat-hardening-verdict]].
  Deflated Sharpe: S2 per-trade Sharpe 0.107 < null-max SR0 0.117 even @N=8; DSR 0.42→0.03
  (N=8→100). Multiple-testing: raw p 0.0246 but Bonferroni×8=0.197, not BH-FDR-sig. S6 tied
  with S2; S3/S7/S4 correctly p≈1.0. **"S2 confirmed edge" was OVERSTATED — treat as an
  unconfirmed HYPOTHESIS, forward-test, don't deploy.** Capstone of the central finding.
- **RISK-WEIGHTED ALLOCATOR DONE** (`docs/RISK-ALLOCATOR-FINDINGS.md`, `tools/risk-allocator.js`).
  Monthly streams, weights fit on train→test. Test Sharpe: S2 1.33, inverse-vol(S2 77/S1 23)
  1.19, equal 0.71, S1 0.18. Risk-weighting BEATS equal-weight OOS but NOT S2 alone — S1's
  correct satellite weight ≈0. 32 test months → CIs huge, ranking suggestive not decisive.
  Keep inverse-vol as the method; book is S2-dominant; S1 is a regime overlay at most.
  - **Remaining improvement menu (unbuilt):** Tier B (new data/signal families), Tier C
    (live/paper plumbing), and stricter stats follow-ups (equity-curve DSR, block bootstrap,
    purged-embargoed CV / PBO).
- **ROLLING WALK-FORWARD + HONEST COSTS DONE — two inversions** (`docs/WALK-FORWARD-FINDINGS.md`
  rolling section, `docs/COST-MODELING-FINDINGS.md`, `docs/PAPER-TEST-PROTOCOL.md`).
  New offline tools (none touch the golden engine): `tools/walk-forward.js --rolling`
  (overlapping CALENDAR windows), `tools/rolling-carry.js` (S9 settlement series),
  `tools/funding-cost.js` (funding charged over each hold), `tools/paper-monitor.js`
  (pre-committed GO/WATCH/KILL). See [[rolling-cost-verdict]].
  - **S9 carry FLIPPED negative.** The +0.75%/yr "still positive OOS" was a split-point
    artifact: the 4 most recent 1y calendar windows are NEGATIVE even at base 0.25%
    cost; a realistic 0.5% hedge round-trip → −1.06%/yr Sharpe −2.5. **NOT tradeable on
    current data** (was a real 2021–23 edge, arbitraged away).
  - **S1 vs S2 ranking INVERTS by regime.** Rolling: S2 is a hump (18/20 windows +, only
    2 CI-clear, trailing year soft +0.05); S1's sign flips 10↑/10↓. Paper-monitor on the
    **trailing 6mo: S2 = KILL (−0.303), S1 LONG = GO (+0.222)** — reverse of the 5y pool.
    S1 is in a hot trend regime NOW.
  - **Funding-holding cost real but small** (short holds): S2 −0.006R, S1 LONG −0.022R
    (0.073→0.051, still spans zero). Doesn't flip either.
  - **Standing verdict:** no scenario is a clean always-on cost-proof edge on CURRENT
    data. S2 sturdiest-but-quiet, S1 regime-only (hot now), S9 dead. **Next evidence must
    be FORWARD** — paper-test S1 & S2 per `PAPER-TEST-PROTOCOL.md`, allocate by regime.
    Backtesting is exhausted.
- **Earlier walk-forward (split-based, superseded reading above):** train <2024 vs test
  ≥2024 gave S2 +0.39, S1 spans zero, S9 +0.75%. The rolling view refined all three.
- **Phase: TEN SCENARIOS BUILT (S1–S10).** Signal panel S1–S7 + momentum family
  S8–S10. **The one real edge is S9 funding carry** (structural, delta-neutral) — and
  even it decays out-of-sample. Everything directional is tradeable-thin (S1/S2) or
  worse. Full per-scenario table below; the momentum family:
  - **S8 Cross-Sectional Momentum** (factor layer, `xsection.js`) — weak: +15.9%/yr
    but Sharpe 0.25 (OOS 0.19), spec-fragile, shorts illiquid alts. Out of scope for
    an 18-name universe (needs 100+). `docs/S8-FINDINGS.md`.
  - **S9 Funding Carry** (carry layer, `carry.js`) — **the one real NEW edge:** full
    +8.1%/yr Sharpe 3.25, but OOS 2024–26 +0.75%/1.40 (decayed). `docs/S9-FINDINGS.md`.
  - **S10 Trend Breakout** — marginal (4h +0.055), parked. `docs/S10-FINDINGS.md`.

  **The signal panel (S1–S7):** two tradeable, five closed —

  | scenario | model | status | headline |
  |---|---|---|---|
  | S1 Trend Continuation | veto-only, LONG | **TRADEABLE** | 4h·LONG·limit +0.232 [0.060, 0.438] |
  | S2 Compression Breakout | veto-only, 2-sided | **TRADEABLE** | 4h market +0.241 [0.021, 0.468] |
  | S3 Range Mean Reversion | veto-only | RETIRED | anti-edge; precondition refuted; no gate |
  | S4 Liquidity Sweep | veto-only | PARKED | strongest score-ranker (ρ+0.20), gate never tradeable |
  | S5 Positioning Unwind | veto-only | PARKED | untestable in full; funding subset no edge |
  | S6 Break & Retest | veto-only | PARKED | 4h +0.074 [−0.001,0.152] (AT threshold), 1h negative |
  | S7 Exhaustion Reversal | veto-only | RETIRED | anti-edge, WR ~16%, both TFs |

  **RETIRED** = proven loser (S3, S7). **PARKED** (`tradeable:false`) = real lead, not
  confirmed (S4 gate n-limited; S5 untestable; S6 marginal on 4h only). All ship
  `tradeable:false` except S1/S2 → `scoreScenario` reports RETIRED, still measurable.
  **Architecture verdict, now across all 7: scoring NEVER yields a tradeable gate
  (S4 was the strongest possible case and failed); every tradeable edge is
  veto+geometry. The scoring layer is telemetry.**
  **Next: the out-of-sample / walk-forward harness** — the money question for S1/S2
  (and the test that would settle S4/S6's leads).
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
- **Code:** `contract.js` has `signalModel` + `directions` + `tradeable` (default
  true; false → RETIRED state, still measurable). Scenarios S1–S7 each own a
  `sN-*.js` + `sN-geometry.js` + `test/sN.test.js` + `run-sN.js`. Shared veto-only
  runner `tools/harness/run-veto-scenario.js` (S2–S7 are thin wrappers; extended with
  a `providers` hook for S5's funding). Decide tools: `decide-s1/s3/s4-score.js`.
  S4–S7 structural detectors live in the SCENARIO layer (detectSweepReclaim,
  detectBreakRetest) — the engine was never changed, so `golden:verify` is
  byte-identical throughout. **Full suite 112/112.**
- **Data added this session:** intraday cache for 9 illiquid alts + 9 majors (15m/1h
  where relevant, 1h for the 6 non-BTC/ETH/SOL majors) and **funding history** for 9
  majors (`data/perp/<sym>_funding.json`, via `npm run fetch-funding`). All
  git-ignored, regenerable.

## Next actions

1. **Walk-forward / out-of-sample harness** — the real money-question gap, and now
   the highest-value work. S1/S2 are positive net of fees but thin at the lower CI
   bound (S2 +0.021R), funding uncosted, nothing faced held-out data. Split train/test
   by time; confirm S1/S2 survive. This is what stands between "backtest edge" and
   "tradeable" — more scenarios don't change that.
   The harness already exists (`tools/harness/replay.js` + `simulator.js`); what's
   missing is a train/test SPLIT (fit/observe on 2020–2023, hold out 2024–2026) and a
   report. Start with S1 (its 4h·LONG·limit combination) and S2.
2. **Settle the two PARKED leads via out-of-sample** — S4 (does the order-flow gate
   hold on held-out majors?) and S6 (does the 4h +0.074 hold, and is 4h its home?).
   Both are real leads limited by the in-sample threshold, not dead theses.
3. **S3/S7 are RETIRED** (proven losers) — no further work unless a new data axis
   (liquidity/regime filter) is added. **S5 is live-only** (funding subset failed;
   real form needs OI/LS/liquidation feeds the backtest cannot supply).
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

### 2026-09-03 — momentum family started: S10 Trend Breakout built (parked)
- Approved plan: S1–S7 finding = "momentum pays, fading loses" → build S8 (cross-
  sectional momentum), S9 (funding carry), S10 (trend breakout). Three-layer
  architecture green-lit (S8/S9 live BESIDE the veto-only contract, own runners).
  Design in `docs/S8-S10-DESIGN.md`. Build order S10→S9→S8.
- **S10 Trend Breakout** (Donchian/TSMOM) built — contract-native, engine untouched.
  Marginal: 4h fixed +0.055 [−0.058, 0.166] (LONG-lean), 1h −0.164 (anti-edge).
  PARKED (like S6). Two findings: (1) a PLAIN breakout isn't the edge — S2's
  compression PRECONDITION is; the edge is the eligibility filter, not "breakout".
  (2) the a-priori TRAIL exit lost to a fixed measured-move target (fixed is now the
  default). Lever: add an S2-style precondition, validate OOS — not tuning.
  `docs/S10-FINDINGS.md`. Runner gained a `defaultExit` hook. Suite 120/120.
- **S9 Funding Carry** built (carry layer, beside the contract) — **the project's
  first clean NEW edge, and the first thing measured out-of-sample.** Delta-neutral,
  collect elevated funding. Full 2021–26 nine-major equal-weight @0.50% cost: +8.1%/yr
  Sharpe 3.25 (every symbol positive). BUT **out-of-sample 2024–26: +0.75%/yr Sharpe
  1.40** — the rich carry was 2021–23 leverage mania; it has largely arbitraged away
  (still positive OOS, but compressed). Cost-sensitive (breaks ~1% round-trip).
  Caveats: delta-neutral is first-order (hedge slippage/basis/cascade-tail unmodelled).
  `tools/harness/carry.js`, `run-s9.js`. `docs/S9-FINDINGS.md`.
- **Lesson:** the durable money on liquid crypto majors is STRUCTURAL (carry), not
  directional kline patterns — and even it is compressing. Validates the three-layer
  architecture (signals · carry · cross-section).
- **Next / last of family: S8 cross-sectional momentum** — the other structural edge;
  needs a new cross-sectional runner + book P&L; build with OOS discipline from the
  start (likely richer early like carry).

### 2026-09-03 — scenario stack COMPLETED (S5, S6, S7 built) — all 7 done
- **S5 Positioning Unwind** — funding-driven fade. Only funding has multi-year
  history (OI/LS ≤30 days, liquidations WS-only) so only the funding subset is
  testable, and it fails: 1h nine-major −0.146 [−0.269, −0.011], WR ~21%. The 4h LONG
  +0.32 was n=41 noise (→ −0.241 on 1h). PARKED — untestable in full. Built the
  funding fetcher + `positioning.js` provider + a `providers` hook on the runner.
- **S7 Exhaustion Reversal** — fade extended moves on stacked divergence. Significant
  anti-edge both TFs (4h −0.256, 1h −0.232, WR ~16%, SHORT worst — pumps squeeze the
  fade). RETIRED (proven loser). The EXTENDED-inversion architecture point stands; the
  trade doesn't pay.
- **S6 Structure Break & Retest** — the doc called it unbuildable without a
  bar-indexed BoS engine change; built instead with a SCENARIO-LAYER primitive
  (`detectBreakRetest`), engine untouched, golden byte-identical. **Closest any new
  scenario came to an edge:** 4h nine-major +0.074 [−0.001, 0.152] (positive,
  two-sided, top trade 7%) — but the CI's lower bound is AT zero and 1h reverses to
  −0.097 [−0.132, −0.059]. PARKED — a real lead for an out-of-sample 4h test.
- **Net for the stack:** 2 tradeable (S1, S2), 2 retired (S3, S7), 3 parked (S4, S5,
  S6). Every tradeable edge is veto+geometry; scoring never gated. Suite 112/112,
  golden byte-identical throughout (no scenario touched the engine).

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
