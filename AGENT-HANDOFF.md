# AGENT-HANDOFF — Strategy Selector v0.9

Living handoff between agent sessions. **Read this at the start of a session;
update it at the end.** Newest log entry first. See `AGENTS.md` for the protocol.
(Project = **Strategy Selector**; **V.I.V.I.E.N.N.E.** = the AI analyst entity.)

The research-phase log (2026-08-31 → 2026-09-03, S1 calibration through stat
hardening) is archived verbatim in `docs/archive/AGENT-HANDOFF-2026-08-31_to_2026-09-03.md`.

---

## Current state (keep this block accurate)

- **Branch: `feat/paper-book-and-panel`** (off `master` at `a5720aa`; no remote). It's
  ahead of master by eight commits. Fast-forward master when the user says so.

  | Commit | Content |
  |---|---|
  | `93b3402` | `feat(paper)`: the paper book |
  | `f56b3ff` | `feat(ui)`: panel phases 1 and 2 |
  | `ce31fc0` | `docs`: the reset |
  | `f038717` | `feat(ui)`: TradeRecon |
  | `77744b1` | `chore(paper)`: ledger runs through the 16:00 bar |
  | `0e892aa` | `docs` |
  | `d9f29a2` | `feat(ui)`: Watchdog plus the stream-routing fix |
  | `cdfbe86` | `docs` |

  **UNCOMMITTED:** the Predictive Engine (phase 5) — `src/ui/screens/predictive.js`,
  `src/ui/predictive/`, `src/ui/styles/predictive.css`, `src/ui/scan-service.js`, the
  `src/adapters/binance.js` additions (`openCombined`, `openOrderFlowStream`,
  `fetchDepth`, `fetchAggTrades`), the scanner's compression field, `test/predictive.test.js`,
  and the `main.js`/`modules.js`/`traderecon.js` wiring. Also these docs and the ledger
  run through the 2026-09-14 12:00 bar.
- **Phase: FORWARD PAPER TEST.** Backtesting is finished. **No real capital, and no
  live orders.** The plumbing doesn't even have an order path.
- **Research verdict (settled):** after walk-forward, honest costs and multiple-testing
  correction, **no scenario is a confirmed edge** (`docs/STAT-HARDENING-FINDINGS.md`).

  | scenario | status |
  |---|---|
  | S2 compression breakout | least-bad survivor; not significant after search correction → **paper core** |
  | S1 trend continuation (LONG) | regime bet, sign flips window to window → **paper overlay** |
  | S9 funding carry | decayed through zero on recent windows — not on the book |
  | S3, S7 | retired (proven anti-edges) |
  | S4, S5, S6, S8, S10 | parked (unconfirmed leads) |

- **Paper book `paper-v1`** (`tools/paper/book.js`): S2 (4h, market, fixed) + S1 (4h,
  limit, fixed, LONG), nine majors, forward start **2026-09-04 00:00 UTC**, every E[R]
  net of fees **and funding**. No regime gate: regime is tagged on each trade and read
  at review time (protocol Amendment 1).
  - **Run:** `npm run paper` after any 4h close. It recomputes the book from the start,
    merges into the append-only `paper/ledger.json`, and rewrites `paper/REPORT.md`.
    Missing runs loses nothing.
  - **Integrity:** there's a fingerprint over every source that can change a signal, a
    fill or an R. A changed source makes the run refuse to write unless it's given
    `--accept-change "<reason>"`. Logged signals, plans and final outcomes are immutable;
    any violation becomes DRIFT, exits 3 and shows in the report.
  - **Verified:** the paper engine re-run over 2021→2026 reproduces the WF backtests
    **trade for trade**: S2 328/328, S1 1019/1019, same R and same exit bar. Also:
    `npm test` 141/141 and `golden:verify` 245/245 identical. The refactored tools
    reproduce their documented numbers (monitor S2 KILL −0.303 and S1 GO +0.222;
    funding 0.073 → 0.051). An immediate re-run on the same bars was a clean no-op (no
    events, no drift), so the merge is idempotent on real data.
- **Frontend: phases 1 and 2 are done** (plan: `src/ui/modules.js`; the v0.8 look carried
  over).
  - `npm run dev` serves `http://127.0.0.1:5190`. It has the landing page (grid canvas,
    live FAPI and ledger status), the nav (UTC clock plus a countdown to the next 4h
    close) and the **Paper Book** screen.
  - Paper Book shows sleeve state cards (the protocol verdict, reference band, horizon
    meters), a cumulative net-R step chart, open and pending positions, closed trades,
    the regime lens, integrity (drift, fingerprint, runs), windows, and an event log. It
    reads `paper/ledger.json`, which is now self-describing (the book's rule, references
    and sleeves). Sleeve states come from the same `bookState()` the CLI uses.
  - The engine seam is `src/live/evaluate.js`. `test/live-parity.test.js` proves it
    equals `replay()` bar for bar on BTCUSDT 4h (June–September 2026) for **all 8
    registry scenarios**.
  - Chart colours are validated with the dataviz validator: `--cyan2` for S2 and
    `--purple` for S1 on `--bg2`.
  - Checks: `vite build` is clean (34 KB JS), `npm test` passes 142/142, and there are no
    console errors.
- **Frontend phase 3: TradeRecon is done** (the scenario scanner, `#/traderecon`).
  - It loads the universe (528 USDT-M perpetuals) and a live price stream: the
    miniTicker WebSocket, with reconnect and a 15-second stale watchdog.
  - Scopes: the book (9 majors, auto-scanned on entry), top 50, top 100, or all. Scans
    run through a paced queue (3 concurrent, 150 ms spacing, a weight ceiling when the
    header is readable); buttons are +25, STOP, and AUTO (rescan when a bar closes).
  - One `analyze()` per (pair, timeframe, bar). The result is cached by bar, so filters,
    sort and rescans within a bar cost nothing.
  - Each registry scenario gets a pip: paper signal / research / below reward floor /
    vetoed / no direction / timeframe n/a. Hover shows the vetoes; clicking a row opens
    the scenario board with each scenario's geometry.
  - The PAPER SIGNAL column is honest about scope. It tags UNTESTED TF off 4h and OUTSIDE
    BOOK off the majors. On the book it tags LOGGED · status or NOT YET LOGGED, by
    matching the ledger id `${code}:${symbol}:${barOpen}`.
  - There's no score column. Pip logic lives in `src/ui/recon/pips.js` and is tested in
    `test/recon.test.js`.
- **Frontend phase 4: Watchdog is done** (`#/watchdog/<SYMBOL>/<tf>`; the ◉ button on
  each TradeRecon row opens it).
  - Left column:
    - **A** live ticker: last price, bid/ask, mark, index, spread, funding plus a
      countdown.
    - **B** the last 8 closed candles, plus the forming one (display only).
    - **C** market state: volatility regime, 50/200 trend, the HTF stack, ADX, RSI,
      ATR, squeeze, BoS, CHoCH, zone, CVD.
  - Right column:
    - **D** the scenario board: every declared veto marked ✓ passed or ✕ fired
      (`not-reached` when the direction never resolved), the geometry, and score
      telemetry collapsed.
    - **E** a structural map: S/R, the focus scenario's target, stop and limit, EMAs,
      POC and VWAP.
    - **F** levels from the scenario's own `sN-geometry`.
  - **The verdict** is one of: PAPER SIGNAL (4h and on the book only), SIGNAL SHAPE ON
    UNTESTED GROUND, research-only, or NO PAPER SIGNAL. It comes with each paper
    scenario's reason, the ledger status of this bar's signal, the pair's open paper
    positions, and the backtest regime lens as context.
  - It rescans on each bar close, has PREV/NEXT with `[` and `]`, and shares the
    universe cache with TradeRecon (`src/ui/universe.js`).
  - The logic lives in `src/ui/watchdog/board.js` (pure, tested).
- **Frontend phase 5: the Predictive Engine is done** (`#/predictive`). It's rebuilt as
  the **S2 compression watch**, a watch list and never a signal.
  - **The list:** pairs in a squeeze (Bollinger inside Keltner) or released this bar,
    sorted by squeeze length. Columns: squeeze bars, the momentum *lean* (not a
    direction), range depth against S2's V4 floor, distance to each edge in ATR,
    today's volume against the V2 threshold, and the S2 pip.
  - **The detail panel:** what S2 will test on release (V2, V3 and V4 read from
    `S2_PARAMS`), a ladder of the V3 zones and S2's conditional stop and target (from
    `s2-geometry`), and no R claimed.
  - **Live order flow**, labelled unvalidated:
    - CVD bucketed by wall-clock minute (fixes audit M-03), flagged "covers Xs" until
      each window has real data behind it
    - order-book imbalance from depth10 *snapshots* (fixes M-02)
    - liquidations by side
    - REST sampling when the stream isn't delivering
  - It shares TradeRecon's bar-keyed scan cache (`src/ui/scan-service.js`), so a pair
    scanned on either screen is free on the other.
  - The pure logic lives in `src/ui/predictive/compression.js` and `orderflow.js`, both
    tested.
- **Binance stream routing (measured 2026-09-13 and 14):** market data (the mini ticker,
  the all-market array, mark price, klines, aggTrade, forceOrder) arrives only under
  `wss://fstream.binance.com/market/…`. The book ticker and partial depth (depth10)
  arrive only under `/public/…`.
  - The legacy `/ws/!miniTicker@arr`, which TradeRecon used, accepts the connection and
    then sends nothing. The legacy `/stream` sends only book tickers.
  - Fixes: `openStream` now calls a feed "live" only once data arrives, and marks a
    silent-but-open socket stale. Both screens fall back to REST polling (Watchdog 10 s,
    TradeRecon 30 s) while a stream isn't delivering. There's a test in
    `test/stream.test.js`.
  - One early in-browser probe failed on every route, but that didn't reproduce: the
    preview connects fine on the new routes.
- **Latest forward reading (the 2026-09-14 12:00 UTC bar, day 10 of 180; the trades are
  unchanged since day 9, plus one more S1 signal skipped because a position is open):**
  - S2: 1 closed (−1.13R).
  - S1: 9 closed at E −0.78 net (1 win, 8 losses, all BULL-tagged), plus 1 open (ETH).
  - Both sleeves are **COLLECTING**. Before 180 days and 20 closed trades, the numbers
    decide nothing. Don't react to them.

## Next actions

1. **Keep the book fed.** Run `npm run paper` at least daily; ideally after each 4h
   close. No scheduler is set up yet. Options are a Windows Task Scheduler entry or a
   Claude scheduled task, and either needs the user's go-ahead. A late run is harmless.
2. **Commit** this session's work and then the ledger regularly (only when the user asks
   — commits are user-triggered). The ledger's git history is the pre-registration
   evidence.
3. **First real decision point: 2027-03-03** (180 days after start), and only if a sleeve
   has 20 or more closed trades by then. Until then, review `paper/REPORT.md` monthly for
   drift, funding gaps and replay errors, not for verdicts.
4. **Frontend phase 6: Macro (optional — ask the user first).**
   - The v0.8 `macro-server.js` covers FRED (DXY proxy, 10Y, the curve, Fed funds),
     metals.dev (gold and silver), alternative.me (Fear & Greed) and CoinGecko (BTC
     dominance).
   - If ported: fix its TTL bugs (M-05, M-06), bind it to 127.0.0.1 (M-12), and read the
     API keys from `.env`. Show it as context only, because no scenario reads it.
   - Consider skipping it: it adds keys and a server process for an input nothing uses.
5. **Housekeeping:** schedule `npm run paper` after each 4h close (needs the user's
   go-ahead), and fast-forward `master` to the feature branch when the user says so.
5. **Diagnostic to watch:** S1's forward signals are mostly EXPIRED, REJECTED or SKIPPED
   (limit entry plus one position per symbol). Before reading anything into its fill
   rate, compare it with the WF-S1 backtest's own rate.
6. **Off the book (optional research):** stricter statistics (block bootstrap,
   purged/embargoed CV, PBO) and Tier B data families. Anything new that deserves a
   forward test becomes a **new book** with its own ledger and start date. Never add it
   to `paper-v1`.

## Open questions / watch-outs

- `detectAbsorption` is too tight for 4h/1d (fires 0 there). It needs a
  timeframe-aware threshold decision, not a quiet retune (S1-VALIDATION §2).
- 1d is not calibratable (spec §9.2).
- Paper engine edge case (documented in `tools/paper/engine.js`): a limit order resting
  at the tail doesn't block later signals, which mirrors the backtest exactly. If it later
  fills, a later signal's status can change from provisional to SKIPPED. That's allowed
  because SKIPPED/PENDING/OPEN aren't final states.

---

## Log

### 2026-09-14 — commit Watchdog + frontend phase 5: the Predictive Engine
- **Committed** Watchdog, the stream fix and the docs (`d9f29a2`, `cdfbe86`; the user
  asked). The routine `npm run paper` recorded the 2026-09-14 12:00 bar: no new trades
  and no drift.
- **Built the Predictive Engine as the S2 compression watch:**
  - pure `compressionView(d)`, attached to every scan record
  - pure `createFlowBook`
  - a shared scan service
  - `openOrderFlowStream` on the measured routes (a Node probe placed aggTrade and
    forceOrder on `/market`, depth10 on `/public`)
  - `openSymbolStream` refactored onto the shared `openCombined` helper
- **Caught in review:** CVD 1m, 5m and 15m all showed the same value because the feed
  was only about 10 s old. The flow book now reports how far back its data reaches, and
  the screen flags any window that isn't full yet.
- **Verified:**
  - 162/162 tests plus the coverage assertion
  - a clean `vite build`
  - in the preview: 6 of 9 book pairs compressed on the 12:00 4h bar (BTC 8 bars, lean
    up, V4 5.28 ATR ✓); order flow LIVE with CVD, OBI and liquidations; TradeRecon
    reused 9 of 9 from the shared cache; Watchdog still LIVE after the refactor
  - the only console line was Chrome's "Ping received after close" when a Watchdog
    socket was torn down on navigation, which is harmless
- **Next:** Macro (optional, ask first), then housekeeping.

### 2026-09-13 (night) — commit TradeRecon + frontend phase 4: Watchdog; stream-routing fix
- **Committed** TradeRecon, the ledger runs and the docs as three commits (the user
  asked).
- **Built Watchdog:**
  - `src/ui/screens/watchdog.js` and its CSS, ported from v0.8.
  - `src/ui/watchdog/deep-scan.js` (the same seam as TradeRecon, but keeping `d` and
    the raw results) and `board.js` (pure: the board, focus, verdict, and a paper-reasons
    list).
  - `openSymbolStream` and `fetchSymbolSnapshot` in the adapter.
  - A router with parameters (`#/watchdog/SYM/tf`) and a shared universe cache.
- **Found and fixed a live-feed defect.** TradeRecon's stream route was silent, but the
  UI showed LIVE because liveness was judged on the handshake. Node probes mapped
  Binance's current routing (see Current state). The adapter now uses the `/market` and
  `/public` routes, judges liveness on data, and both screens fall back to REST.
- **Verified:**
  - 156/156 tests (5 board, 2 liveness)
  - a clean `vite build`
  - Node end to end: both streams go connecting → waiting → live, and every event type
    flows
  - in the preview: the Watchdog BTC and ETH boards are correct (ETH: S1 V4 fired, S6
    V3 fired), the ledger link shows "S1 LONG OPEN", the forming candle appears,
    TradeRecon's ◉ button opens Watchdog, and there are no console errors
- **Next:** phase 5, Predictive (see Next actions).

### 2026-09-13 (evening) — commits + frontend phase 3: TradeRecon
- **Committed** the paper book, panel phases 1+2 and the docs reset as three scoped
  commits on the new branch `feat/paper-book-and-panel` (the user asked). The harness
  rule was to branch off the default branch.
- **Built TradeRecon.**
  - `src/adapters/binance.js` gained `fetchUniverse`, `openMiniTickerStream`
    (reconnect plus stale watchdog) and `usedWeight`.
  - New: `src/adapters/queue.js`, `src/ui/recon/pips.js` (pure) and
    `src/ui/recon/scanner.js` (bar-keyed cache), plus the screen and its CSS.
- **Verified:** 149/149 tests (7 new), a clean `vite build`, and live in the preview:
  the universe loaded, the 9-major book scan took about 3 s, the scenario board
  expands, and there were no console errors. The browser can't read Binance's weight
  header (CORS), so the queue uses fixed pacing.
- **Next:** phase 4, Watchdog.

### 2026-09-13 (later) — frontend phases 1+2: skeleton + Paper Book
- **Surveyed the v0.8.2 panel.** It has the landing page, TradeRecon, Watchdog,
  Predictive, Macro and the Signal Log, and I served it locally to see it. Findings:
  - The look is good and carries over (the `panel.css` tokens were ported).
  - The plumbing was the failure: every critical audit finding was a seam, caused by
    three engine copies, a window bridge and a 130 KB `panel.js`.
  - Its conviction-score model contradicts the v0.9 findings.
  - The user approved the plan (plain ES modules, no framework).
- **Built:**
  - The Vite shell, and `src/ui` (router, store, html-escaping templates, UTC formatting,
    nav, landing page with the ported canvas, placeholders that carry each module's plan).
  - The Paper Book screen and its cumulative-R chart.
  - The engine seam, `src/live/evaluate.js` plus `htf-forming.js`: a mirror of
    `htf-align.js`, which is fingerprinted, so I left it untouched.
  - The browser adapter `src/adapters/binance.js` and `src/scenarios/registry.js`.
  - `src/config/intervals.js`, a single interval table that `tools/lib/binance.js`
    re-exports.
- **`paper-run.js`:** the ledger's `book` now carries its symbols, rule, window and
  sleeves, so the panel needs no Node imports. A run after the change kept the same
  frozen-source hash (`5332affbd42d`) and produced no drift.
- **Verified:**
  - live-vs-replay parity for all 8 scenarios
  - 142/142 tests
  - a clean `vite build`
  - the landing page and Paper Book checked visually in the preview, with no console errors
- **Next:** phase 3, TradeRecon (see Next actions).

### 2026-09-13 — handoff reset + forward paper-trading plumbing
- **Docs reset.**
  - The old handoff (research phase) was archived verbatim to `docs/archive/`.
  - `CLAUDE.md` was rewritten: it now says veto-only instead of score-then-gate, gives
    the paper phase, the full layout and the npm scripts, and adds **hard rule 5 (the
    paper book is pre-registered)**.
  - `AGENTS.md`: five rules, handoff hygiene, and an Opus 5 trailer.
  - `PAPER-TEST-PROTOCOL.md` got **Amendment 1**: the start date, S1 ungated, the WF
    configs verbatim, how the rule applies forward, integrity, and how to run.
- **Built** `tools/paper/{book,engine,ledger}.js` and `tools/paper-run.js` (`npm run paper`).
  - The engine is the backtest pointed forward: `replay`, `evaluate`, the geometry,
    `simulateTrade`, the freeFrom rule, the funding charge and `regimeAt` are all
    unchanged. The only new logic is honest tail labelling (PENDING / OPEN-marked).
  - Extracted `tools/lib/funding.js` (cache plus `fundingForTrade`). `funding-cost.js`,
    `fetch-funding.js` and the paper book now share it.
  - `paper-monitor.js` imports the one copy of the decision rule.
  - `test/paper.test.js` has 13 tests: tail states, blocking, limit resting vs expired,
    funding boundaries, merge immutability and drift, the decision rule, COLLECTING and
    RETIRE.
- **Verified:** parity with the WF backtests (S2 328/328, S1 1019/1019); 141/141 tests;
  golden identical.
- **First run wrote the ledger** (day 9). See Current state. No drift.
