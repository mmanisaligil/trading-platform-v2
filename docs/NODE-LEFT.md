# What still needs Node

Written on 2026-12-31 for the state after both running branches are merged: the Rust downloads and lab commands (phase 3 of [RUST-TAURI-PLAN](RUST-TAURI-PLAN.md)) and the desktop program's stock hub (phase 4). **Later that day you approved the merge and the first archive step:** both branches are in `feat/lab`, and what this page marks **Now** moved to `archive/node-2026-12/`, except `equity:p2` (with `harness/equity.js` and its test) and `fetch-offers`, which you decide separately. `preview` stays too, because it is only a line in `package.json`. So "Now" below means: gone, unless it is one of these. The desktop program finds its folder by `paper/ledger.json` since then.

## The short version

**Nothing runs by itself in Node any more.** The paper book was the last one. You ended it on 2026-12-31, and its daily Windows task is switched off.

**Node still has three jobs:**

1. **The stock trial.** `npm run trial` compares Rust with JavaScript on live prices, for five US sessions. Then this job is over.
2. **Being the reference for the Rust code.** The scripts in `rust/oracle/` run the old JavaScript so that Rust can be compared with it. This ends when the JavaScript behind it goes.
3. **Building and testing the window.** The window shows a web page: Vite packs it and `node --test` tests it. The finished program doesn't need Node. The PC that builds it does, for as long as the page is written in JavaScript.

**Research no longer needs it.** Downloads, locks, both periods and the test list all work from Rust (`rust/README.md`).

| When | What can go | Size |
|---|---|---|
| **Now,** once both branches are merged | The paper book's programs, finished crypto and stock backtests, one-off downloads of failed ideas | 40 of 57 files in `tools/`, 22 of 86 in `lab/`, 4 tests and parts of 3 more, 18 of 29 npm scripts |
| **When you agree that new theories are written in Rust** | The rest of `lab/` with its 19 tests, and most of `rust/oracle/` | 64 files in `lab/`, 5 in `tools/` |
| **After the stock trial** | The trial's script, the browser's Alpaca proxy, and the JavaScript stock maths | 2 files in `tools/`, 4 in `rust/oracle/`, and the part of `src/` that the desktop session names |
| **When you give up the three crypto screens** | TradeRecon, Watchdog and Predictive Engine, and the old engine they run (decision 1 of the plan) | `src/core`, `src/scenarios`, `src/live`, 6 files in `tools/` |
| **Stays as a build tool** | Vite, the linter, `node --test` for the page | – |

**Two things would have broken when the paper book's programs moved. Both were changed with it:**

- **The desktop program finds its folder by looking for `tools/paper/book.js`** (`rust/app/src/project.rs`). It needs another mark in the same change, for example `paper/ledger.json` in a folder whose `.git` is a folder.
- `test/min-risk.test.js` compares the page with `tools/paper/book.js` and `tools/harness/simulator.js`. That part goes along.

**The record stays:** `paper/ledger.json`, `paper/REPORT.md` and `lab/tests.jsonl` are kept for good.

**How this was checked.** `node rust/checks/uses.mjs` reads every import, every file name in a string and the npm scripts, and prints who uses a file. I ran it on a trial merge of both branches (`claude/tauri-app-5a0d9a` at `72b48d6`; its commits up to `74d4715` change nothing on this page). Run it again before archiving. It can't see a name that is put together while a program runs. I looked those up by hand; only the scripts in `docs/research/` and `rust/oracle/` do that.

## What the Rust tests still need as the reference

**No file marked "Now" on this page is needed by a Rust test.** The Rust tests don't start Node. They compare Rust with answers that JavaScript gave once and that are saved in Git (`rust/crates/*/tests/*.json`).

Each saved answer also holds a hash of the JavaScript files behind it. `rust/checks/tests/oracle.rs` turns red when one of those files changes or is missing. **These 52 files have to stay where they are until the comparison is closed:**

| Saved answers | JavaScript files behind them | Until |
|---|---|---|
| The lab's maths, its known results and the replayed theories T14, T18b, T19, T27 and T29 | `lab/core/`: `account`, `clock`, `gbt`, `judge`, `learn`, `register`, `run`, `sealed`; `lab/proof.js`; `lab/crypto/`: `archive`, `dips`, `not-coins`, `panel`, `rollout`; `lab/stocks/`: `bonds`, `index`, `model`, `not-stocks`, `panel`, `weekly`; `tools/lib/significance.js`, `tools/harness/simulator.js`, `src/config/costs.js`; `docs/research/2026-12-30-lab/t27-calendar.mjs` | The JavaScript lab goes |
| Macro data and US sessions | `lab/macro/`: `data`, `fomc`, `sessions`; `src/markets/us-session.js`, `tools/lib/equity-rth.js` | The same, and the stock trial is over |
| The downloads | `lab/crypto/`: `fetch-archive`, `fill-holes`; `lab/stocks/`: `fetch-cboe`, `fetch-daily`, `fetch-funds`, `fetch-splits`, `find-tickers`; `lab/macro/`: `fetch`, `fetch-long`; `tools/equity-history.js`, `tools/lib/alpaca.js`, `tools/lib/equity-rth.js`, `src/stocks/universe.js` | The JavaScript lab goes |
| The stock screens | `src/stocks/`: `days`, `instruments`, `sizing`, `strategies`, `universe`, `verdicts`; `src/ui/stocks/`: `in-js`, `session-view`, `ticket-format`, `watch-view`; `src/adapters/`: `alpaca`, `binance`; `src/markets/us-session.js` | The stock trial is over |

To make the answers again, a script in `rust/oracle/` also loads seven files that have no hash: `tools/lib/`: `args`, `binance`, `env`; `lab/stocks/sec-web.js`; `src/adapters/host.js`, `src/config/intervals.js`, `src/paper/summary.js`.

## npm scripts

| Script | What uses it | What must happen first | When |
|---|---|---|---|
| `paper` | Nobody. It must not be run again | Nothing | **Now** |
| `fetch-funding`, `s1`, `s2` | Nobody. The ended book's protocol named them | Nothing | **Now** |
| `s3` to `s10`, `divergence`, `stat:strict` | Nobody. Finished studies | Nothing | **Now** |
| `equity:universe`, `equity:diag`, `equity:p2` | Nobody. Stock phases P1 and P2 are finished | For `equity:p2`: you agree that its unused last exam is given up. None of its three rules passed | **Now** |
| `preview` | Nobody. It shows the built page in a browser, where the stock screens have no data | Nothing | **Now** |
| `fetch` | Makes the price files that `test/live-parity.test.js` reads. Without them the test is skipped | The crypto screens go | With the crypto screens |
| `golden:verify`, `golden:capture` | The check that the old engine still answers the same. Both need `../legacy/` | The same | With the crypto screens |
| `equity:history` | `lab fetch history` writes the same files. Only `rust/oracle/fetch.mjs` still runs it, for the comparison | The lab in JavaScript goes | With `lab/` |
| `equity:spread` | Nobody runs it now. It samples the spread of stock contracts, which the proposed roadmap leaves to a recorder in Rust (stage 1) | You approve that roadmap, or drop the measurement | Your decision |
| `trial` | The stock trial | Five US sessions without a difference | After the stock trial |
| `dev` | Working on the page in a browser, with the Alpaca proxy | The proxy goes after the stock trial. The rest is Vite | Stays as a build tool |
| `build`, `app` | The desktop program | Nothing planned | Stays as a build tool |
| `test`, `lint` | All JavaScript that is left | They get smaller with it | Stays as a build tool |

## The daily Windows task

"Trading Platform paper book" is disabled (checked on 2026-12-31) and would run `npm run paper`. Nothing needs it. **You can delete it now.** A new paper book in Rust gets its own.

## tools/

| Files | What still uses them | What must happen first | When |
|---|---|---|---|
| `paper-run.js`, `paper/book.js`, `paper/engine.js`, `paper/ledger.js`, `paper-monitor.js`, `funding-cost.js`, `lib/funding.js`, `fetch-funding.js`, `harness/regime-layer.js` | `test/paper.test.js`, part of `test/min-risk.test.js`, and the desktop program for its folder | The two points above | **Now** |
| `run-s1.js` to `run-s10.js`, `harness/run-veto-scenario.js`, `harness/positioning.js`, `harness/carry.js`, `harness/xsection.js` | Three tests: `harness-tools`, `s8-xsection`, `s9-carry` | The three tests go along | **Now** |
| `analyze-ranking.js`, `decide-s1-score.js`, `decide-s3-score.js`, `decide-s4-score.js`, `lib/stats.js` | Half of `test/tools-lib.test.js` | That half goes along | **Now** |
| `measure-divergence.js`, `portfolio.js`, `risk-allocator.js`, `rolling-carry.js`, `stat-harden.js`, `stat-strict.js`, `walk-forward.js`, `golden-coverage.js` | Nobody | Nothing | **Now** |
| `equity-universe.js`, `equity-diagnostics.js`, `equity-p2.js`, `harness/equity.js` | `test/equity-p2.test.js`, which also tests the stock maths of the page | Keep its other half | **Now** |
| `harness/simulator.js` | `lab/proof.js`, `rust/oracle/known.mjs`, `test/simulator.test.js`, part of `min-risk` | The lab in JavaScript goes | With `lab/` |
| `equity-history.js`, `lib/equity-rth.js`, `lib/alpaca.js`, `lib/significance.js` | The lab, `rust/oracle/`, `equity-spread.js`, three tests | The same | With `lab/` |
| `golden-verify.js`, `golden-capture.js`, `golden-fixtures.js` | The check of the old engine | The crypto screens go | With the crypto screens |
| `harness/replay.js`, `harness/htf-align.js`, `fetch-klines.js` | `test/live-parity.test.js`: it proves that the screens say what the backtests said | The same | With the crypto screens |
| `lib/binance.js` | The test above, and the lab for the place of the data folder | Both go | With the later of the two |
| `lib/args.js` | `equity-history.js`, `equity-spread.js`, `fetch-klines.js` | Those three go | With the last of them |
| `equity-spread.js` | See the npm script | See there | Your decision |
| `stock-trial.js` | `npm run trial` and `test/stock-trial.test.js` | The stock trial | After the stock trial |
| `vite-alpaca-proxy.js` | `vite.config.js`, for the panel in a browser; `test/stocks.test.js` | The stock trial, and you use only the desktop program | After the stock trial |
| `lib/env.js` | The proxy, `lib/alpaca.js`, the lab's downloads | Those three go | After the stock trial and `lab/` |

## lab/

All 35 tests that were locked in JavaScript are finished: 33 have a result and 2 were withdrawn. **`lab/tests.jsonl` stays for good.** Both languages use it, and its length sets the marks.

| Files | What still uses them | What must happen first | When |
|---|---|---|---|
| `crypto/`: `fetch-bybit`, `fetch-minutes`, `fetch-options`, `fetch-payday`, `fetch-payments`, `fetch-twins`, `fetch-twin-ticks` | Nobody. Failed ideas and side checks of T29 | Nothing | **Now** |
| `stocks/`: `fetch-auctions`, `fetch-closed-funds`, `closed-funds`, `closed-funds-list`, `fetch-falls`, `fetch-foreign`, `fetch-lastminutes`, `fetch-mornings`, `fetch-premarket`, `fetch-spacs`, `fetch-spac-prices`, `spacs`, `fetch-offers`; `fx/`: `fetch-minutes`, `fetch-ticks` | Nobody | Nothing. `fetch-offers` only if you don't follow the buybacks by hand (`docs/ROADMAP.md`, section 7) | **Now** |
| `stocks/`: `fetch-jumpers`, `fetch-jump-spreads` | The theory in `stocks/jumpers.js`: its lock covers both files | The theory goes too | With the rest of `lab/` |
| `stocks/`: `fetch-sec`, `build-sec`, `sec`, `sec-web`, `fetch-splits` | `test/lab-sec.test.js`. **The only way to fetch SEC filings:** not in Rust, because no finished rule that is worth following needs them | A new idea with filings would need its own module in Rust | With the rest of `lab/` |
| `crypto/fetch-archive`, `crypto/fill-holes`, `stocks/fetch-daily`, `stocks/find-tickers`, `stocks/fetch-funds`, `stocks/fetch-cboe`, `macro/fetch`, `macro/fetch-long` | `rust/oracle/fetch.mjs`. Rust writes the same files | The Rust downloads have been used once for real | With the rest of `lab/` |
| `core/`, `macro/`, `cli.js`, `proof.js` and all theories in `crypto/`, `stocks/` and `fx/` | `node lab/cli.js`, 19 tests, `rust/oracle/`, and the research scripts in `docs/research/` | The three points below | When you agree to the move |

**Before the JavaScript lab goes:**

1. **You say that new theories are written in Rust** (decision 4 of the plan).
2. **You decide about following T27, T29 and T32 on new data** (`docs/research/2026-12-31-lab/FORWARD.md`). T27 and T29 are in Rust. T32 exists only in JavaScript, in `stocks/rebalance.js`.
3. **The comparison with JavaScript is closed.** The saved answers stay in Git and Rust keeps being tested against them. But one Rust test, `rust/checks/tests/oracle.rs`, checks that the JavaScript behind them hasn't changed. It has to go in the same change, or it turns red.

The scripts in `docs/research/` are records and no longer have to run. 26 of them load files of the lab or of `tools/lib/`. Git keeps every version they were run with.

## test/

| Tests | They belong to | When |
|---|---|---|
| `paper`, `harness-tools`, `s8-xsection`, `s9-carry`, half of `tools-lib`, part of `min-risk` | The ended paper book and finished backtests | **Now** |
| `equity-p2` | Half to the finished stock test (**now**), half to the stock maths of the page | After the stock trial |
| `lab-*` (19 files), `significance`, `simulator` | The JavaScript lab | With `lab/` |
| `stocks`, `stock-trial`, `host-stocks` | The proxy, the stock maths, and the switch between both languages | After the stock trial. Rust has its own versions |
| `env` | Reading `.env`, which the proxy and the lab's downloads do | After the stock trial and `lab/` |
| `contract`, `s2` to `s7`, `s10`, `primitives`, `live-parity`, `golden/` | The old engine | With the crypto screens |
| `deep-scan`, `recon`, `scan-service`, `predictive`, `watchdog`, `stream`, the rest of `min-risk` | The three crypto screens | With those screens |
| `adapters`, `host`, `order-flow`, `stock-watchdog`, `book-ended`, `screens-need-no-tools` | The page | Stay, as long as the page is JavaScript |
| `dev-server` | That Vite never hands out `.env` | Stays with Vite |

## rust/oracle/ and rust/app/check/

None of these is part of a program. They are run by hand.

| Script | What it does | What must happen first | When |
|---|---|---|---|
| `jsnum.mjs`, `core.mjs`, `known.mjs`, `histories.mjs`, `lab.mjs`, `then.mjs`, `market.mjs`, `futures.mjs`, `calendar.mjs` | Save what the JavaScript lab answers | The JavaScript lab goes. The saved answers stay | With `lab/` |
| `fetch.mjs`, `servers.mjs` | Run the JavaScript downloaders against made-up servers | The same | With `lab/` |
| `stocks.mjs`, `stocks-many.mjs`, `stock-answers.mjs`, `made-up-stocks.mjs` | Compare the stock screens' answers in both languages. The trial uses `stock-answers.mjs` | The stock trial | After the stock trial |
| `macro.mjs` | US sessions and macro dates | The stock trial, and the lab goes | After the stock trial and `lab/` |
| `compare.mjs` | Saving and comparing, for all the others | The others go | With the last of them |
| `rust/checks/uses.mjs` | Makes the list behind this page | Everything here is archived | Last of all |
| `rust/app/check/` (`page`, `leak`, `refuse`, `fail`, `late`, `switch`) | Opens the finished window unseen and tests it. Also needs Python | Nothing planned | Stays as a build tool |

**A new lock no longer needs Node.** Until now `histories.mjs` had to be run after each one, because its answers depended on the length of the test list. It now begins with the list's first 84 lines, which never change.

## src/

This is the page. It runs inside the window and never in Node, so it isn't in the way. Since the desktop session's `eab31ab` it imports nothing from `tools/`. `src/legacy/scoring.js` is the exception: only the replay behind `live-parity` and `golden:verify` load it, so it goes with the old engine.
