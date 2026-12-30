# Roadmap

The one current list of planned work and open questions. Updated 2026-12-28. Live state is in
[AGENT-HANDOFF.md](../AGENT-HANDOFF.md); what is already decided is in [DECISIONS.md](DECISIONS.md).
An item here is a plan, not a decision.

**Approved 2026-12-29:** [REBUILD-PLAN](REBUILD-PLAN.md), a new research core with separate stock and crypto engines and macro
data. It leads the work and wins over sections 3 and 4 below. The AI layer (its section 8) was approved the same night.

**State of that plan (2026-12-30):** the core and both engines are built in `lab/` on branch `feat/lab`. All 31 tests, with
their results, are in [LAB-FINDINGS](LAB-FINDINGS.md). **None is proven. The nearest is T27, ten-year Treasuries over the last
three trading days of the month:** it passed both periods as locked, and after a calendar fault was corrected it only ties with the last
mark. Waiting for the user:

- **The sealed data for T27** (2025 and 2026, 24 months). It opens once. Two years are too short to prove or disprove a gain of
  this size, so the advice is to follow it on paper from January 2027 first and open the sealed years when a decision is due.
- **Two repairs to the judge, before any new kind of test relies on it:** the leak check should also change dates (it missed the calendar
  fault in T27), and the number of resamples should rise when a result lies close to its mark. Both touch `lab/core`, so they change the
  hash of every lock; do them between rounds.
- **Holding overnight, and an ordinary broker.** T27 holds a bond fund for three nights a month. The 2026-10-11 decision is
  intraday only, on Binance contracts. Which funds the user's broker offers is unchecked.
- **Buybacks with priority for fewer than 100 shares:** worth following by hand? The
  [record](research/2026-12-30-lab/SMALL-HOLDER-OFFERS.md) shows about seven a year. It can't be proven, and one withdrawn offer cost 47%.

## 1. Hygiene audit fixes (now)

Findings from [HYGIENE-AUDIT-2026-12-28](HYGIENE-AUDIT-2026-12-28.md). Four of the five branches are merged into
`feat/stock-trading`.

| Finding | State |
|---|---|
| 1 `.env` leak, 6 Node version, 16 linter | Merged. The leak is closed (Vite 8.4.6), checked on the merged code. Lint is down to two unused names, both in files the frontend branch rewrites |
| 10 copied helpers, 11 dead code | Merged |
| 9 untested screens | Merged. The tests found eight problems, see below |
| 3 setups below minimum risk, 12 styling leftovers | On `claude/frontend-rework-648864`, **not merged**, finished 2026-12-28 (last commit `b204793`). The user approved the TradeRecon rework; the other screens follow its pattern and are unseen |
| 5 agent rules, 8 records, 13 undocumented tools | Merged |
| 4 paper book behind | Closed: the book is current and runs daily |
| 2 uncommitted work, no remote | Committed. **Still open:** no remote or second-disk backup |
| 7 Claude memory contradicts the repo | Open, no session seen working on it |
| 14 disk clutter | Open, no session seen working on it |
| 15 key files in several places | Open. Only the user can move them |

After that, fast-forward `master` when the user says so. It is well behind.

**Problems the new tests found.** All eight are fixed.

**To merge the frontend branch:** take the branch's `order-ticket.js` whole (both sides
fixed the same faults, and the branch took over this side's extra cases), and apply `order-flow-stub.patch`. The patch, the
frontend session's `HANDOFF.md` and its before/after pictures are in
`%LOCALAPPDATA%\Claude-Data\claude_pzs8sxrjxfjjc\side-session-notes\local_79b4ff7a-fbf0-4349-8d7a-da556cf04af1\frontend-rework\`.

Tried on 2026-12-28 in a throwaway copy with everything in the main checkout, Stock Watchdog included: `order-ticket.js`
is the only conflict, 319 tests pass, 2 skip for missing data, lint and build are clean. Not looked at in a browser. Two
notes in Stock Recon still say "until P2"; the branch removes that column.

**Open, found by the frontend session:** the panel still shows some S1 setups as signals although the paper book refuses
them for too little reward (159 in the ledger).

## 2. Crypto: forward paper test (running)

- **Commit the ledger regularly**, when the user asks. The daily task updates `paper/` but doesn't commit, and the
  ledger's git history is the evidence that results were recorded under the rules.
- **Review `paper/REPORT.md` monthly** for drift, funding gaps and replay errors, not for verdicts.
- **First decision point: 2027-03-03**, and only for a sleeve with at least 20 closed trades.
- **Settle the GO threshold before then.** The protocol says GO from the reference up; the code says GO from half the
  reference up. This needs the user's ruling and, if anything changes, a dated amendment.
- **S1's fill rate matches its backtest** (checked 2026-12-28). Of the limit orders that could rest, 28 of 53 filled
  (53%), against 1,034 of 1,933 (53%) in the walk-forward run. The high share of expired, rejected and skipped signals
  is normal for S1: 95% on paper, 93% in the backtest. *Corrected 2026-12-29:* both counts include orders the risk rule
  refuses; without them the backtest filled 67%.
- **S1's backtest mean of +0.073R is too high.** The simulator uses later fills to decide which orders were free. With one
  real order at a time it is +0.041R or +0.033R. None of the 28 closed paper trades is affected. The code is frozen, so a
  fix belongs in a new book ([master report](research/2026-12-29/MASTER-REPORT.md)).

## 3. Stocks: no strategy yet

**P2 is done: none of the three candidates passed** ([STOCKS-P2-FINDINGS](STOCKS-P2-FINDINGS.md)). Stock Watchdog is built
and shows each setup with its failed verdict. The plan is in [STOCKS-PLAN](STOCKS-PLAN.md).

- **The forward book `paper-eq-v1` (P4) and real money (P5) are blocked** until a candidate passes.
- **Six new ideas were researched on 2026-12-29**, three for stocks and three for crypto. The report recommended dropping
  the stock ones; the user kept the stock track. Nothing is registered
  ([master report](research/2026-12-29/MASTER-REPORT.md)).
- **The next idea is the user's choice.** E3 (gap continuation) is the only lead: it beats random entries by 0.075R a
  trade and pays 0.099R in costs. A cheaper entry would need its own registration, and counts as new trials. The
  holdout from 2025 on is still closed.

Still open, for any next test:

- **Funding veto:** decide whether crypto-linked names (BNC, MSTR, CRCL, COIN, BMNR, HOOD) need one.
- **Slippage:** the spread was measured on one afternoon (median half-spread 0.9 bp). Sample the open and more sessions
  with `npm run equity:spread`.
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
- **Parked scenarios:** each findings doc ends with what could change its result. Anything worth a forward test becomes
  a new book, never an addition to `paper-v1`.
