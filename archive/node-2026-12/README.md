# JavaScript that nothing uses any more

Moved here on 2026-12-31, approved by the user. Every file keeps its old path inside this folder. `docs/NODE-LEFT.md` lists what still needs Node and why.

- **What it is:** the programs of the ended paper book `paper-v1`, the backtests S1 to S10 with their helpers, finished studies, one-off downloads of failed ideas, and the tests that belonged to them.
- **It is a record and doesn't run from here:** the files still import others by their old places. To run one, check out commit `f62ea59`, the last with everything in place. Never run the paper programs against `paper/ledger.json`.
- **The paper book's record didn't move:** `paper/ledger.json` and `paper/REPORT.md`.
- `test/tools-lib.test.js` is a copy of the whole old test. Its first half still lives in `test/`.
- **Kept in place on purpose,** because the user decides each separately: the stock test `tools/equity-p2.js` with `tools/harness/equity.js`, and `lab/stocks/fetch-offers.js` for the buybacks.
- ESLint and `rust/checks/uses.mjs` skip this folder.
