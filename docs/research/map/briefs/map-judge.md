# The judge of the map: register, statistics, pages

Brief of 2026-12-31 for the session `map-judge`.

## Background and standing rules

Trading Platform (`C:\MM\trading-platform\strategy-selector`, branch `feat/lab`) looks for a trading method that is proven to earn money. The user approved `docs/ROADMAP.md` on 2026-12-31 and said: start building, in parallel, don't wait for my decisions, report at build stages. Five sessions build stage 1 side by side; `docs/MAP-DESIGN.md` says who owns which part and fixes the interfaces. Read both first, then `AGENTS.md`, `CLAUDE.md`, `rust/README.md`.
Standing rules, for you and every program or agent you start:
- Test windows: the user works fullscreen. Nothing you start may show a window, take the focus, flash in the taskbar or open a console window.
- No confirmation prompts: nobody is there to click. No recursive deletes, no steps outside the worktree that would ask. If something is refused, go on with the rest and report it; never do it another way.
- No orders, accounts, spending or sign-ups.
- Never open `..\keys\`, `C:\M-Personal`, any credential file, and never print values from `.env`. The repository is public: no personal detail, contact address or secret in files, commits, briefs or requests.
- Sealed data (stocks from 2025-01-01, crypto from 2026-09-04) stays closed, and for this work everything after the years of the map stays closed too. Never run `npm run paper`, `golden:capture` or a `--holdout` option. `paper/` and `lab/tests.jsonl` don't change.
- Existing files in `data/` are never changed. A worktree finds the main checkout's `data` folder by itself.
- The PC has 12 logical processors and five sessions run at once: `cargo ... -j 3`, at most 3 threads for your own runs. Test your own crates while you work and the whole workspace once at the end. Split slow test suites into independent parts.
- Commit on your own branch only. Never push, never merge into another branch. No attribution lines in commits. Background commands must show their output (`| tee`).
- Work on made-up data only. This session never opens market data.
- Use Context7 for library questions. Record mistakes in the bug ledger as the harness asks.
- Finish with a report: what is built, what you checked and how, what is missing, which shared files the coordinator has to change.

## Task

Build `rust/crates/map-core` and the command `rust/crates/map` (program name `map`), with the interfaces of `docs/MAP-DESIGN.md`. This is the judge of about 60 questions, so its errors would spoil everything after it.

- **Register:** reads `map/register.json` (written by the coordinator; you define the format with an example under `crates/map-core/tests/`). Each question has id, study, the question in words, measure, expected side, span, who, least number of dates, model choices. `frozen: true` plus a hash of all questions. Asking for a result before it is frozen, or for a question that isn't in it, is refused. After freezing nothing can be changed, only marked as void with a reason, and a void question still counts for the length. Results go to `map/answers.jsonl`, append-only, each with hash of the register, of the sources and of the data's fingerprint; a second run of the same question is noted, never silently replaced.
- **Years and folds** as on the design page, with learning rows dropped whose outcome ends after the border.
- **Models:** ridge and small boosted trees (reuse `lab-core`'s learners if they fit; say where they don't), settings chosen inside the learning years by time-ordered splits, the same treatment for 'base' and 'base plus new'. Fixed seeds, the same result on every run and any number of threads.
- **`compare`** gives the paired improvement for each moment, for the three measures: gain in bp at equal money, a volatility loss (QLIKE), and the Brier or log loss for probabilities, with a table of stated against real frequencies.
- **`answer`:** paired block bootstrap over dates with blocks of 14, 30 and 90 days, the worst p counts; many coins at one moment are one date; overlapping outcomes handled; year by year; each year left out; how much of the earlier average the last year keeps; the smallest effect that could have been seen at 80% power. Too few dates gives no answer, not a weak one.
- **`bar`:** Benjamini-Yekutieli over the whole register, void and unanswerable questions included.
- **Gate 2** as a function: real or not, with the four reasons, and what it may become (own trade from 4 times the cost, input, timing, position size).
- **Pages:** writes `docs/research/map/<id>.md` and one overview, plain words, before costs, costs in the last column only.
- **`map count <id>`** shows events and coverage without any result, `map ask <id>` gives the answer, `map list`, `map page`.
Prove the judge on made-up data: with no effect (independent, autocorrelated, coins moving together, heavy tails, changing volatility) it must find at most what it promises over many repetitions; with a planted effect it must find it at the stated power; a leak planted on purpose must be noticed; a fading effect must be shown as fading. Keep each simulation near a minute, and save the tables in `docs/research/map/JUDGE.md`. Then let a second model attack the statistics (Codex: `codex exec --json --skip-git-repo-check -s read-only -m gpt-6.3-astra -c model_reasoning_effort=high -C <dir> -o report.md - < brief.md 2>&1 | node C:/MM/_agents/codex/codex-follow.mjs --tee events.jsonl`), repair what holds up and write down what doesn't.
Done: tests, clippy and fmt pass, committed on your branch. Tell the coordinator (`the session that started you`) the register format as soon as it stands, by a message, because the coordinator is writing the questions now.
