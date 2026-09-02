# AGENT-HANDOFF — Strategy Selector v0.9

Living handoff between agent sessions. **Read this at the start of a session;
update it at the end.** Newest log entry first. See `AGENTS.md` for the protocol.
(Project = **Strategy Selector**; **V.I.V.I.E.N.N.E.** = the AI analyst entity.)

---

## Current state (keep this block accurate)

- **Branch:** `master`. **Uncommitted changes in the working tree** (see the
  2026-09-02 log entry) — the S1 scoring decision landed as code + docs + tests
  but is not yet committed. Baseline before it: `8d199d3`.
- **Phase:** S1 (Trend Continuation) is **DECIDED and closed.** Its calibration
  is: no gate, veto-only, LONG-only. Ready to move to S2.
- **Headline result:** S1's *vetoes + geometry* carry the edge; its *score* does
  not. `tools/decide-s1-score.js` showed no percentile gate on any candidate
  scoring beats the veto-only baseline (paired-bootstrap lift CI includes zero at
  every threshold). Surviving edge: `4h · LONG · limit(maker)` = **+0.232R**
  [0.060, 0.438], n=1192, taking every eligible signal. SHORT = −0.118 [−0.204,
  −0.028], dropped.
- **Code now reflects this:** `contract.js` has `signalModel` (veto-only |
  score-gated) + a `directions` allowlist; `S1` declares `signalModel:
  'veto-only'`, `directions: ['LONG']`. Engine core untouched (`golden:verify`
  passes); full suite 45/45 (incl. new `test/contract.test.js`).
- **Authoritative write-ups:** `docs/S1-SCORING-DECISION.md` (the decision +
  numbers), `docs/S1-VALIDATION.md` (the evidence, now banner-linked as resolved).

## Next actions

1. **Commit the S1 decision** (if the user hasn't already had me do it): the
   contract changes, S1 declaration, `tools/decide-s1-score.js`, the new test, and
   the three docs. Suggested: `feat(scenarios): S1 decided veto-only, LONG-only`.
2. **Start S2.** It inherits one hard precondition (now in `AGENTS.md` rule 1):
   ships veto-only until a `decide-*-score.js` experiment proves its gate beats
   its own veto-only baseline. Pick the S2 scenario from the strategy-selector
   research docs in the working-dir parent and write its declaration + spec.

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
