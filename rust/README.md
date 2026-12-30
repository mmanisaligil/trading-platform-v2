# Trading Platform in Rust

The plan, with what each part owns: [docs/RUST-TAURI-PLAN.md](../docs/RUST-TAURI-PLAN.md). Built so far: phase 0 (workspace, number
library `jsnum`, checks) and phase 2 (the research lab). Every other part is an empty shell that already lists its libraries.

Run these from this folder:

```bash
cargo test                          # everything except the desktop window; about a minute, needs the market data
cargo clippy --all-targets          # the linter
cargo run -r -p cli -- replay T14   # a finished test again, with the test counts of that time; records nothing
cargo build -p app                  # the desktop window, from phase 1 on
```

## The lab

- **Lock nothing in Rust yet: the judge here is an older one.** This is the lab of commit `0b1165a`. Commit `f488772` has since changed the
  JavaScript judge (more resamples when a result lies near its mark, and a tie is no pass) and its leak check. Copy both first.
- **Four finished theories are here, to prove the move:** T14 (stocks), T19 (crypto), T18b (index) and T27 (Treasuries). They give
  every bet and every day that the JavaScript lab gives. Only the core, the readers and these four are ported.
- **`lab` without a command lists what it can do.** `lock`, `find` and `confirm` write to `lab/tests.jsonl`, for good. `replay` and
  `count` never do.
- **Never run the JavaScript and the Rust lab at once** when either may write. Rust locks the test list while it writes, JavaScript
  doesn't. A theory is run by the program that locked it. Rust refuses a JavaScript lock, but JavaScript doesn't notice a Rust one.
- **A lock covers every source, setting and library version of an engine,** and the program knows what it was built from. Changing
  `lab-core` between lock and result ends the test, so build the program first and lock then.
- **Sealed data is cut in `store`, which is the only part that opens market data.** There is no option to go past it.
- **The leak check also moves and removes dates.** That finds T27's fault, which the JavaScript check of that commit misses. T18b has the same fault,
  so both can be replayed here but not run as new tests. The check also covers the end of the period and the rule a theory is
  compared with. **It has a limit:** a rule that only bets up or down and knows one day too much is caught at each of the four cuts about half
  the time. If it peeks all the time that is enough, but if it peeks only near the end of the period it can get through.
- **T14's second period stays closed,** in both languages. It failed the first one, and a look would use the second one up.
- **Market data** comes from the nearest `data/` folder above, or from `VIVIENNE_DATA_DIR`. It is only read. Without it the checks fail
  instead of being skipped. One check also needs `results/lab/` of the main checkout.

## Comparing with JavaScript

Node 22.14.0 is the reference. The scripts in `oracle/` save what the JavaScript answers in `crates/*/tests/*.json`, and the Rust tests
compare with it. **Never edit a saved answer.** A test fails when the JavaScript behind one has changed: run its script again, then
the Rust tests. Under the changed judge the four old theories no longer run in JavaScript, so their scripts need the lab of `0b1165a`.

| Script | Saves |
|---|---|
| `jsnum.mjs` | The number functions, a million values each |
| `core.mjs` | Judge, account and learning models on made-up data |
| `known.mjs` | The published results that `lab/proof.js` reproduces |
| `histories.mjs` | Made-up test histories: what the test list accepts and refuses |
| `macro.mjs` | New York time, trading days, macro series and US sessions |
| `lab.mjs T14 T18b T19 T27` | Every bet and day of the four theories. T14 takes a few minutes, the others 15 seconds together |
| `calendar.mjs` | The researchers' check of T27 with the corrected calendar |

`--check` compares without saving. `--dump` (for `jsnum` and `lab`) writes the full lists to `oracle/out/`, outside git, where a failing
test finds the first difference.

## House rules

- **Who may use whom** is a table in `checks/src/lib.rs`. A new dependency has to be added there too.
- **The compiler version** is written in `Cargo.toml` and checked by a test. A `rust-toolchain.toml` would make rustup install a
  second copy.
- **`Cargo.lock` fixes every library.** Update it in one session at a time, and never while a Rust test is locked.
- Builds use four jobs (`.cargo/config.toml`) and the lab eight threads, so other work on this PC keeps some processor time.
