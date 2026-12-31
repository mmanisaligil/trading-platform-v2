# Recorder for liquidations, best prices and depth

Brief of 2026-12-31 for the session `recorder`.

## Background and standing rules

Trading Platform (`C:\MM\trading-platform\strategy-selector`, branch `feat/lab`) looks for a trading method that is proven to earn money. The user approved `docs/ROADMAP.md` on 2026-12-31 and said: start building, in parallel, don't wait for my decisions, report at build stages. Five sessions build stage 1 side by side; `docs/MAP-DESIGN.md` says who owns which part and fixes the interfaces. Read both first, then `AGENTS.md`, `CLAUDE.md`, `rust/README.md`.
Standing rules, for you and every program or agent you start:
- Test windows: the user works fullscreen. Nothing you start may show a window, take the focus, flash in the taskbar or open a console window.
- No confirmation prompts: nobody is there to click. No recursive deletes, no steps outside the worktree that would ask. If something is refused, go on with the rest and report it; never do it another way.
- Read-only towards markets: GET requests and public streams only. No orders, accounts, spending or sign-ups.
- Never open `..\keys\`, `C:\M-Personal`, any credential file, and never print values from `.env`. The repository is public: no personal detail, contact address or secret in files, commits, briefs or requests.
- Sealed data (stocks from 2025-01-01, crypto from 2026-09-04) stays closed. Never run `npm run paper`, `golden:capture` or a `--holdout` option. `paper/` and `lab/tests.jsonl` don't change.
- Existing files in `data/` are never changed. A worktree finds the main checkout's `data` folder by itself.
- The PC has 12 logical processors and five sessions run at once: `cargo ... -j 3`, at most 3 threads for your own runs. Test your own crates while you work and the whole workspace once at the end. Split slow test suites into independent parts.
- Commit on your own branch only. Never push, never merge into another branch. No attribution lines in commits. Background commands must show their output (`| tee`).
- Use Context7 for library questions. Record mistakes in the bug ledger as the harness asks.
- Finish with a report: what is built, what you checked and how, what is missing, which shared files the coordinator has to change.

## Task

Build `rust/crates/recorder`, stage 1.4 of the roadmap: a small program that stores what nobody archives, for later studies.

What it records:
- Binance USDT-M futures: every liquidation message for all contracts, best bid and ask, and partial depth (top 20 or the finest free stream that is sensible) for about 20 coins and the busiest TradFi stock contracts. Choose the lists by a written rule (trading volume), store the list with the data, and refresh it once a day.
- IEX prices of the same stocks beside the Binance contract, through the existing keys, if `net` allows it with its fixed host list. Alpaca's free account allows one stream connection: check that you can't disturb the panel or the stock trial that is running now (`npm run trial`); if there is a risk, poll quotes with GET at a low rate or leave IEX as a switch that is off.
What it must do:
- Write to `data/recorded/<UTC day>/`, compressed, append-only, a file that is cut off must stay readable up to the cut. Both times on every row: the exchange's and ours. Watch the clock difference.
- Reconnect by itself, before the 24-hour limit too. Every gap is written down with start, end and reason. A quiet stream and a dead one must be told apart. Never call a gap 'no events'.
- Thin out best prices sensibly (for example at most every 100 ms and on change) and say so in the file. Work out the disk use per day before you choose; keep it under about 3 GB a day, and stop cleanly with a clear message when less than 50 GB are free.
- Run for weeks: bounded memory, no console window, one instance only, a `status` command that says since when it runs, what it stores, the last gap, disk use. A `check <day>` command that reads a day back and lists gaps and counts.
- Tests with a made-up server for cuts, silence, garbled messages, day change and restart. `docs` for the format at the top of the reader.
Then run it for real for at least 30 minutes against the live streams, writing to a folder inside your worktree, and check that day with `check`. Don't install a Windows task or autostart: say in the report which command starts it hidden and what you would propose for starting it after a reboot. The coordinator starts it for good.
Done: tests, clippy and fmt pass, the live run is described with numbers (rows, gaps, MB an hour), and everything is committed on your branch.
