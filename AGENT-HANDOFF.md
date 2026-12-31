# AGENT-HANDOFF — Trading Platform (Strategy Selector engine v0.9)

Living handoff between agent sessions. **Read this at the start of a session;
update it at the end.** Newest log entry first. See `AGENTS.md` for the protocol.
(Project = **Trading Platform**; engine = **Strategy Selector**; **V.I.V.I.E.N.N.E.** = the
AI analyst entity.)

Archived logs:
- research phase (2026-08-31 → 09-03): `docs/archive/AGENT-HANDOFF-2026-08-31_to_2026-09-03.md`
- paper book + panel phase (2026-09-13 → 09-14): `docs/archive/AGENT-HANDOFF-2026-09-13_to_2026-09-14.md`

---

## Design questions

### rust-port, step-back review of 2026-12-31 (six fixes, blind review, then checked against the code; nothing refactored)

**Rules behind the faults:** (1) numbers equal JavaScript's, special inputs first; (2) answers copy JavaScript, guards serve their purpose even
where JavaScript's don't; (3) a guard has a planted fault it always catches and a clean case it always passes; (4) outside data becomes a typed value or a
refusal with a reason, once, at the edge; (5) a saved answer or fingerprint names everything it depends on.

| Predicted fault | Found | Where |
|---|---|---|
| Other special numbers differ | HANDLED for `exp`, `log`, `round`, `min`, `max`. Small gap: `nearly_pow(1, NaN)` is 1, in JavaScript NaN; only T27 uses it, with whole growth numbers | `jsnum/tests/node.rs:155`, `jsnum/src/math.rs:8` |
| Other damaged lines of the test list crash | **GAP.** A line without `event`, `id` or `pass` stops the program with a panic instead of a refusal. No wrong result can come of it | `lab-core/src/list.rs:63`, `:67`, `:77`, `:85`, `:98`, `:107` |
| Leaks further ahead or by publication date | HANDLED in Rust (four days ahead, figures by the moment they were known). **GAP** in JavaScript, left alone: its check still misses the last cut. A figure revised later can't be noticed by any such check; first-published files are the answer there | `lab-core/tests/leaks.rs:175`, `lab-core/src/run.rs:200`; `lab/core/clock.js` |
| Two branches each lock a test | **GAP** by custom only: nothing refuses it, and marks given on each branch would be too easy after the merge. Git does show a conflict | `lab-core/src/list.rs:155` |
| Line endings, flags, dependencies | HANDLED: line endings, lock file, settings, compiler and target. Small gap: `RUSTFLAGS` from the environment isn't recorded | `lab-core/src/rules.rs:17`, `:77`, `list.rs:190` |
| Ties and missing values sort differently | HANDLED: stable sorting, ties by name, missing values left out before | `jsnum/src/order.rs:4`, `lab-stocks/src/model.rs:214`, `panel.rs:287` |

**Recommendation: defer.** Check the fields once in `Rows::parse` and record `RUSTFLAGS` when `lab-core` is next opened for another reason: its files are in the
fingerprints of locked tests, and none of the gaps can give a wrong answer today. Until then: **lock tests only in the main checkout, never on a branch.**

### map-judge, step-back review of 2026-12-31 (11 fixes, blind review, then checked against the code)

**Rules behind the faults:** (1) a family has one bar and every question in it one p; (2) two models may differ only in what they know; (3) equal money is settled from earlier forecasts only;
(4) one number is estimated, and size, direction and p all belong to it; (5) decisions are checked at the moment they are made, not when they are over; (6) a guard counts only once it was seen to fail.

| Predicted fault | Found |
|---|---|
| A late fact decides whether or how to trade, and the result hides it | **Was a GAP, closed:** `map_core::Trade::decided`, compared by `study::leaks`; the sign of later negative numbers turns |
| Facts dated by their period, not their publication | **GAP** the judge can't see. The readers keep first-published figures with their moment |
| A curved copy of a base fact adds something to the line | **GAP**, small. Written down in `JUDGE.md`, "What it can't see" |
| More money through holding longer | HANDLED: every question has a fixed span |
| Studies arrive one by one and the bar moves | HANDLED: unanswered questions count with p = 1 |

**Recommendation: keep the design.** All rules now have a test with a planted fault. No further change of the judge after the freeze.

## Current state (keep this block accurate)

### Git
- **`feat/stock-trading`** was branched from `feat/paper-book-and-panel` (`a35925b`) on
  2026-10-11. The stock track, the rename, the audit and the paper runs are **committed**
  there in six commits, `9dd2bb5` to `de4ac3d`.
- **Four of the five audit branches are merged** there with `--no-ff` (HEAD `df0fc02`):
  toolchain, cleanup, records, tests. the frontend rework is merged into `feat/lab`
  (`80ebf06`, 2026-12-30), approved by the user after a look at it.
- **The move to Rust and Tauri is approved** (2026-12-30). Phase 1, the desktop app, and phase 2, the lab, are built and **merged
  into `feat/lab`** on 2026-12-31 (`998aa2d`, `50c3cad`), approved by the user. `npm run app` builds the program, `rust/README.md` explains both parts.
  **Phases 3 and 4 are merged too** (2026-12-31, `b44c549`, `f62ea59`): downloads, lab commands and the base of a paper book in Rust, and the stock screens answered by Rust. The unused JavaScript moved to
  `archive/node-2026-12/`. What still needs Node: `docs/NODE-LEFT.md`. Open: comparing the stock answers on five US sessions (`npm run trial`, 0 of 5 done). A new lock no longer needs `histories.mjs`.
  New theories stay in the JavaScript lab until the user agrees to move.
- **Start with `docs/REBUILD-PLAN.md`**, approved 2026-12-29: a new core in `lab/` with separate stock and crypto engines.
  Its background is `docs/research/2026-12-29/MASTER-REPORT.md`, which found faults in the S1 and S9 backtests and in the
  stock account replay; none is fixed.
- **`feat/lab`** (branched from `feat/stock-trading`) holds that core. How to use it: `node lab/cli.js count|lock|find|confirm|list`.
  Results: `docs/LAB-FINDINGS.md`. Rules that bite: don't edit `lab/core`, `lab/macro`, `tools/lib/significance.js` or a
  theory's own files between its lock and its confirm; run stock and crypto panels with `--max-old-space-size=5000`, two at
  most; loaders stop at the sealed dates, never work around that.
  - **State 2026-12-31: 35 locks, 27 rounds. T29 passed every mark and has earned next to nothing since 2025; there is no method for real money.** Failed that night: T30, T32 (near miss), T33.
    No variant of T29, T32 or T33 may be tested on the same years. What new data could decide: `docs/research/2026-12-31-lab/FORWARD.md`; what was written before each lock: `LOCKS.md` beside it.
  - **State 2026-12-30: 31 locks. T27 (`lab/stocks/bonds.js`) passed both periods as locked,** the first to do so. Attacks on it:
    `docs/research/2026-12-30-lab/attack-T27-*.md`. They found that `bonds.js` takes its calendar from the finished yields and so
    knew two hurricane closures. Corrected, it ties with the pooled mark, so don't call it proven. `bonds.js` is unchanged, because a
    locked rule isn't edited; a new version needs a calendar made in advance. The leak check in `lab/core/clock.js` changes values,
    never dates, so it can't find such a fault in any rule. Don't compute T27 for 2025 or later: `data/macro/DGS10.json` already reaches
    into the sealed years, so cut at 2025-01-01 in every side calculation.
  - **SEC data** in `data/sec/` (git-ignored): `fetch-sec.js` downloads, `build-sec.js` turns it into events, `company.js` ties
    companies to price series by date, `eventbook.js` is the shared event test, `fetch-offers.js` reads buyback offers. All SEC
    requests go through `sec-web.js`; its contact address never leaves `.env` except to sec.gov.
- `master` is far behind. Fast-forward when the user says so. The remote is `origin`, a **public** repository: nothing personal or secret may be committed. Pushes are
  user-triggered.
- **`paper/` no longer changes.** The book ended on 2026-12-31 and its daily task is switched off.

### The map (stages 1 and 2 of the roadmap), state of 2026-12-31
- **Stage 1 is built and merged into `feat/lab`:** judge, table of facts, outcomes, costs, recorder, SIP against IEX, study 0. All data that the 88 questions need is in `data/map/`; only books and trades of ten more coins on the free days still load, which no question uses.
- **The recorder runs** since 2026-12-31 13:14 UTC as a background task of the coordinating session, from `data/recorder-program/`. It ends with a reboot or when the app is quit. See it with
  `data/recorder-program/recorder.exe status --into data/recorded`; start it again with the words at the top of `rust/crates/recorder/src/lib.rs`. No Windows task is installed: the user saw it and decided against it on 2027-01-01, so don't ask again. After a restart of the PC or the app, start the recorder by hand.
- **Stage 2: the 88 questions are FROZEN** since 2026-12-31, 23:32 (`map/register.json`, hash `3cd95ce5…`). Every study is built and merged; the words are in `docs/research/map/QUESTIONS.md`. 85 can be answered; F02 and G04 have too few dates, G03 is void (no free data). All 88 stay in the count.
  Eleven are at most "promising", because their data is too short: C05, C06, C11, C12, D03 to D06, E04, G01, G02. D17: a yes can also mean only that one coin is calmer.
- **All 88 are asked (2027-01-01).** Result in `docs/research/map/GATE-2.md`: 9 real, all timing within a minute and at most 0.1 bp; money 0 of 50, risk 0 of 18. No trade of its own, so stage 3 is not begun. **RESEARCH IS PAUSED (user, 2027-01-01): wait for the recorder's data for some months, no new research until then.** That includes the described entries, new studies, and the download of ten more coins' books, which was stopped because it slowed the recorder. The same years aren't searched again. The 46 described entries (`cargo run --locked -r -p map -- describe <id>`) carry no verdict.
- **The panel's Research screen** (`#/research`, 2027-01-01) shows the map's 88 answers and what the recorder is doing. It reads `map/results.json` (written by `map-core/examples/screen.rs`, so the map's fingerprint stays the same) and `data/recorded/status.json`. It can't start the recorder.
- **The panel's Macro screen** (`#/macro`, 2027-01-01, asked for by the user) is background without any signal. Sources: FRED (key in `.env`), Binance's XAUUSDT contract, Alternative.me and CoinGecko without a key. CoinGecko has no free history, so Bitcoin dominance shows today's value only. The names of the sources and FRED's notice must stay on the screen: their terms ask for it. `cargo run --release -p feeds --example background -- .` prints what the window gets.
- **Stock comparison:** 1 of 5 sessions done (2026-12-31, 80 checks, no difference). Start `npm run trial` on 4, 5, 6 and 7 January 2027. It isn't research: it checks Rust against JavaScript before Node is removed.
- **The recorder's limits:** about 1 GB a day, it stops by itself below 50 GB free, so about six months fit. It runs only while the app is open and the PC is on.

### Location (moved 2026-12-28)
- The repo is `C:\MM\trading-platform\strategy-selector`. Beside it: `../legacy/`,
  `../docs/` and `../keys/` (never open). `C:\M` is no longer used.
- `golden:verify` and `golden:capture` read from `../legacy/`, relative to the repo.

### Crypto track: forward paper test (ended 2026-12-31)
- **The user ended `paper-v1` early, without a verdict.** Protocol, Amendment 2. Its programs are archived; never edit the ledger.
  The next book is a new one in Rust. The points below describe the ended book.
- Book **`paper-v1`**: S2 core plus S1 overlay, 4h, nine majors, from 2026-09-04. See
  `archive/node-2026-12/tools/paper/book.js` and `docs/PAPER-TEST-PROTOCOL.md`.
- **Reading at the 2026-12-28 12:00 UTC bar (day 115 of 180), from `paper/REPORT.md` at
  `de4ac3d`:**
  - S1: 28 closed, E +0.128, CI [−0.931, 1.723], WR 17.9%, total +3.6R.
  - S2: 8 closed, all losses, E −1.083, CI [−1.108, −1.059], total −8.7R. One open (LINK
    SHORT).
  - Both sleeves are **COLLECTING**. The first decision is **2027-03-03**. No drift.
- **Switched off:** the Windows task "Trading Platform paper book", which ran it daily at 15:10. It still exists.

### Stock track: P0 and P1 built 2026-10-11 (`docs/STOCKS-PLAN.md`)
- **Decisions**, the user's and the agent's defaults: `docs/DECISIONS.md`.
- **Data layer:**
  - `.env` holds the Alpaca keys. It's git-ignored; the template is `.env.example`.
  - `tools/lib/env.js`.
  - `tools/lib/alpaca.js`: SIP bars cached in `data/equity/` (split-adjusted; the tail
    overlap check rebuilds after a corporate action), plus the calendar and assets.
  - Free tier: SIP history from 2016, the last 15 minutes refused, 200 requests/min.
- **Session model:** `src/markets/us-session.js`, built from Alpaca's calendar. It
  handles DST and early closes; states are PRE / RTH / POST / CLOSED.
- **Venue:**
  - `src/stocks/instruments.js` filters `contractType TRADIFI_PERPETUAL` +
    `underlyingType EQUITY`.
  - `fetchEquityPerps()` lives in `src/adapters/binance.js`.
- **Account math:** `src/stocks/sizing.js`.
  - Quantity is rounded down to the 0.01 step; an odd step count puts the extra step on
    TP1; a single step can't be split.
  - Fees are taker 0.05% / maker 0.02% (conservative VIP0).
  - Includes an approximate isolated liquidation price and the ticket's dollar paths.
- **Universe us-eq-v1** (60 tickers, frozen in `src/stocks/universe.js`) came from
  `npm run equity:universe`. Criteria:
  - median Binance volume of at least $2M/day over 14 days
  - an Alpaca ticker
  - not leveraged, not a preferred
  - splits 50/50 at today's price
  - **Selection bias is stated in the file:** it's today's popular names applied to ten
    years of history.
- **Panel:**
  - Hubs at `#/crypto` and `#/stocks`; the nav adapts its modules, pill and clock (4h
    countdown vs the US session countdown).
  - **Stock Recon** (`#/stockrecon`): perp vs IEX tape, basis, spread, funding, quantity
    and legs, and session-aware banners.
  - **Order Ticket** (`#/ticket/<PERP>`): R-fill, dollars per path, Binance steps, and a
    copy button.
  - **Stock Watchdog** (`#/stockwatch/<PERP>`, 2026-12-28): candles, levels and the three setups.
    All three carry a "failed its test" verdict. The Stock Paper Book is a placeholder.
  - Alpaca goes through **`tools/vite-alpaca-proxy.js`**, which is GET-only and
    allowlisted. Orders, positions and account are refused, and a test pins this.
- **P1 diagnostics** (`npm run equity:diag`, findings in `docs/EQUITY-DIAGNOSTICS.md`).
  In regular hours the perp **tracks the tape**: 5m correlation 0.985, |basis| 9 bp (a
  premium in all 60), no lead or lag.
  - **Pre-market is noisy:** correlation 0.85.
  - **The perp has already priced the gap at the open:** slope 1.00, an 8 bp miss on a
    184 bp median gap. That rules out a "perp predicts the open" strategy.
  - **Perp klines are not split-adjusted.** CRWD shows 4.00× for 17 days; those days
    are flagged and excluded.
  - **Funding:** the median is 0, but 3.1% of settlements are at least 0.10%, up to the
    2% cap on BNC, MSTR, COIN and CRCL. 16:00 UTC is inside regular hours, so the
    Order Ticket now shows the next settlement and its cost.
- **Checks at the 2026-12-28 move** (current numbers are in the newest log entry):
  - `npm test` passes 176/176 (14 new in `test/stocks.test.js`).
  - `golden:verify` is identical at 245/245.
  - `vite build` is clean.
  - Preview: landing, both hubs, Stock Recon and the Order Ticket (LONG/SHORT) were
    checked, and the crypto Paper Book is unaffected.
  - The only console errors are intermittent `ERR_CONNECTION_RESET`s from fapi. Node sees
    the same resets, so the tools retry.

## Next actions and open questions

In **`docs/ROADMAP.md`**, the only place they are kept. A new roadmap was proposed on 2026-12-31 and waits for the user's approval.

---

## Log

### 2026-12-31 (morning): the desktop app and the Rust lab merged
- No conflicts. On the merged code: 431 JavaScript tests, 157 Rust tests (3 of them the app's own), both linters and golden clean; every saved answer matches Node; the app's own checks find no problem.
- Two Rust tests failed at first, because T32 and T33 were locked after their expected answers were saved. Written again by JavaScript; only marks and p-values changed.
- **Next:** phase 3 (new theories in Rust) or phase 4 (live data and stock maths) of `docs/RUST-TAURI-PLAN.md`. Both are the user's call. The user hasn't tried the app by hand yet.

### 2026-12-31 (night) — lab rounds 11 to 27: one rule passes, none is worth money now
- **Locked:** T29 passed, T30 failed, T32 near miss, T33 failed. T28 and T31 were prepared and not locked. Details: `docs/LAB-FINDINGS.md`.
- **Searched and dropped:** options, closed-end funds, shell companies, closing auctions, night against day returns, foreign month-end bonds, slow trend and carry, 37 ideas of Codex from our own archive, venues without fees, sudden falls in US stocks, twin contracts on one coin.
- **New data** (git-ignored): `data/equity/auction/`, `data/vision/1m/` for the payment rule, `data/yields/`, `data/venues/`. Fetchers are in `lab/stocks/` and `lab/crypto/`.
- **Lint** now treats `docs/research/**/*.mjs` as Node scripts and allows leftover names there, because they are kept as they were run.
- **Next:** the user's decisions in `docs/ROADMAP.md` (follow the three rules on new data or not; sealed months). Grok is out of its weekly limit until about 5 January.

### 2026-12-30 (evening) — lab round 9: SEC tests fail, month-end Treasuries come close
- T25 (earnings drift) and T26 (insider clusters) failed the first period. T27 passed both as locked; with a calendar fault corrected it ties
  with the last mark. Details: `docs/LAB-FINDINGS.md`, round 9.
- Buybacks with priority for small holders: a record of 63 offers instead of a test, because too few fall in the second period.
- Round 10 was research only: neither Codex nor Grok nor the session could name an idea worth a lock, so the search stopped.
- **Checks:** `npm test` 370 pass, `golden:verify` 245/245, lint has only the two known names.
- **Next:** the user's decision on following T27 on paper and on the sealed years (`docs/ROADMAP.md`).

### 2026-12-28 (night) — stock P2 run, Stock Watchdog, remaining bugs
The user asked for the roadmap to be worked through overnight. Committed the next day.
- **Stock P2: registered, run, and none of E1, E2, E3 passes** (`docs/STOCKS-P2-SPEC.md`, `docs/STOCKS-P2-FINDINGS.md`).
  The spec is hash-locked; the holdout from 2025 on was not opened. E1 and E3 were rebuilt in Python and agree.
- **New code:** `src/stocks/{strategies,days,verdicts}.js`, `tools/equity-{history,spread,p2}.js`,
  `tools/harness/equity.js`, `tools/lib/{equity-rth,significance}.js`, `tools/stat-strict.js`.
- **Checks:** `npm test` 302 pass, `golden:verify` 245/245, build clean, `npm audit` 0, paper-book sources unchanged.
  Stock Watchdog was checked in the browser with the market open and closed, at three widths and 200% zoom. Not checked:
  before the open.
- **Stock Watchdog** is built. It reads the free IEX feed, which skips bars on thin tickers; below 90% coverage it says
  that it can't judge.
- **The four remaining bugs** from the roadmap are fixed, and unused variables are down from 11 to two (both in files the
  frontend branch rewrites).
- **Stricter crypto statistics** ran on the published family. S2 stays unconfirmed.
- **S1's fill rate** on paper equals its backtest (53%).
- **The frontend branch is finished** (20 commits). Merge steps are in the roadmap.

### 2026-12-28 (evening) — four branches merged, Order Ticket fixed
- **Merged at the user's request:** toolchain, engine and tools cleanup, project records,
  tests. No conflicts, paper-book fingerprint unchanged (`5332affbd42d`).
- **The `.env` leak is closed.** On the merged code `/.env`, `/.env::$DATA` (also with
  `?raw` and through `/@fs/`) and `/.git/*` all answer 403. `npm audit` finds nothing.
- **Fixed four Order Ticket bugs** (`src/stocks/sizing.js`, `src/ui/screens/order-ticket.js`):
  - A level of zero, below zero or missing is refused.
  - Prices and quantities stay on steps such as 0.25. No contract uses one today.
  - A late price answer for the previous ticker is dropped.
  - Prices are fetched again on every ticker change. Until they arrive the old ticket is
    cleared. A lost connection retries every 5 seconds; a refusal by Binance (429/418) doesn't.
    Each ticker change now costs about 55 of Binance's request weight (it was 0).
- **Checks:** `npm test` 267 pass, 0 fail, 4 `todo` (known bugs, see the roadmap);
  `golden:verify` 245/245; build clean. The ticket was checked in the browser: ticker
  switch, fast double switch, zero levels on both sides, lost connection.
- **Lint reports 11 unused variables** in files this work didn't touch. They were there
  before the merge (17 on the toolchain branch; the cleanup removed six).

### 2026-12-28 (later) — committed, book run and scheduled, audit fixes started
- **Committed** the stock track, the rename and the audit on `feat/stock-trading` (six
  commits, `9dd2bb5` to `de4ac3d`). This replaces "Nothing committed" in the two entries
  below.
- **The user approved the whole audit fix plan**, per the coordinating session's brief. Five parallel sessions are working on it:
  toolchain, engine and tools cleanup, project records, missing tests, frontend rework.
- **Ran the paper book** through the 12:00 UTC bar (day 115), with no drift, and scheduled
  it daily (see Current state).
- **Project records (`claude/project-records-c48bd1`), documentation only:**
  - New: `README.md`, `docs/DECISIONS.md`, `docs/CHRONICLE.md`, `docs/ROADMAP.md`.
  - `AGENTS.md` no longer asks for commit trailers.
  - `CLAUDE.md` lists the commands and tools it was missing.
- **Needs the user's ruling:**
  - Hard rule 2 calls the engine byte-identical to v8.1. `docs/ENGINE-FIXES-v09.md` records
    one deliberate change since (FIX-01), and `golden:verify` compares with
    `test/golden/baseline-v09.json`. The same doc and `tools/golden-verify.js` also call the legacy
    engine v8.2.0, not v8.1.
  - The protocol and the generated report give GO only at or above the reference. The code
    (`classifyWindow` in `tools/paper/ledger.js`) gives GO from half the reference up. The
    protocol names no verdict for that middle range. It should be settled before 2027-03-03,
    and the code is frozen for `paper-v1`.
  - The protocol (A1.5) says to commit the ledger. `AGENTS.md` says only when the user
    asks, and the daily task doesn't.
  - The key files sit in `../keys/` at the user's request, but the `C:\MM` rules keep
    secrets out of there (audit finding 15).

### 2026-12-28 — moved to C:\MM, renamed, audited
- **The user renamed the project to Trading Platform.** Strategy Selector stays as the
  engine's name. Changed in the page title, nav, landing line, `CLAUDE.md` and `AGENTS.md`.
  The package name is unchanged.
- **Moved** from `C:\M\Agentic Tools\02 Trading Panels`: v0.8 and the backtesting folder,
  the four spec and audit documents, the four key files (unopened) and the old session
  transcripts. The original v0.9 and `archived` are still there.
- **Fixed the golden fixture paths** in `tools/golden-fixtures.js`. They now resolve from
  the file's own location, not `C:\M`.
- **Checks:** `npm test` 176/176, `golden:verify` 245/245 with the old paths gone, `vite
  build` clean, paper-book fingerprint unchanged (`5332affbd42d`). Landing, the crypto hub
  and Stock Recon checked in the browser.
- **Left alone on purpose:** old names in comments in `src/core/math.js`,
  `src/config/opts.js` and `src/config/tfc.js`. The paper book fingerprints those files.
- **Audited** the codebase: `docs/HYGIENE-AUDIT-2026-12-28.md`. Nothing committed.

### 2026-10-11 — status review, paper run, stock track P0 + P1
- **Status review for the user.** Ran `npm run paper`, the first run since 09-14. It took
  the book to day 37, with no drift.
- **Found the venue.** Binance lists **179 US-equity TradFi perps** (plus HK, KR and CN
  equities, commodities, FX and pre-IPO). They're young (the oldest is from January 2026)
  and thin compared with crypto. They trade 24/7, and the weekend bars are flat.
- **The user chose the stock track.** Built P0 and P1 as listed in Current state.
- **P1 caught two venue facts:** perp klines are not split-adjusted (CRWD), and the
  funding tail reaches 2R on crypto-linked names.
- **Bugs caught in review:**
  - Stock Recon measured weekend moves against *Thursday's* close (the snapshot's
    `prevDailyBar`). Fixed with `referenceClose`, which is tested.
  - Python's text mode wrote CRLF into edited files. Normalized back to LF.
  - The hub grid stretched to full height. Fixed.
- **Not done:** no strategy, no backtest, nothing committed.
