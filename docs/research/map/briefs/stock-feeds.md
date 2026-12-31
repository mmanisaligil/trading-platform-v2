# SIP against IEX, and the old stock rules without costs

Brief of 2026-12-31 for the session `stock-feeds`.

## Background and standing rules

Trading Platform (`C:\MM\trading-platform\strategy-selector`, branch `feat/lab`) looks for a trading method that is proven to earn money. The user approved `docs/ROADMAP.md` on 2026-12-31 and said: start building, in parallel, don't wait for my decisions, report at build stages. Five sessions build stage 1 side by side; `docs/MAP-DESIGN.md` says who owns which part and fixes the interfaces. Read both first, then `AGENTS.md`, `CLAUDE.md`, `rust/README.md`.
Standing rules, for you and every program or agent you start:
- Test windows: the user works fullscreen. Nothing you start may show a window, take the focus, flash in the taskbar or open a console window.
- No confirmation prompts: nobody is there to click. No recursive deletes, no steps outside the worktree that would ask. If something is refused, go on with the rest and report it; never do it another way.
- GET requests for market data only. No orders, accounts, spending or sign-ups.
- Never open `..\keys\`, `C:\M-Personal`, any credential file, and never print values from `.env`. The repository is public: no personal detail, contact address or secret in files, commits, briefs or requests.
- Sealed data (stocks from 2025-01-01, crypto from 2026-09-04) stays closed: neither downloaded nor read. Never run `npm run paper`, `golden:capture` or a `--holdout` option (`tools/equity-p2.js` has one). `paper/` and `lab/tests.jsonl` don't change.
- Existing files in `data/` are never changed. New files go only into the MAIN checkout's `data/map/iex/`.
- The live stock comparison (`npm run trial`) runs in the main checkout until tonight and shares the Alpaca limit of about 200 requests a minute: keep your downloads under 100 a minute.
- The PC has 12 logical processors and five sessions run at once: `cargo ... -j 3`, at most 3 threads for your own runs. Test your own crates while you work and the whole workspace once at the end. Split slow test suites into independent parts.
- Commit on your own branch only. Never push, never merge into another branch. No attribution lines in commits. Background commands must show their output (`| tee`).
- Use Context7 for library questions. Record mistakes in the bug ledger as the harness asks.
- Finish with a report: what is built, what you checked and how, what is missing, which shared files the coordinator has to change.

## Task

Build study H, part 1, and the stock half of study 0 (`docs/ROADMAP.md`, stage 2) in `rust/crates/map-stocks`. Both use rules that have already failed on years that have already been seen, so their results may be looked at. They change no verdict and may not lead to a changed rule.

**H1: SIP against IEX, from the first day IEX has data (mid-2020) to 2024-12-31,** for the 60 tickers of `src/stocks/universe.js`.
1. Download IEX 5-minute bars into `data/map/iex/` with a small resumable program (feed `iex`, same adjustment as the SIP bars on disk).
2. For each day and ticker compute what E1, E2 and E3 decide from SIP and from IEX, with the project's own rules (`rust/crates/stocks-live/src/strategies.rs` and `days.rs`; the published results came from `tools/equity-p2.js`). Volume averages on each side come from its own feed, as they would live.
3. Answer: how often do both give the same signal, a different one, one only on one side? Why: opening range, relative volume at the 1.5 mark, volume-weighted price, gap, missing bars? By ticker, by trading volume, by time of day, by year. How far apart are the numbers the rules depend on?
4. Achievable outcomes: for the days on which they disagree, what would each decision have earned at SIP prices, before costs, against the days on which they agree? Errors by day, because stocks move together.
5. Conclusion in plain words: may IEX stand in for SIP live, for which rule, with which error, or which threshold can't be trusted? No rule is changed.

**Study 0, stocks:** E1, E2 and E3 without any costs on the years before 2025: gain of the entry alone and of the exit, against random entries with the same stops, times and sides (also without costs, at least 1,000 draws, by day), year by year, and the cost at which each breaks even. Reproduce the published gross figures first (+5.70, +0.17, +11.37 bp a trade; `docs/STOCKS-P2-FINDINGS.md`, `docs/research/2026-12-29/stocks-failure-analysis.md`) and explain any difference before going on.

Write `docs/research/map/H1.md` and `docs/research/map/0-stocks.md` with short tables, what surprised you and what the numbers can't say. Let a second model attack both conclusions (Codex: `codex exec --json --skip-git-repo-check -s read-only -m gpt-6.3-astra -c model_reasoning_effort=high -C <dir> -o report.md - < brief.md 2>&1 | node C:/MM/_agents/codex/codex-follow.mjs --tee events.jsonl`), check what it says and correct what holds up.
Done: both pages, tests, clippy and fmt pass, committed on your branch.
