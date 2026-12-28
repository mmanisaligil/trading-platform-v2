# AGENT-HANDOFF — Trading Platform (Strategy Selector engine v0.9)

Living handoff between agent sessions. **Read this at the start of a session;
update it at the end.** Newest log entry first. See `AGENTS.md` for the protocol.
(Project = **Trading Platform**; engine = **Strategy Selector**; **V.I.V.I.E.N.N.E.** = the
AI analyst entity.)

Archived logs:
- research phase (2026-08-31 → 09-03): `docs/archive/AGENT-HANDOFF-2026-08-31_to_2026-09-03.md`
- paper book + panel phase (2026-09-13 → 09-14): `docs/archive/AGENT-HANDOFF-2026-09-13_to_2026-09-14.md`

---

## Current state (keep this block accurate)

### Git
- **`feat/stock-trading`** was branched from `feat/paper-book-and-panel` (`a35925b`) on
  2026-10-11. The stock track, the rename, the audit and the paper runs are **committed**
  there in six commits, `9dd2bb5` to `de4ac3d`.
- **Five parallel sessions** are fixing the hygiene audit, each on its own branch cut from
  `feat/stock-trading`. None is merged yet. `docs/ROADMAP.md` lists which branch has what.
- `master` is 17 commits behind `de4ac3d`. Fast-forward when the user says so. There's no
  remote. Commits are user-triggered.
- **A changed `paper/` folder in the main checkout is normal:** the daily paper run
  updates it and doesn't commit.

### Location (moved 2026-12-28)
- The repo is `C:\MM\trading-platform\strategy-selector`. Beside it: `../legacy/`,
  `../docs/` and `../keys/` (never open). `C:\M` is no longer used.
- `golden:verify` and `golden:capture` read from `../legacy/`, relative to the repo.

### Crypto track: forward paper test (unchanged rules)
- Book **`paper-v1`**: S2 core plus S1 overlay, 4h, nine majors, from 2026-09-04. See
  `tools/paper/book.js` and `docs/PAPER-TEST-PROTOCOL.md`.
- **Reading at the 2026-12-28 12:00 UTC bar (day 115 of 180), from `paper/REPORT.md` at
  `de4ac3d`:**
  - S1: 28 closed, E +0.128, CI [−0.931, 1.723], WR 17.9%, total +3.6R.
  - S2: 8 closed, all losses, E −1.083, CI [−1.108, −1.059], total −8.7R. One open (LINK
    SHORT).
  - Both sleeves are **COLLECTING**. The first decision is **2027-03-03**. No drift.
- **Scheduled:** Windows task "Trading Platform paper book" runs `npm run paper` in the
  main checkout daily at 15:10 local time (12:10 UTC). It logs to `results/paper-run.log`,
  which each run overwrites. It doesn't commit. A missed run is harmless, because each run
  recomputes from the start.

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
  - Stock Watchdog and the Stock Paper Book are placeholders.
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
- **Checks (as of the 2026-12-28 move):**
  - `npm test` passes 176/176 (14 new in `test/stocks.test.js`).
  - `golden:verify` is identical at 245/245.
  - `vite build` is clean.
  - Preview: landing, both hubs, Stock Recon and the Order Ticket (LONG/SHORT) were
    checked, and the crypto Paper Book is unaffected.
  - The only console errors are intermittent `ERR_CONNECTION_RESET`s from fapi. Node sees
    the same resets, so the tools retry.

## Next actions and open questions

In **`docs/ROADMAP.md`**, the only place they are kept. Now: merge the five audit branches.
Next: stock P2, which starts with a pre-registration spec.

---

## Log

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
