# AGENTS.md — Trading Platform (Strategy Selector engine v0.9)

Conventions for any agent (Claude Code or otherwise) working in this repo. This
complements `CLAUDE.md` (project facts) and `AGENT-HANDOFF.md` (live state).

> The project is **Trading Platform**; **Strategy Selector** is its engine (v0.9);
> **V.I.V.I.E.N.N.E.** is the AI analyst entity doing the work, not the project's name.

## Start / end of every session

- **On start:** read `CLAUDE.md`, then `AGENT-HANDOFF.md` (the source of truth for
  what is in flight), then `docs/ROADMAP.md` (what is next).
- **On end:** update `AGENT-HANDOFF.md` — append a dated entry (newest first)
  covering what you did, what you learned and what changed on disk. Keep the
  "Current state" block at the top accurate, and update `docs/ROADMAP.md` if the
  next action changed. This is not optional; the next agent starts from them.

## How we work here

- **Empirical, not persuasive.** Claims are backed by a run, a count, or a test —
  with n and an interval, not a point estimate on a fat-tailed distribution. When
  one trade carries a large share of total R, use bootstrap CIs, not ±SE.
- **Small, reviewable commits** with a scope prefix already used in the log:
  `feat(harness):`, `fix(engine):`, `feat(scenarios):`, `docs:`, `chore:`. The
  git history reads as a narrative — keep it that way.
- **Findings go in `docs/`** as markdown, cross-linked, dated. Backtest output is
  git-ignored (`results/`); the *interpretation* is what gets committed.
- **Verify before claiming done.** Run `npm test` and, for any `src/core/` change,
  `npm run golden:verify`. Report failures with the actual output. Never say
  "byte-identical" or "passes" without having run it.
- **Determinism.** Runs must be reproducible from the committed code plus the
  regenerable `data/` cache. No hidden state, no ad-hoc parameter left in a tool.

## The five hard rules (repeated from CLAUDE.md — do not violate)

1. Never auto-commit a gate; calibration prints candidates only. **And a scenario
   may propose a gate only after a `decide-*-score.js`-style experiment shows the
   gate beats its own veto-only baseline with a paired-bootstrap lift CI excluding
   zero.** Until it does, the scenario ships `signalModel: 'veto-only'`. S1 set
   this precedent — see `docs/S1-SCORING-DECISION.md`.
2. `src/core/` engine output is golden and byte-identical to v8.1.
3. Diagnose distributions; do not fit a threshold to a desired outcome.
4. Costs are real by default; a gross run is a diagnostic, not a result.
5. The paper book is pre-registered: no hand edits to `paper/ledger.json`, no
   `--accept-change` without a dated protocol amendment, no new gate or sleeve on a
   running book (that is a new book). Commit the ledger when asked to commit.

## Handoff hygiene

- Keep `AGENT-HANDOFF.md` short: the current-state block and the log of the
  **current phase** only. When a phase ends, move its log verbatim to
  `docs/archive/` and start a fresh one.
- Next actions and open questions go in `docs/ROADMAP.md`, binding decisions in
  `docs/DECISIONS.md`, and history in `docs/CHRONICLE.md` (never binding).

## Attribution

- Commits and PRs carry no `Co-Authored-By` trailer and no "Generated with Claude Code"
  line.
- Commit/push only when the user asks.
