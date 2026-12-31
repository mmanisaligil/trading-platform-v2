# AGENT-HANDOFF — Trading Platform (Strategy Selector engine v0.9)

Living handoff between agent sessions. **Read this at the start of a session;
update it at the end.** Newest log entry first. See `AGENTS.md` for the protocol.
(Project = **Trading Platform**; engine = **Strategy Selector**; **V.I.V.I.E.N.N.E.** = the
AI analyst entity.)

Archived logs:
- research phase (2026-08-31 → 09-03): `docs/archive/AGENT-HANDOFF-2026-08-31_to_2026-09-03.md`
- paper book + panel phase (2026-09-13 → 09-14): `docs/archive/AGENT-HANDOFF-2026-09-13_to_2026-09-14.md`
- stock track, lab, Rust and the map (2026-10-11 → 2027-01-01): `docs/archive/AGENT-HANDOFF-2026-10-11_to_2027-01-01.md`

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

### Where things stand, 2027-01-01
- **There is no method for real money.** 35 locked lab tests and the 88 questions of the map found none. The map's nine real effects are all timing within a
  minute, at most 0.1 bp against costs of 10.5 to 24 bp. `docs/LAB-FINDINGS.md`, `docs/research/map/GATE-2.md`.
- **RESEARCH IS PAUSED (user, 2027-01-01):** wait some months for the recorder's data. No new tests, studies or downloads until then, and none of the unfinished
  descriptions (5 of 46 written).
- **What runs:** the recorder, and the stock comparison of Rust against JavaScript.

### Git
- Work happens on **`feat/lab`**. Everything is merged into it; all other branches are kept as they were.
- The remote `origin` is a **public** repository: nothing personal or secret may be committed. **Push only when the user says so.** The user wants
  the next push after Node is removed. `master` is far behind; fast-forward it only when asked.

### The recorder
- Runs since 2026-12-31 13:14 UTC as a background task of the coordinating session, from `data/recorder-program/`, into `data/recorded/`. It ends with a
  restart of the PC or the app. Look at it on the Research screen or with `data/recorder-program/recorder.exe status --into data/recorded`. How to start it: the top of
  `rust/crates/recorder/src/lib.rs`.
- The user saw the Windows task and decided against it. Don't ask again. After a restart, start the recorder by hand when the user asks.
- About 1 GB a day. It stops by itself below 50 GB free.

### Stock comparison, then Node goes
- 1 of 5 US sessions done (2026-12-31, 80 checks, no difference). `npm run trial` runs on 4, 5, 6 and 7 January 2027, from 13:45 UTC.
- **Until it is over, don't change** `src/stocks`, `src/adapters`, `src/ui/stocks`, `rust/oracle`, `rust/crates/stocks-live`, `tools/stock-trial.js` or `node_modules`.
- If all five sessions agree, Node is removed step by step as `docs/NODE-LEFT.md` says. Report to the user, then push when told.

### Things that bite
- **The map is frozen** (`map/register.json`). Its answers carry a fingerprint of `rust/Cargo.toml`, `rust/Cargo.lock`, `rust/.cargo/config.toml` and most crates
  (`rust/crates/map/build.rs` lists the exceptions). Don't touch those for a tidy-up. After every new answer run `cargo run --release -p map-core --example screen`,
  which writes `map/results.json` for the Research screen.
- **Locked lab tests** hash their files too: don't edit `lab/core`, `lab/macro`, `tools/lib/significance.js`, `lab-core`, `jsnum`, `store`, `us-session` or `macro-data` without a reason.
  Lock tests only in the main checkout, never on a branch.
- **Sealed years:** stocks from 2025-01-01, crypto from 2026-09-04. Loaders stop there; never work around it. `data/macro/DGS10.json` reaches into them, so cut every side calculation.
- **SEC data** (`data/sec/`): every request goes through `lab/stocks/sec-web.js`. Its contact address stays in `.env` and goes to sec.gov only.
- **Macro screen:** background only, no scenario may read it. The source names and FRED's notice must stay visible, because their terms ask for it. Bitcoin dominance has no free history.
- **The finished app allows one copy at a time.** A second start brings the user's window to the front, so don't start it for a check while theirs is open.
- **Perp klines of stock contracts are not split-adjusted.** Venue facts and spreads: `docs/EQUITY-DIAGNOSTICS.md`.
- `../keys/` is off limits. `../legacy/` is needed by `golden:verify`; don't rename or delete it.

### Open for the user, no hurry
- Real Binance fees of the user's account, where the recorder should live, the 10%/25% limits, archiving `equity:p2` and `fetch-offers`.
- The key files are in more than one place (finding 15 of the 2026-12-28 audit).

## Next actions and open questions

In **`docs/ROADMAP.md`**, the only place they are kept.

---

## Log

### 2027-01-01: hygiene and housekeeping
- **Documents:** this file started fresh; the old one is in `docs/archive/` word for word. The rebuild plan, the December audit, H-01 and the S8 to S10 design moved there too. `README.md` and
  `CLAUDE.md` describe today's state. New: `docs/README.md`, an index of the documents.
- **Code:** removed the unused `CIRCUIT_BREAKER` and an unused style. `anyTradeable` in `src/stocks/verdicts.js` is unused too, but stays until the stock comparison is over.
- **Disk (approved by the user):** the 17 merged worktrees, `rust/target/debug` and old test folders are deleted, their branches kept. `.env` and an older copy,
  `.env.old-copy-2026-12-28` (the user wants to keep it), can only be read by the user's own account, administrators and Windows. Codex's sandbox account can't read them any more.
