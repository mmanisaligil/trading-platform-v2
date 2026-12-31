# Common table, trade outcomes and costs

Brief of 2026-12-31 for the session `map-table`.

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
- No result before the register is frozen: look at coverage and plausibility, never at how a fact goes together with later prices.
- Use Context7 for library questions. Record mistakes in the bug ledger as the harness asks.
- Finish with a report: what is built, what you checked and how, what is missing, which shared files the coordinator has to change.

## Task

Build `rust/crates/costs`, `rust/crates/outcomes` and `rust/crates/facts` (roadmap stages 1.1 to 1.3 and 1.5), with the interfaces of `docs/MAP-DESIGN.md`.

`costs`: one table by venue, contract group, date and kind of order (market, resting), fee and spread apart, each number with its source. Binance USDT-M regular fees 0.05% market and 0.02% resting; TradFi contracts as the project's records give them, with the reported 2026-12-30 change kept as 'reported, not confirmed' and never as the default; spreads and slippage from the project's own measurements (`docs/ROADMAP.md` section 2, `docs/STOCKS-P2-FINDINGS.md`, `docs/COST-MODELING-FINDINGS.md`, `docs/LAB-FINDINGS.md` rounds 19 to 23, `src/config/costs.js`). The account's real fee is one setting. Funding is counted from the funding files, not here.

`outcomes`: for a decision at t, entered at the first price after it, long and short: return, best and worst point on the way, target before stop for a given geometry, time held, volatility afterwards; for a resting order at a given distance: filled only if the price goes through it, and what came after the fill. Works on 1-minute, 5-minute and 1-hour bars. When one bar touches both stop and target it's a stop, and the share of such bars is reported. Find the known faults of the old simulators in the project's documents (`docs/research/2026-12-29/MASTER-REPORT.md`, `docs/REBUILD-PLAN.md`, `docs/HYGIENE-AUDIT-2026-12-28.md`), write each as a test, and compare with `tools/harness/simulator.js` on made-up bars where that one is right.

`facts`: the crypto table for 2020 to 2023, by the hour, for the 50 busiest contracts of each moment (30 days before, dead coins included, things that aren't coins left out as in `lab/crypto/not-coins.js`). First from what is on disk (`data/vision/1h`, `spot-1h`, `premium-1h`, `funding`, `data/macro`): the base facts of the design page; market buying in spot and futures and their difference; premium and its change; funding; breadth of the smaller coins; Bitcoin, Ether and rest after both, with shares estimated from the past only; volatility and its change; ETH/BTC; distance from the 20-day high. Leave a clear place for the facts that the `map-data` session is downloading (open interest, depth, liquidations, minutes) and add them if its readers are there before you finish. Every column states when its value could be known.
- The check that moves the future: change or cut everything after a moment, build again, and no earlier row may change. Run it at random moments and for every column.
- Coverage table by year and column. A script of a minute or less builds the table; if it takes longer, cache it in `data/map/table/` with a fingerprint of its inputs.
- Stage 1.5: sort all columns into kinds of information from how they go together with EACH OTHER (never with later prices), and write the kinds to `docs/research/map/KINDS.md`.
Done: tests, clippy and fmt pass, `docs/research/map/TABLE.md` lists every column with meaning, source, moment known and coverage, committed on your branch.
