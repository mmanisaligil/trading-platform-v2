# Trading Platform in Rust

The plan, with what each part owns: [docs/RUST-TAURI-PLAN.md](../docs/RUST-TAURI-PLAN.md). Built so far: phase 0 (workspace, number
library `jsnum`, checks), phase 1 (the desktop program, [app/README.md](app/README.md)), phase 2 (the research lab), phase 3 (downloads and every lab
command) and the base of a paper book. Parts that aren't built yet are empty shells that already list their libraries. What still needs Node: [docs/NODE-LEFT.md](../docs/NODE-LEFT.md).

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
- **`lab` without a command lists what it can do.** `lock`, `find`, `confirm`, `note` and `void` write to `lab/tests.jsonl`, for good. `replay`,
  `count`, `list` and `fetch` never do.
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

## The map's table

- **`costs`** is the one place that knows fees and spreads, by venue, contract, date and kind of order. Funding isn't in it.
- **`outcomes`** says what came after a moment: return, best and worst point, target before stop, fills. What a bar can't tell counts against us.
- **`facts`** is the table of what was known about each coin at each full hour of 2020 to 2023: [TABLE.md](../docs/research/map/TABLE.md). Until its
  readers move to `store`, `facts/src/disk.rs` opens the hourly files itself and stops at the end of 2023.
- `cargo run --locked -p facts --example table` renews the lists in TABLE.md, KINDS.md and `facts/src/full_years.rs` after a download, in about
  three minutes. Commit all three together.

## The map: judge and questions

`cargo run -p map -- check | count | freeze | ask | list | page | void | describe` works with `map/register.json`. How it judges and how far that can be trusted: [JUDGE.md](../docs/research/map/JUDGE.md);
the order of work: [MAP-DESIGN.md](../docs/MAP-DESIGN.md). The studies are in `map-crypto` and `map-stocks`. `cargo run -r -p map-stocks -- H1` writes the comparison of all exchanges with IEX, `lab fetch iex` gets its bars.

## The recorder

`recorder` writes down liquidations, best prices, depth and IEX prices, which nobody archives. How to start, look at and stop it: the top of `crates/recorder/src/lib.rs`. It runs from a copy in
`data/recorder-program/` and writes to `data/recorded/`.

## A new theory, without Node

`crates/lab-stocks/src/rehearsal.rs` is the shortest example of a theory: made-up prices and one rule. A test takes it through all of this on a
temporary copy of the test list (`crates/cli/tests/rehearsal.rs`). The program keeps it off any list inside a repository.

1. Write one module in `lab-stocks` or `lab-crypto`, and add its id to the `match` in `crates/cli/src/main.rs`.
2. `cargo test`, then `cargo build -r -p cli`.
3. `lab count <id>` shows bets, dates and leaks, and no result. The leaks have to be 0.
4. `lab lock <id>`: from here on the test counts, whatever happens.
5. `lab find <id>`, and if it passes `lab confirm <id>`. The second one also judges both periods together.
6. `lab note <id> <text>` for a remark, or `lab void <id> <text>` for a test that can't be run.

## Downloads

`lab fetch` lists them. Each writes the same files, byte for byte, as the JavaScript downloader it replaces.

- **`--into` is required,** so that nobody refreshes the shared `data/` folder by accident. Finished tests were judged on the files there. A file
  that exists stays as it is unless you say `--refresh`.
- **A run can be stopped at any time.** Every file is written beside its place and moved there when it's complete. The next run goes on where the last one
  stopped, but it doesn't look inside files that exist.
- **They go as far as the JavaScript ones do.** Most end at the sealed date. Macro series and five-minute bars go past it, and `store` cuts them
  while reading.
- **Keys** come from the main checkout's `.env`. Only `net` reads them, and no message contains an address, because FRED's key is part of it.
- **The map's data** (`lab fetch map <what> --into <the folder data/map>`) is new: 2020 to 2023 only, read through `Data::open_map()`. What there is, what
  is wrong with it and how to complete it: [DATA](../docs/research/map/DATA.md).
- **Not here:** SEC filings, which need a contact address, prices for the old engine in `data/perp`, and the one-off downloads of failed ideas.

## A paper book

`lab paper` runs a forward test whose rules, start and program are fixed before its first trade. **No real book can be opened yet.** The
program knows only made-up rules (`crates/cli/src/made_up.rs`), and which rules a real book holds is the user's decision.

A book is a folder. `PROTOCOL.md` in it is written by hand, says what is expected and when to stop, and holds one block that the program reads:

````markdown
```json book
{ "name": "...", "start": "2027-02-01", "end": "2028-02-01", "rules": "...", "settings": { "cost": 0.0005 } }
```
````

`end` may be left out, and `settings` if the rules need none. The rest is required, and an unknown word is refused.

| Command | What it does |
|---|---|
| `lab paper open <folder>` | Starts the ledger and keeps a copy of the program. Refused without a page, on or after the start day, and for rules that the program doesn't have |
| `lab paper run <folder>` | Computes every trade again from the start and adds what is new. Code 3 means drift |
| `lab paper show <folder>` | The book so far |
| `lab paper end <folder> <why>` | Ends it early, for good |

- **`ledger.jsonl` only grows.** A run is one line, forced to the disk. Every line carries the hash of the one before, so a changed line stops
  everything. If the power fails while a line is written, that line stays as it is, and the next run notes that it skips it.
- **Drift is logged and never applied.** What is logged stays. A trade that the rules now see differently gets nothing new until both agree again.
  A trade that an earlier run should have seen is logged as drift and doesn't count.
- **The book belongs to one program:** every source file in `crates/`, `Cargo.lock`, compiler and target. Run it from the copy in its folder, and
  later work on the sources can't disturb it. The copy isn't committed, because it holds folder names of this PC. If it is lost, the same commit
  built with the same compiler is accepted.
- **The page's block is fixed once the book is open.** The words around it may grow, for amendments. The ledger notes when they change.
- **Fees and funding count from the start.** The book checks a trade's gross result and fees against its fills, and every fill has to state its cost. Funding
  it has to take from the rules: they give an amount, or say that the market has none, and `lab paper show` counts those. `paper::earned` computes all
  three from fills and payments, and has no result until the funding is known.
- **What the ledger can't show:** whole lines cut off its end. Commit it after each run, then Git shows that.

To add rules, implement `paper::Rules` in `cli` and name them in `crates/cli/src/book.rs`. `paper` itself never uses the lab or an engine, because the
window uses `paper`. **Still missing for a real book:** its rules, their live prices, a place for its folder (with `-text` for the ledger in
`.gitattributes`), a daily Windows task that opens no console, and the rule that judges it.

## Comparing with JavaScript

Node 22.14.0 is the reference. The scripts in `oracle/` save what the JavaScript answers in `crates/*/tests/*.json`, and the Rust tests
compare with it. **Never edit a saved answer.** A test fails when the JavaScript behind one has changed: run its script again, then
the Rust tests. A new lock needs no run: `histories.mjs` begins with the first 84 lines of the test list, which never change. The four theories of the first judge don't run under today's `lab/core`, so `then.mjs` gives them the one of `0b1165a` out of Git.

| Script | Saves |
|---|---|
| `jsnum.mjs` | The number functions, a million values each |
| `core.mjs` | Judge, leak check, account and learning models on made-up data, and T27's real days under today's judge |
| `known.mjs` | The published results that `lab/proof.js` reproduces |
| `fetch.mjs` | Every file that the JavaScript downloaders write, from the made-up servers in `servers.mjs`. No request leaves the PC |
| `histories.mjs` | Made-up test histories: what the test list accepts and refuses |
| `macro.mjs` | New York time, trading days, macro series and US sessions |
| `lab.mjs T14 T18b T19 T27 T29` | Every bet and day of the five theories, and T29's fills. T14 takes a few minutes, the others 45 seconds together |
| `futures.mjs` | Fingerprints of the two big price tables after the leak check has changed them |
| `calendar.mjs` | The researchers' check of T27 with the corrected calendar |
| `outcomes.mjs` | What the old trade simulator says to 1,480 made-up trades, and seven small cases in which it is wrong |
| `stocks.mjs` | What the three stock screens say to 281 made-up questions: missing, late and garbled answers, early closes, clock changes |

`stocks-many.mjs 4000` asks both sides thousands more of these and saves nothing. `npm run trial` does the same with live data
(`tools/stock-trial.js`). Run `stocks.mjs` again after changing one of the 13 JavaScript files it names.

`--check` compares without saving. `--dump` (for `jsnum` and `lab`) writes the full lists to `oracle/out/`, outside git, where a failing
test finds the first difference.

## House rules

- **Who may use whom** is a table in `checks/src/lib.rs`. A new dependency has to be added there too.
- **Who uses which JavaScript:** `node rust/checks/uses.mjs [part of a path]`, before anything is archived.
- **The compiler version** is written in `Cargo.toml` and checked by a test. A `rust-toolchain.toml` would make rustup install a
  second copy.
- **`Cargo.lock` fixes every library.** Update it in one session at a time, and never while a Rust test is locked.
- Builds use four jobs (`.cargo/config.toml`) and the lab eight threads, so other work on this PC keeps some processor time.
