# Codebase hygiene and housekeeping audit

**Date:** 2026-12-28
**Scope:** everything git tracks or would track in `strategy-selector/`, plus the folders around it
(`../legacy`, `../docs`, `../keys` by name only), the caches, dependencies, git state, and Claude memory.
**Method:** import/export graph scan, coverage run, `npm audit`, live requests to the dev server, and a manual check of
every lead. Leads that turned out false were dropped.
**Not covered:** trading logic, statistics and UI design. No key file was opened.
**Status:** report only. Nothing below has been fixed.

## Verdict

The code itself is in good order. The risks are around it: one key leak through the dev server, and ten weeks of work
that exist only as uncommitted files on one disk.

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | The dev server hands out `.env` | Upgrade Vite |
| 2 | High | Work since 2026-09-14 is uncommitted, and the repo has no remote | Commit, then add a backup |
| 3 | Medium | The panel doesn't flag setups the simulator refuses | Show the minimum-risk rule in the UI |
| 4 | Medium | The paper book was last run on 2026-11-12 | Schedule `npm run paper` |
| 5 | Medium | `AGENTS.md` asks for commit trailers the user has banned | Delete two lines |
| 6 | Medium | `package.json` accepts Node versions the tests can't run on | Raise `engines` |
| 7 | Medium | Claude memory contradicts the repo | Correct the stale notes |
| 8 | Medium | Required project records are missing | Create them |
| 9 | Medium | The largest screens have no tests | Test the logic, not the markup |
| 10 | Low | Copied helpers | Share them, except in frozen files |
| 11 | Low | Dead code | Remove what isn't frozen |
| 12 | Low | Styling leftovers | Remove, or move to tokens |
| 13 | Low | Tools and scripts missing from the docs | List them |
| 14 | Low | Disk clutter | Delete what can be rebuilt |
| 15 | Low | Key files in several places | Keep one copy of each |
| 16 | Low | No linter or formatter | Add one |

## High

### 1. The dev server hands out `.env`

`.env` holds the Alpaca keys. Vite 5.4.21 refuses `/.env`, but on Windows an alternate-stream spelling of the same path
gets past the check.

| Request to `npm run dev` | Result |
|---|---|
| `/.env` | 403 |
| `/.env::$DATA` | **200, 196 bytes, the exact size of `.env`** |
| `/.git/config`, `/.git/HEAD` | 200 |
| the same trick on `../keys/alpaca-keys.txt` | 403, because it is outside the repo |

- **Exposure:** limited. The server listens on 127.0.0.1 only, a foreign `Host` gets 403, and a foreign `Origin` gets no
  CORS header, so an ordinary website can't read the reply. Any program on this PC can, while the panel is running.
- **It breaks the project's own rule** that keys never reach the browser.
- **Fix:** `npm audit` lists Vite up to 6.4.5 as affected, so 6.4.6 is the smallest step out of the range. Version 8.4.6
  is the latest and needs Node 20.19+ or 22.12+ (this PC has 22.14). Current Vite source rejects any path containing a
  colon. Neither version has been tried here.
- **After the upgrade:** repeat the requests above, and add them as a test.
- The same `npm audit` run reports `esbuild` (moderate) and `source-map-js` (high). Both arrive through Vite, and neither
  ships in the built panel.

### 2. Uncommitted work, no remote

The last commit is from 2026-09-14. Since then 16 files have changed and 20 paths are new: the whole stock track, two
paper runs, today's rename, this report and its bug-ledger entry. There is no remote, so git protects none of it, and both copies sit on the same disk.

**Fix:** make the commits listed in `AGENT-HANDOFF.md`, then add a private remote or a backup on another drive.

## Medium

### 3. The panel doesn't flag setups the simulator refuses

The simulator refuses an entry closer to its stop than 0.30 ATR (`tools/harness/simulator.js:130`), so the paper book
never fills one. The scenario files describe that floor as their own, but each `MIN_RISK_ATR` constant is declared and
never read: eight copies in `src/scenarios/s*-geometry.js`. The panel doesn't check `riskAtr` either.

A setup could therefore look tradeable on screen while the paper book turns it down. This is read from the code, not
reproduced on screen. `paper/ledger.json` mentions the refusal 19 times.

**Fix:** have the panel mark such setups as "below the minimum risk". Leave the S1 and S2 geometry files alone: they are
frozen for `paper-v1`.

### 4. The paper book is 46 days behind

The last run was 2026-11-12 (day 69 of 180). A gap does no damage, because each run recomputes from the start, but the
status shown in the panel is old. The handoff still quoted 2026-10-11 until today.

**Fix:** schedule `npm run paper`. It has been waiting for the user's go-ahead since September.

### 5. Commit trailer rule conflicts with the user's

`AGENTS.md`, "Attribution", asks for a `Co-Authored-By` trailer and a "Generated with Claude Code" line. The user's
global instructions forbid both. An agent that follows the repo file breaks the user's rule.

**Fix:** delete those two lines. Leave the existing history as it is.

### 6. Declared Node version is too low

`package.json` says `node >=18`, but `npm test` passes a glob to `node --test`, which older Node versions don't expand
(support arrived in Node 21, from memory and not checked against the release notes). Tested only on 22.14.

**Fix:** set `engines` to match the Vite version chosen in finding 1.

### 7. Claude memory contradicts the repo

- `project-strategy-selector.md` and `MEMORY.md` say seven scenarios are built and that walk-forward testing comes next.
  Ten are built, and walk-forward is finished.
- `frontend-v09.md` says the Predictive Engine is uncommitted. It was committed on 2026-09-14.

Naming and paths were corrected today. These claims were not.

### 8. Missing project records

The work-root rules ask each project for `docs/DECISIONS.md`, `docs/CHRONICLE.md` and a single roadmap file. None exist.
Decisions are spread over `CLAUDE.md`, the handoff, `docs/S1-SCORING-DECISION.md`, `docs/S3-SCORING-DECISION.md` and
`docs/STOCKS-PLAN.md`. There is also no README.

### 9. Untested screens

176 of 176 tests pass, with 84% line coverage of the files the tests load. No test loads `watchdog.js` (451 lines),
`traderecon.js` (436), `predictive.js` (388), `paper-book.js` (322), `scan-service.js`, `deep-scan.js`, `nav.js`,
`main.js`, `tools/harness/positioning.js` or `tools/harness/run-veto-scenario.js`. `order-ticket.js`, which turns a plan
into order quantities, is at 20%, though the sizing maths behind it is at 100%.

**Fix:** start with `scan-service.js`, `deep-scan.js` and the order ticket.

## Low

### 10. Copied helpers

- `arg()` command-line parsing: 20 tools, in 4 variants.
- `loadPrefs` / `savePrefs`: 5 screens.
- `spearman`, `mean`: 4 tools. `gateLiftCI`: 3 tools.
- `getJSON`: 4 copies. Two run in the browser and two in Node, so they can't all merge.

`tools/lib/funding.js` is frozen, so its own copy of `sleep` has to stay.

### 11. Dead code

| Safe to remove | Frozen until `paper-v1` ends |
|---|---|
| `fetchClock`, `fetchBars` in `src/adapters/alpaca.js` | `calcFibLevels` in `src/core/math.js` |
| `tickers`, `perpFor` in `src/stocks/universe.js` | `pickSL` in `src/core/detectors.js` |
| `evaluateLatest` in `src/live/evaluate.js` | `CIRCUIT_BREAKER` in `src/config/tfc.js` |
| `byCode` in `src/scenarios/registry.js` | `MIN_RISK_ATR` in the S1 and S2 geometry files |
| `MIN_RISK_ATR` in the S3 to S7 and S10 geometry files | |

Unused imports: `ago` (`predictive.js`), `STATUS` (`traderecon.js`), `bootstrapCI` (`decide-s1-score.js`), and
`Sn_PARAMS` in the S3, S4, S5, S7 and S10 tests.

`universe.js` is marked as a frozen research list. Removing two unused helpers doesn't change the list, but say so in the
commit.

### 12. Styling leftovers

- `.nav-breadcrumb` and the variables `--watch`, `--accent` and `--accent2` are unused.
- 63 raw colours sit outside `tokens.css`, most in `watchdog.css` (20) and `paper.css` (16).
- Fonts load from Google on every start, so an offline panel falls back to system fonts.

### 13. Undocumented tools and scripts

- `npm run build`, `preview` and `divergence` aren't in the `CLAUDE.md` command list.
- `analyze-ranking.js`, `golden-coverage.js`, `measure-divergence.js` and `rolling-carry.js` aren't mentioned there.
- `docs/H-01-CALIBRATION-LOOP.md` isn't linked from anywhere.
- `src/config/tfc.js` cites the S1 spec, which now lives in `../docs/`, outside git.

### 14. Disk clutter

| Where | Size | Note |
|---|---|---|
| `data/` | 851 MB | Cache, can be rebuilt. Keep: a full re-download is slow |
| `results/` | 108 MB | 72 old backtest outputs. Findings are already in `docs/` |
| `../legacy/v0.8` | 6 MB | Two `node_modules` folders and two identical copies of `engine.js` |
| `C:\M\Agentic Tools\02 Trading Panels` | 1,044 MB | The original v0.9, and `archived` (v0.6, v0.7 and older) |

### 15. Where the secrets are

Six files hold keys, or probably do. None were opened.

- `../keys/`: four files. The user asked for them to be moved here. The work-root rule keeps secrets in the private
  folder instead, and only the user can move them there.
- `../legacy/v0.8/.env`
- `C:\M\Agentic Tools\02 Trading Panels\archived\binance-api-readonly.txt`, the same size as the one in `../keys`

The live `.env` is in the repo folder, git-ignored, as the rules allow. The original v0.9 in `C:\M` holds a second copy.

### 16. No linter or formatter

There is no lint, format or CI setup. A linter would have caught the unused imports in finding 11.

## Clean

- No missing imports, circular imports, empty files, leftover TODOs or debug logging in the panel.
- Line endings are consistent, and the golden baselines are protected.
- No key-shaped strings in the files git would track, and no secret file names anywhere in history.
- No broken file references in the current docs.
- The Alpaca proxy accepts GET only, on a short list of paths, and a test pins that.
- The paper book's fingerprint, `5332affbd42d`, is the same before and after today's move.

## Suggested order

1. Commit the work and add a backup (2).
2. Upgrade Vite and retest the leak (1, 6).
3. Correct the agent rules, memory and docs (5, 7, 8, 13).
4. Mark below-minimum setups in the panel (3).
5. Remove dead code and copied helpers (10, 11, 12), then add the missing tests (9).
