# Download the new free data for the map

Brief of 2026-12-31 for the session `map-data`.

## Background and standing rules

Trading Platform (`C:\MM\trading-platform\strategy-selector`, branch `feat/lab`) looks for a trading method that is proven to earn money. The user approved `docs/ROADMAP.md` on 2026-12-31 and said: start building, in parallel, don't wait for my decisions, report at build stages. Five sessions build stage 1 side by side; `docs/MAP-DESIGN.md` says who owns which part and fixes the interfaces. Read both first, then `AGENTS.md`, `CLAUDE.md`, `rust/README.md`.
Standing rules, for you and every program or agent you start:
- Test windows: the user works fullscreen. Nothing you start may show a window, take the focus, flash in the taskbar or open a console window.
- No confirmation prompts: nobody is there to click. No recursive deletes, no steps outside the worktree that would ask. If something is refused, go on with the rest and report it; never do it another way.
- GET requests to public archives only. No orders, accounts, spending or sign-ups. Respect each site's limits and terms; if terms forbid private research use, don't download and say so.
- Never open `..\keys\`, `C:\M-Personal`, any credential file, and never print values from `.env`. The repository is public: no personal detail, contact address or secret in files, commits, briefs or requests.
- Sealed data (stocks from 2025-01-01, crypto from 2026-09-04) stays closed, and for this work everything after the years of the map stays closed too. Never run `npm run paper`, `golden:capture` or a `--holdout` option. `paper/` and `lab/tests.jsonl` don't change.
- Existing files in `data/` are never changed or replaced. New files go only into the folders that `docs/MAP-DESIGN.md` gives you, in the MAIN checkout's `data/map/`.
- The PC has 12 logical processors and five sessions run at once: `cargo ... -j 3`, at most 3 threads for your own runs. Test your own crates while you work and the whole workspace once at the end. Split slow test suites into independent parts.
- Commit on your own branch only. Never push, never merge into another branch. No attribution lines in commits. Background commands must show their output (`| tee`).
- No result before the register is frozen: look at coverage, gaps and plausibility of the data, never at how a fact goes together with later prices.
- Use Context7 for library questions. Record mistakes in the bug ledger as the harness asks.
- Finish with a report: what is built, what you checked and how, what is missing, which shared files the coordinator has to change.

## Task

Extend `rust/crates/fetch`, `net` (its fixed host list) and `store` so that the map has its data, then download it. Start the long downloads as early as you can and build on while they run. Order by use:
1. Binance archive (`data.binance.vision`), 2020-01-01 to 2023-12-31: 5-minute `metrics` (open interest, long/short ratios) for every contract that was ever among the 50 busiest by the 30 days before, dead ones included (`data/vision/1h` tells); `premiumIndexKlines` 1m for the same coins; `bookDepth` for 2023, thinned to one row a minute; spot `klines` 1s for BTCUSDT and ETHUSDT; futures `aggTrades` for BTCUSDT and ETHUSDT turned into 1-second rows (open, high, low, close, volume, market-buy volume, trades), without keeping the raw files; 1-minute futures bars with market-buy volume for the 20 busiest coins if `data/vision/1m` doesn't have them.
2. Tardis free days (first day of each month, no key): `liquidations` and `book_snapshot_5` for `binance-futures`. The address answers with a redirect: `https://datasets.tardis.dev/v1/binance-futures/liquidations/2022/06/01/PERPETUALS.csv.gz` was checked and works. For the book take BTCUSDT and ETHUSDT plus about ten busy coins, thinned to what the studies need (best five prices and sizes every 100 ms on change; say what you kept).
3. Coinbase 1-minute candles for BTC-USD and ETH-USD, 2021 to 2023 (public interface, slowly).
4. Macro: the Cleveland Fed's daily inflation nowcast with results (`https://www.clevelandfed.org/-/media/files/webcharts/inflationnowcasting/nowcast_month.json`), first published CPI figures from ALFRED through the existing FRED key, CFTC weekly positions for bitcoin and for the S&P 500 and Nasdaq futures with their PUBLICATION time (Friday, three days after the report date; mind holidays).
5. QQQ and UUP 1-minute bars (SIP) from 2020 to 2023 through the existing Alpaca reader, with extended hours marked.
Each reader in `store` returns values with the moment they became known, drops everything after the years of the map, and refuses nothing silently: missing days are listed. Known traps to check and write down: metrics timestamps that lag or repeat, days without files, units that changed, contracts with a factor of 1000, depth rows with missing levels, the liquidation stream that since 2021 reports at most one event a second for each contract, summer time in macro release hours.
Write `docs/research/map/DATA.md`: for each source years, coins, gaps, size, traps, and a table with the number of usable days a year. No downloaded data in git.
Done: downloads complete or running with a clear restart command, readers with tests on small made-up files, clippy and fmt pass, committed on your branch.
