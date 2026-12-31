# What still needs Node

Written on 2026-12-31, after phase 3 of [RUST-TAURI-PLAN](RUST-TAURI-PLAN.md) was built. Nothing has been archived or deleted; that is your decision, after both running steps are merged.

## The short version

**Node isn't gone yet. It has four jobs left:**

1. **The daily paper book.** It runs in Node every day at 15:10 until you end `paper-v1`. This is the only job that runs by itself.
2. **The stock trial.** `npm run trial` compares Rust with JavaScript on live prices, for five US sessions. Then this job is over.
3. **Being the reference for the Rust code.** The scripts in `rust/oracle/` run the old JavaScript so that Rust can be compared with it. This ends when the JavaScript behind it goes.
4. **Building the desktop program.** Its window shows a web page, and Vite packs that page. The finished program doesn't need Node. The PC that builds it does, for good.

**Research no longer needs it.** Downloads, locks, both periods and the test list all work from Rust (`rust/README.md`).

| When | What can go | Size |
|---|---|---|
| **Now** | Finished crypto and stock backtests, one-off downloads of failed ideas | 28 files in `tools/`, 22 in `lab/`, 2 tests and parts of 3 more, 14 npm scripts |
| **When you agree that new theories are written in Rust** | The rest of `lab/` with its 19 tests, and `rust/oracle/` | 64 files in `lab/`, 4 in `tools/` |
| **After the stock trial** (five US sessions side by side, phase 4) | The browser's Alpaca proxy, the trial's own script, and the stock maths that Rust does by then | 2 files in `tools/`, 4 in `rust/oracle/`, plus what the desktop session lists for `src/` |
| **When `paper-v1` ends** | The daily task, the paper book and the tools its protocol names | 15 files in `tools/` |
| **Stays as a build tool** | Vite, the linter, `node --test` for the page | – |

**The three crypto screens decide about the old engine.** TradeRecon, Watchdog and Predictive Engine run it inside the window. So `src/core`, `src/scenarios`, `src/live`, the golden check and three files of `tools/` stay after `paper-v1` for as long as you want those screens (decision 1 of the plan).

**How this was checked.** `node rust/checks/uses.mjs` reads every import, every file name in a string and the npm scripts, and prints who uses a file. Run it again before archiving, because the desktop session is changing `src/` at the same time. It can't see a name that is put together while a program runs. I looked those up by hand; only the scripts in `docs/research/` and `rust/oracle/` do that.

## npm scripts

| Script | What uses it | What must happen first | When |
|---|---|---|---|
| `paper` | The Windows task "Trading Platform paper book", daily at 15:10 | You end `paper-v1` | When paper-v1 ends |
| `fetch`, `fetch-funding` | Prices and funding for the old engine in `data/perp`. The paper protocol names `fetch`. The daily run downloads for itself | The same | When paper-v1 ends |
| `s1`, `s2` | The paper protocol names both backtests | The same | When paper-v1 ends |
| `s3` to `s10` | Nobody. All eight were judged long ago | Nothing | **Now** |
| `divergence`, `stat:strict` | Nobody. Finished studies | Nothing | **Now** |
| `golden:verify` | Every change to the old engine, and the check before every merge | The old engine is gone from the window too | When paper-v1 ends, and the crypto screens go |
| `golden:capture` | Only `golden:verify` compares with what it made. It needs `../legacy/` | The same | With `golden:verify` |
| `equity:history` | Nobody any more: `lab fetch history` writes the same files. Only `rust/oracle/fetch.mjs` still runs it, for the comparison | The lab in JavaScript goes | With `lab/` |
| `equity:universe`, `equity:diag`, `equity:p2` | Nobody. Stock phases P1 and P2 are finished | For `equity:p2`: you agree that its unused last exam is given up. None of its three rules passed | **Now** |
| `trial` | The stock trial itself: Rust and JavaScript side by side on live input | Five US sessions without a difference | After the stock trial |
| `equity:spread` | `docs/ROADMAP.md` still wants more samples of the spread at the open | You drop that point, or it moves into the program | Your decision |
| `dev` | Working on the page in a browser, with the Alpaca proxy | The proxy goes after the stock trial. The rest is Vite | Stays as a build tool |
| `preview` | Nobody. It shows the built page in a browser, where the stock screens have no data | Nothing | **Now** |
| `build`, `app` | The desktop program | Nothing planned | Stays as a build tool |
| `test`, `lint` | All JavaScript that is left | Get smaller with it | Stays as a build tool |

## The daily Windows task

"Trading Platform paper book" runs `npm run paper` in the main checkout and writes `results/paper-run.log`. It ends with `paper-v1`; you decide when. A Rust paper book would be a new book with its own task.

**The daily run needs 25 files, and its fingerprint covers 21 of them.** The book's own check would not notice a change to the other four: `tools/paper-run.js`, `tools/lib/binance.js`, `src/config/intervals.js` and `src/legacy/scoring.js`. **Leave them alone too while the book runs.**

**The desktop program looks for `tools/paper/book.js`** to recognise the main folder (`rust/app/src/project.rs`). Whoever archives the paper book has to give it another mark in the same change.

## tools/

| Files | What still uses them | What must happen first | When |
|---|---|---|---|
| `run-s3.js` to `run-s10.js`, `harness/carry.js`, `harness/xsection.js` | Two tests: `s8-xsection`, `s9-carry` | The two tests go along | **Now** |
| `harness/positioning.js` | `run-s5.js` and half of `test/harness-tools.test.js` | That half of the test goes along | **Now** |
| `analyze-ranking.js`, `decide-s1-score.js`, `decide-s3-score.js`, `decide-s4-score.js`, `lib/stats.js` | Half of `test/tools-lib.test.js` | That half goes along | **Now** |
| `measure-divergence.js`, `portfolio.js`, `risk-allocator.js`, `rolling-carry.js`, `stat-harden.js`, `stat-strict.js`, `walk-forward.js`, `golden-coverage.js` | Nobody | Nothing | **Now** |
| `equity-universe.js`, `equity-diagnostics.js`, `equity-p2.js`, `harness/equity.js` | `test/equity-p2.test.js`, which also tests the stock maths of the page | Keep its other half | **Now** |
| `equity-history.js`, `lib/equity-rth.js`, `lib/alpaca.js` | `lab/macro/sessions.js`, the lab's downloads, `equity-spread.js`, two tests | The lab in JavaScript goes | With `lab/` |
| `equity-spread.js` | See the npm script | See there | Your decision |
| `stock-trial.js` | `npm run trial` and `test/stock-trial.test.js` | The stock trial | After the stock trial |
| `vite-alpaca-proxy.js` | `vite.config.js`, for the panel in a browser; `test/stocks.test.js` | The stock trial, and you use only the desktop program | After the stock trial |
| `lib/env.js` | The proxy, `lib/alpaca.js`, the lab's downloads | Those three go | After the stock trial and `lab/` |
| `lib/significance.js` | The lab's judge, `stat-strict.js`, `equity-p2.js`, `rust/oracle/` | The lab in JavaScript goes | With `lab/` |
| `paper-run.js`, `paper/book.js`, `paper/engine.js`, `harness/replay.js`, `harness/htf-align.js`, `lib/funding.js`, `lib/binance.js` | The daily run | You end `paper-v1` | When paper-v1 ends |
| `run-s1.js`, `run-s2.js`, `harness/run-veto-scenario.js`, `fetch-klines.js`, `fetch-funding.js`, `funding-cost.js`, `paper-monitor.js`, `lib/args.js` | The paper protocol names the commands | The same | When paper-v1 ends |
| `golden-verify.js`, `golden-capture.js`, `golden-fixtures.js` | The check of the old engine | The crypto screens go too | When paper-v1 ends, and the crypto screens go |
| `paper/ledger.js`, `harness/simulator.js`, `harness/regime-layer.js` | The daily run, **and the page**: the Paper Book screen and the three crypto screens | Both go | Last of all |

`lib/binance.js` is needed by the lab as well, for the place of the data folder. `lab/proof.js` needs `harness/simulator.js`.

## lab/

All 35 tests that were locked in JavaScript are finished: 33 have a result and 2 were withdrawn. **`lab/tests.jsonl` stays for good.** Both languages use it, and its length sets the marks.

| Files | What still uses them | What must happen first | When |
|---|---|---|---|
| `crypto/`: `fetch-bybit`, `fetch-minutes`, `fetch-options`, `fetch-payday`, `fetch-payments`, `fetch-twins`, `fetch-twin-ticks` | Nobody. Failed ideas and side checks of T29 | Nothing | **Now** |
| `stocks/`: `fetch-auctions`, `fetch-closed-funds`, `closed-funds`, `closed-funds-list`, `fetch-falls`, `fetch-foreign`, `fetch-lastminutes`, `fetch-mornings`, `fetch-premarket`, `fetch-spacs`, `fetch-spac-prices`, `spacs`, `fetch-offers`; `fx/`: `fetch-minutes`, `fetch-ticks` | Nobody | Nothing. `fetch-offers` only if you don't follow the buybacks by hand (`docs/ROADMAP.md`) | **Now** |
| `stocks/`: `fetch-jumpers`, `fetch-jump-spreads` | The theory in `stocks/jumpers.js`: its lock covers both files | The theory goes too | With the rest of `lab/` |
| `stocks/`: `fetch-sec`, `build-sec`, `sec`, `sec-web`, `fetch-splits` | `test/lab-sec.test.js`. **The only way to fetch SEC filings:** not in Rust, because no finished rule that is worth following needs them | A new idea with filings would need its own module in Rust | With the rest of `lab/` |
| `crypto/fetch-archive`, `crypto/fill-holes`, `stocks/fetch-daily`, `stocks/find-tickers`, `stocks/fetch-funds`, `stocks/fetch-cboe`, `macro/fetch`, `macro/fetch-long` | `rust/oracle/fetch.mjs`. Rust writes the same files | This step is merged and used once | With the rest of `lab/` |
| `core/`, `macro/`, `cli.js`, `proof.js` and all theories in `crypto/`, `stocks/` and `fx/` | `node lab/cli.js`, 19 tests, `rust/oracle/`, and the research scripts in `docs/research/` | The three points below | When you agree to the move |

**Before the JavaScript lab goes:**

1. **You say that new theories are written in Rust** (decision 4 of the plan).
2. **You decide about following T27, T29 and T32 on new data** (`docs/research/2026-12-31-lab/FORWARD.md`). T27 and T29 are in Rust. T32 exists only in JavaScript, in `stocks/rebalance.js`.
3. **The comparison with JavaScript is closed.** The saved answers stay in Git and Rust keeps being tested against them. But one Rust test, `rust/checks/tests/oracle.rs`, checks that the JavaScript behind them hasn't changed. It has to go in the same change, or it turns red.

The scripts in `docs/research/` are records and no longer have to run. 26 of them load files of the lab or of `tools/lib/`. Git keeps every version they were run with.

## test/

| Tests | They belong to | When |
|---|---|---|
| `s8-xsection`, `s9-carry`, half of `harness-tools`, half of `tools-lib` | Finished backtests | **Now** |
| `lab-*` (19 files), `significance` | The JavaScript lab | With `lab/` |
| `equity-p2` | Half to the finished stock test (**now**), half to the stock maths of the page | After the stock trial |
| `stocks`, `stock-trial`, `host-stocks` | The proxy, the stock maths, and the switch between both languages | After the stock trial. Rust has its own versions |
| `env` | Reading `.env`, which the proxy and the lab's downloads do | After the stock trial and `lab/` |
| `paper`, `s2`, the other halves of `harness-tools` and `tools-lib` | The paper book | When paper-v1 ends |
| `contract`, `s3` to `s7`, `s10`, `primitives`, `simulator`, `live-parity`, `golden/` | The old engine | When paper-v1 ends, and the crypto screens go |
| `deep-scan`, `recon`, `scan-service`, `predictive`, `watchdog`, `min-risk`, `stream` | The three crypto screens | With those screens |
| `adapters`, `host`, `order-flow`, `stock-watchdog` | The page | Stay, as long as the page is JavaScript |
| `dev-server` | That Vite never hands out `.env` | Stays with Vite |

## rust/oracle/ and rust/app/check/

None of these is part of a program. They are run by hand.

| Script | What it does | What must happen first | When |
|---|---|---|---|
| `jsnum.mjs`, `core.mjs`, `known.mjs`, `histories.mjs`, `lab.mjs`, `then.mjs`, `market.mjs`, `futures.mjs`, `calendar.mjs` | Save what the JavaScript lab answers | The JavaScript lab goes. The saved answers stay | With `lab/` |
| `fetch.mjs`, `servers.mjs` | Run the JavaScript downloaders against made-up servers | The same | With `lab/` |
| `macro.mjs` | US sessions and macro dates | The same, and the page uses the sessions from Rust | After the stock trial and `lab/` |
| `stocks.mjs`, `stocks-many.mjs`, `stock-answers.mjs`, `made-up-stocks.mjs` | Compare the stock screens' answers in both languages | The stock trial | After the stock trial |
| `compare.mjs` | Saving and comparing, for all the others | The others go | With the last of them |
| `rust/checks/uses.mjs` | Makes the list behind this page | Everything here is archived | Last of all |
| `rust/app/check/` (`page`, `leak`, `refuse`, `fail`, `late`, `switch`) | Opens the finished window unseen and tests it. Also needs Python | Nothing planned | Stays as a build tool |

**A new lock no longer needs Node.** Until now `histories.mjs` had to be run after each one, because its answers depended on the length of the test list. It now begins with the list's first 84 lines, which never change.

## src/

This is the page. It runs inside the window and never in Node, so it isn't in the way. `src/legacy/scoring.js` is the exception: only the paper book's replay and `golden:verify` load it, so it goes with them. The desktop session is moving the stock maths (`src/stocks`, `src/markets`, `src/adapters`) to Rust now. What is left there is known when that work is merged.
