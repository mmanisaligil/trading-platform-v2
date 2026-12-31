# Trading Platform in Rust

The plan, with what each part owns: [docs/RUST-TAURI-PLAN.md](../docs/RUST-TAURI-PLAN.md). Built so far: phase 0 (workspace, number
library `jsnum`, checks), phase 1 (the desktop program, [app/README.md](app/README.md)) and phase 2 (the research lab). Every other part is an empty shell that already lists its libraries.

Run these from this folder:

```bash
cargo test                          # everything except the desktop window; about four minutes on four processors, needs the market data
cargo clippy --all-targets          # the linter
cargo run -r -p cli -- replay T14   # a finished test again, with the test counts of that time; records nothing
cargo build -p app                  # the desktop window, from phase 1 on
```

## The lab

- **New theories are judged as in the JavaScript lab of `af2ed2a`:** up to 1.6 million resamples when a result lies near its mark, and a tie is
  no pass. **Lock nothing in Rust before the user agrees to move,** and check first that `lab/core` hasn't changed since: `cargo test` tells.
- **T1 to T27 keep the judge of their time** (`Judge::UntilT27`). It is more lenient near a mark, so the test list refuses to lock a new test with it.
- **Five finished theories are here, to prove the move:** T14 (stocks), T18b (index), T19 (crypto) and T27 (Treasuries) with the first judge, T29
  (crypto) with today's. They give every bet and every day that the JavaScript lab gives, T29 also every fill. Only the core, the readers and
  these five are ported.
- **`lab` without a command lists what it can do.** `lock`, `find` and `confirm` write to `lab/tests.jsonl`, for good. `replay` and
  `count` never do.
- **Never run the JavaScript and the Rust lab at once** when either may write. Rust locks the test list while it writes, JavaScript
  doesn't. A theory is run by the program that locked it. Rust refuses a JavaScript lock, but JavaScript doesn't notice a Rust one.
- **A lock covers every source, setting and library version of an engine,** and the program knows what it was built from. Changing
  `lab-core` between lock and result ends the test, so build the program first and lock then.
- **Sealed data is cut in `store`, which is the only part that opens market data.** There is no option to go past it.
- **The leak check finds what the JavaScript one finds, leak for leak,** with the same cuts, moments and changed prices. It also checks four things that
  JavaScript doesn't: the last decision of the period, the rule a theory is compared with, other dates in the two big price tables, and the
  decision moments of every theory. JavaScript accepts a reason in words for those (`datesKnown`). Here `moments(world)` is always
  compared, so there is nothing to declare.
- **The leak check has a limit:** a rule that only bets up or down and knows one day too much is caught at each cut about half the time. If it peeks all
  the time that is enough, but if it peeks only near the end of the period it can get through.
- **T14's second period stays closed,** in both languages. It failed the first one, and a look would use the second one up. The same goes for T30,
  which isn't ported.
- **Market data** comes from the nearest `data/` folder above, or from `VIVIENNE_DATA_DIR`. It is only read. Without it the checks fail
  instead of being skipped. One check also needs `results/lab/` of the main checkout.

## Comparing with JavaScript

Node 22.14.0 is the reference. The scripts in `oracle/` save what the JavaScript answers in `crates/*/tests/*.json`, and the Rust tests
compare with it. **Never edit a saved answer.** A test fails when the JavaScript behind one has changed: run its script again, then
the Rust tests. **After every new lock run `histories.mjs`,** because the marks depend on the number of locks. The four theories of the first judge don't run under today's `lab/core`, so `then.mjs` gives them the one of `0b1165a` out of Git.

| Script | Saves |
|---|---|
| `jsnum.mjs` | The number functions, a million values each |
| `core.mjs` | Judge, leak check, account and learning models on made-up data, and T27's real days under today's judge |
| `known.mjs` | The published results that `lab/proof.js` reproduces |
| `histories.mjs` | Made-up test histories: what the test list accepts and refuses |
| `macro.mjs` | New York time, trading days, macro series and US sessions |
| `lab.mjs T14 T18b T19 T27 T29` | Every bet and day of the five theories, and T29's fills. T14 takes a few minutes, the others 45 seconds together |
| `futures.mjs` | Fingerprints of the two big price tables after the leak check has changed them |
| `calendar.mjs` | The researchers' check of T27 with the corrected calendar |
| `stocks.mjs` | What the three stock screens say to 281 made-up questions: missing, late and garbled answers, early closes, clock changes |

`stocks-many.mjs 4000` asks both sides thousands more of these and saves nothing. `npm run trial` does the same with live data
(`tools/stock-trial.js`). Run `stocks.mjs` again after changing one of the 13 JavaScript files it names.

`--check` compares without saving. `--dump` (for `jsnum` and `lab`) writes the full lists to `oracle/out/`, outside git, where a failing
test finds the first difference.

## House rules

- **Who may use whom** is a table in `checks/src/lib.rs`. A new dependency has to be added there too.
- **The compiler version** is written in `Cargo.toml` and checked by a test. A `rust-toolchain.toml` would make rustup install a
  second copy.
- **`Cargo.lock` fixes every library.** Update it in one session at a time, and never while a Rust test is locked.
- Builds use four jobs (`.cargo/config.toml`) and the lab eight threads, so other work on this PC keeps some processor time.
