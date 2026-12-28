# Roadmap

The one current list of planned work and open questions. Updated 2026-12-28. Live state is in
[AGENT-HANDOFF.md](../AGENT-HANDOFF.md); what is already decided is in [DECISIONS.md](DECISIONS.md).
An item here is a plan, not a decision.

## 1. Hygiene audit fixes (now)

Findings from [HYGIENE-AUDIT-2026-12-28](HYGIENE-AUDIT-2026-12-28.md). The branches are unmerged. The split by session
is read from session titles and work in progress; findings 6 and 12 are assumed. Check each finding again after
merging before closing it.

| Finding | State |
|---|---|
| 1 `.env` leak, 6 Node version, 16 linter | In progress on `claude/fix-toolchain-60b552` |
| 10 copied helpers, 11 dead code | In progress on `claude/engine-tools-cleanup-0ae3fd` |
| 9 untested screens | In progress on `claude/missing-tests-623cdd` |
| 3 setups below minimum risk, 12 styling leftovers | In progress on `claude/frontend-rework-648864` |
| 5 agent rules, 8 records, 13 undocumented tools | Done on `claude/project-records-c48bd1` |
| 4 paper book behind | Closed: the book is current and runs daily |
| 2 uncommitted work, no remote | Committed. **Still open:** no remote or second-disk backup |
| 7 Claude memory contradicts the repo | Open, no session seen working on it |
| 14 disk clutter | Open, no session seen working on it |
| 15 key files in several places | Open. Only the user can move them |

After that, fast-forward `master` when the user says so. It is 17 commits behind `de4ac3d`.

## 2. Crypto: forward paper test (running)

- **Commit the ledger regularly**, when the user asks. The daily task updates `paper/` but doesn't commit, and the
  ledger's git history is the evidence that results were recorded under the rules.
- **Review `paper/REPORT.md` monthly** for drift, funding gaps and replay errors, not for verdicts.
- **First decision point: 2027-03-03**, and only for a sleeve with at least 20 closed trades.
- **Settle the GO threshold before then.** The protocol says GO from the reference up; the code says GO from half the
  reference up. This needs the user's ruling and, if anything changes, a dated amendment.
- **Check S1's fill rate** against its walk-forward backtest before reading anything into it. Most S1 signals end as
  expired, rejected or skipped.

## 3. Stocks: P2 strategy research (next)

The plan is in [STOCKS-PLAN](STOCKS-PLAN.md).

1. **Write the pre-registration spec first.** Candidates: E1 opening-range breakout, E2 relative-strength pullback,
   E3 gap continuation. All two-sided, veto plus geometry, with the 50/50 and break-even exit.
2. **Fetch the data:** SIP 5-minute bars for the 60 tickers, 2016–2026. That is about 480,000 bars per ticker with
   extended hours, so consider regular hours plus pre-market only, or a compact format.
3. **Test:** a random-entry null with the same geometry and universe, buy-and-hold, walk-forward, the deflated Sharpe
   counting every trial (crypto included), and the 5-slot account.
4. **Then** Stock Watchdog, the forward book `paper-eq-v1` (P4), and the user's decision on real money (P5).

Before the backtest:

- **Funding veto:** decide whether crypto-linked names (BNC, MSTR, CRCL, COIN, BMNR, HOOD) need one.
- **Slippage:** measure the live spread over a few regular sessions.
- **Fees:** confirm the account's real rate on TradFi contracts. The ticket assumes 0.05% taker.

## 4. Open questions

- **`detectAbsorption`** never fires on 4h or 1d. It needs a designed threshold decision, not a retune
  ([ENGINE-FIXES-v09](ENGINE-FIXES-v09.md)).
- **1d** can't be calibrated on the crypto sample ([S1-VALIDATION](S1-VALIDATION.md), section 5).
- **Stock universe bias:** today's popular names applied to ten years of history. Recent listings have little history.
- **Live price source for stocks:** the IEX last price is one exchange. In regular hours the perp follows the tape
  closely, so live signals may read Binance bars instead.
- **Binance drops the occasional connection.** Long-running tools need retries.

## 5. Optional

- **Macro module:** ask the user first. No scenario reads it, and it adds keys and a server. The plan is in
  `src/ui/modules.js`.
- **Stricter statistics:** block bootstrap, purged cross-validation, equity-curve deflated Sharpe
  ([STAT-HARDENING-FINDINGS](STAT-HARDENING-FINDINGS.md)).
- **Parked scenarios:** each findings doc ends with what could change its result. Anything worth a forward test becomes
  a new book, never an addition to `paper-v1`.
