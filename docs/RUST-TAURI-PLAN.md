# Plan: Trading Platform in Rust, as a Windows desktop app

**Status: proposal, waiting for the user's approval. Nothing here has been built.** Written 2026-12-30 on commit `33d4635`.

The move to Rust and Tauri is already decided. This plan says how to do it, how we prove the results stay the same, and what can
go wrong. Sections 1 to 11 are the plan. If you're short of time, read sections 1, 4 and 11.
The appendix has the measurements and technical details.

## 1. The short version

- **Path: put today's panel in a Tauri window first, then replace the parts behind it one at a time.** The panel needs only two
  things from its server, so Rust can take those over at once and the app needs no Node inside it.
- **First useful result: the panel as a normal Windows program.** Double-click it: no terminal, no dev server, and the Alpaca keys
  are out of the web page's reach.
- **Second useful result: the research lab in Rust.** This is where speed matters. T14 would go from about two minutes to
  roughly 20 to 30 seconds.
- **The same results are achievable, and I tested it.** In throwaway code, a Rust copy of the engine core matched all 245 golden
  records bit for bit. A Rust copy of T14 reproduced its recorded result to every recorded digit.
- **The running paper book is not touched.** `paper-v1` stays on Node until it ends, probably around 20 May 2027.
- **The old crypto engine (S1–S10) should not be ported now.** It is frozen, has no proven edge and is due for the archive. It
  keeps running as JavaScript inside the window. This is the biggest saving in the plan, and decision 1 in section 11.
- **Effort:** about 4 to 5 hours of Claude session time for phases 0 to 4, plus your time to try and approve each phase. Section 9
  says what that rests on.

## 2. The path: three options compared

| | Full rewrite, then switch | Tauri with Node packed inside | **Tauri without Node, part by part** |
|---|---|---|---|
| First useful result | At the very end | Phase 1 | **Phase 1** |
| What ships | Only Rust and web code | 80 MB of Node, a second process and a local port | **One program (the 8.5 MB test build had no keys or data access)** |
| Risk | Everything changes at once, so a wrong number is hard to trace | Two programs to start, stop and secure | **One part changes at a time, each compared with the JavaScript** |
| Tested panel code | Rewritten | Kept | **Kept** |

**Recommended: the third.** Packing Node inside would make sense if the panel relied on a large server. It doesn't. The engine
already runs inside the web page, and the server only supplies:

1. Alpaca data, through the proxy that adds the keys (`/alpaca/...`)
2. The paper ledger (`/paper/ledger.json`)

I put today's unchanged panel in a Tauri window to check this. It loaded in under a second, the screens drew, and Binance data
arrived by both request and live stream. The two calls above are what is missing.

## 3. What the program looks like when it's done

Everything new goes in one new folder, `rust/`. No existing file moves, because the paper book's fingerprint includes file paths.

- **Research:** a shared core (clock, sealed dates, account, judge, test list), then one stock engine and one crypto engine.
- **Data:** one part reads files and cuts off sealed data, one holds macro data, and one makes all internet requests and alone reads the keys.
- **Live side:** the panel's stock maths, and later a new paper book.
- **Two programs on top:** the command line and the desktop app.

Appendix C lists the parts by name. **Stocks and crypto stay separate** because neither may list the other as a dependency. A test
reads the real dependency list and fails if that changes. It also keeps the lab's engines away from the internet, live and paper parts.

**What stays web code:** all of `src/ui`, about 4,400 lines of plain JavaScript and CSS. Nothing there is slow, it is tested, and
it has just been reworked. Moving it to Rust would cost a lot and change nothing you see.

**What about the engine the panel imports directly?** It keeps running in the page for now. When a calculation moves to Rust, the
page asks for it through a **Tauri command**, not through WebAssembly (Rust compiled to run inside the page):

- A command runs at full speed on all processor cores. The page stays responsive.
- The page gets only the finished answer. A round trip carrying 4,800 numbers took about 3 ms.
- The app and the command line share one build. WebAssembly needs a second one. Its advantage, that the engine also works in an
  ordinary browser, isn't needed in the end.

## 4. The steps

Each phase ends with a check that proves it's finished, and each can be undone. **Every phase also has to pass:** `npm test`, golden
verify, and an unchanged paper book fingerprint (`5332affbd42d`).

| Phase | You get | Files | Finished when | Way back | Session time |
|---|---|---|---|---|---|
| **0. Base** | Nothing visible | New `rust/`: workspace, `jsnum`, and Node scripts that write comparison files | `jsnum` matches Node on a million values per function; the separation test works | Delete `rust/` | 20–30 min |
| **1. Desktop app** | **The panel as a program** | `net`, `feeds` (Alpaca part), `app`; new `src/adapters/host.js`; small changes in `src/adapters/alpaca.js`, `src/ui/app-state.js`, `vite.config.js` | Every screen shows the same in the window and the browser; the proxy's refusal tests pass in Rust; no key reaches the page | `npm run dev` keeps working | 40–60 min |
| **2. Lab** | **Faster research** | `lab-core`, `store`, `macro-data`, `lab-stocks`, `lab-crypto`, `cli` | The gate in section 5 | Keep using the JavaScript lab | 1.5–2.5 h |
| **3. New theories in Rust** | New tests run in Rust | One module per theory; `fetch`, as theories need new downloads | The first new theory is locked, run and recorded from Rust | Write the next theory in JavaScript | As today, per theory |
| **4. Live data and stock maths** | Stock maths and live data outside the page; Binance's request count becomes visible, which the browser hides | `feeds` for Binance, only for screens that will survive; `stocks-live`; adapters in `src/adapters`; imports in `src/ui/stocks` | Same saved input gives the same output; five US sessions side by side without a difference | A switch in `host.js` back to JavaScript | 1–1.5 h, plus five US sessions of waiting |
| **5. Old crypto engine (only if you want it)** | S1–S10 in Rust | New crate `engine-v09` | All golden records, all ten scenarios bar by bar on real history, and the existing ledger reproduced read-only | Keep the JavaScript engine | 2–3 h |
| **6. Rust paper book (when a theory passes)** | A forward test of that theory | `paper` | Section 6 | It is a new book, so nothing old depends on it | 45–90 min |
| **7. Retire Node** | One language behind the window | Archive `lab/`, `tools/`, and the old engine | Nothing scheduled or on screen uses them; a fresh copy builds and passes its tests | Git | 20–30 min |

**What can run at the same time:**

- Phase 0 comes first and is short. Then **phases 1 and 2 can be two parallel sessions**, because they share no files. The workspace
  file names all crates in phase 0, so neither session has to edit it. Only one session at a time adds outside libraries.
- Inside phase 2, `lab-core` and `store` come first. Then `lab-stocks` and `lab-crypto` can be two sessions.
- Phase 4 waits for phase 1. Phase 5 can run at any time after phase 0.

**When JavaScript parts retire:** the Vite proxy after phase 1 in daily use; `lab/` when every test locked in JavaScript has a verdict;
the stock maths and adapters after phase 4; the old engine, simulators and paper tools when `paper-v1` has its decision, never before.
Vite can stay as the tool that packs the web page. It isn't part of the program.

If the old engine isn't ported, its crypto screens (TradeRecon, Watchdog, Predictive Engine) are archived with it, as the approved
rebuild plan already intends.

## 5. How we know the results are the same

**The JavaScript stays the reference.** For every part we move, a Node script runs the existing code and saves its answers. The Rust
version must give the same answers before anything uses it. We never "fix" a difference by adjusting the saved answers.

| Level | Where | Why |
|---|---|---|
| **Exactly equal, every bit** | Engine core, regime, geometry, simulator, sizing, account, learning models, random generator, number printing | They use only basic arithmetic, square roots and rounding, which behave the same in both languages once the traps below are handled |
| **Exactly equal to Node 22** | Everything using `log` and `exp`: stock and crypto tables, returns | Rust's own `log` and `exp` differ in the last digit for up to 9.5% of values. A small copy of Node's method gave no differences in millions of tries |
| **Within a written tolerance** | The deflated Sharpe ratio, the one place that uses third and fourth powers | Allowed: one part in a trillion, and the same number after normal rounding |

A pass or fail verdict must always be the same. No tolerance may flip one.

**Traps already found:** JavaScript rounds −1.5 to −1 and Rust rounds it to −2. Number printing differs. The random generator uses a
shift that is easy to copy wrongly. Adding numbers in parallel changes the last digit, so we may split work by item but must add up in
a fixed order. The full list is in appendix B.

**The golden baseline isn't enough on its own.** Its 245 records cover the engine core and the old score. They don't cover the
scenarios, geometry, simulator or lab. `golden:verify` also accepts tiny number differences, so the Rust check must be stricter.
Phase 5 therefore needs new comparison files for every scenario, on the same bars `test/live-parity.test.js` uses and more.

**The gate for the Rust lab (end of phase 2):**

1. The four core checks from the rebuild plan pass in Rust: change the future, pure noise, planted signal, known results.
2. Rust reproduces a stock test (T14), a crypto test (T19) and an index test (T18b), including each day's result and not just the
   final row. The comparison is with JavaScript run on the same data.
3. Asking for sealed data fails in every way we can think of.
4. The JavaScript lab still reads the shared test list correctly after Rust adds a line. This is tried on a copy.

Of these, I have already done T14's first period. It matched the recorded row: 139 dates, 10.18 bp before costs, 2.01 after.

**Sealed data keeps its promise.** The sealed dates sit in one place, as they do now (stocks from 2025-01-01, crypto from
2026-09-04). The reader in `store` drops sealed rows before any lab code sees them, and there is no option to turn that off. Opening
the sealed period once for a theory that earned it would be a separate, deliberate change that you approve. Paper and live code must
see recent prices, which is why the lab is not allowed to depend on them.

## 6. The running paper book

`paper-v1` keeps running exactly as today: Node, the main checkout, the daily Windows task at 15:10. The Rust work adds a folder
beside it and changes none of its files.

**It will probably run past 3 March 2027.** The decision needs 180 days **and** 20 closed trades in each sleeve. S1 has 28. S2 has 9
after 116 days, so at that pace it reaches 20 around **20 May 2027**. Node, the task and the frozen files have to stay until then.

**A Rust paper book is always a new book,** with its own name, ledger and start date. We never switch a running book to Rust, even if
the numbers match, because the rule is that a book's code doesn't change. A new book needs:

- A fingerprint of its rules, its Rust source, the exact library versions and the compiler version, plus a saved copy of the program
- A ledger that only grows, written in a way a crash can't damage, with the same drift check
- Funding and fees from the start, and trades recorded only from its start date on
- Its own Windows task, and a dated protocol page before the first trade

## 7. Keys and safety

| Today | In the app |
|---|---|
| Vite's server reads `.env` and adds the keys | Rust reads `.env`. The page can't ask for a key, and no message to the page contains one |
| The page sends a web address and the proxy checks it against a list | The page can't send an address at all. It can only call `calendar`, `snapshots` and `bars` with checked values |
| GET only; orders, positions and account refused | The same, by construction: Rust has no function that sends anything else. The refusal tests move along |
| Local port 5190 is open while the panel runs | No open port |

One permission file lists what the window may do. It can't start programs, read files or open other web addresses. In my test, an
unlisted command and an unlisted address were both refused. `.env` stays while Node tools need it.

**There is still no order path.** Adding one would be a separate decision with its own plan.

## 8. Speed: what will really change

Measured on this PC, an i5-12400F with 12 logical processors, while other sessions were using it. Treat the numbers as rough.

| Work | Node today | Rust, 1 thread | Rust, 12 threads |
|---|---:|---:|---:|
| Engine, per bar | 0.61–0.65 ms | 0.17–0.21 ms | about 0.04 ms |
| Learning model, 200,000 rows | 7.1 s | 2.6 s | 1.4 s |
| T14, calculation | 78 s | 38 s | 10–12 s |
| T14, loading | 47 s | 9–18 s | about the same |
| Loading 100 stocks once Windows has the files in memory | 10–13 s | 0.8 s | 0.3 s |

In plain terms:

- **Rust alone is about 2 to 4 times faster. Using all cores brings some work to 7 times and simple repeated work to 15.** T14 as a
  whole would be about 4 to 6 times faster. The T14 comparison is not perfect: the Node times are the ones given to me, and my copy
  leaves out the leak check.
- **Loading is limited by 18,000 small files and by memory,** not by the language. Packing them into a few large files would help more
  than extra threads.
- **Part of today's slowness is not JavaScript's fault.** Loading turns every date into text and back. Changing three lines made the
  100-stock load about 4 times faster in Node with identical data. The lab could have that this week.
- **Where you won't notice much:** a crypto test already takes 6 seconds, and all 364 tests take 9. Rust also has to compile: the first
  app build took 5 minutes and later ones 51 seconds.

## 9. Effort

The times in section 4 are Claude's working time, including building and testing. They are not your time or calendar time.

**What they rest on:** in this session, reading the code and building all the experiments took about 24 minutes. That included the
engine core, T14 and the test window. It was throwaway code without tests, error messages or review, so I multiplied by three to
five. Being wrong by a factor of two wouldn't surprise me.

**Your part** is trying the app after phases 1 and 4, and approving each merge. That will probably set the pace, not the coding.

## 10. Fit with the other work, and the risks

**Frontend branch.** Merge `claude/frontend-rework-648864` before phase 1 starts. It changes 42 files. It also stores the fonts locally,
which the app needs because it blocks outside addresses. None of the files phase 1 edits are changed
there, but it's easier to check the final screens once.

**Research on `feat/lab` doesn't stop.** Until phase 2 passes its gate, new theories are written in JavaScript as now. After that:

- **A test finishes in the language it was locked in.** Nothing is translated between locking and confirming.
- **There is still one test list,** and only one session at a time adds to it. The count of past tests sets the bar for new ones, so
  it carries over and never restarts.
- **Failed theories aren't translated.** They stay repeatable from Git: I found the exact locked code of all 28 tests in the history.
  Only the few needed for the gate are ported.
- **The Rust lab's rules are frozen the same way,** with the library list and compiler version included in each lock.
- `lab/core` should stay unchanged while phase 2 copies it, which is a few hours.

**The biggest risks:**

| Risk | Evidence | What we do |
|---|---|---|
| **Small number differences that look harmless** | Rust's own `log` differs in 1.6–7.5% of values. My first engine copy got 233 of 245 records right, because one JavaScript slice reads one past the end | Exact comparison per part, never "close enough"; own number library; compare before use |
| **The reference itself moves** | Node 22 and the app's web view give different last digits for `log` and `exp` | Fix Node 22.14 as the reference and record it with every comparison file |
| **The lab changes under us** | Three new tests were locked while I wrote this. 18 of the 28 locks I checked no longer match today's files, by design | Compare with JavaScript rerun on the same data, not only with old records |
| **Two versions live too long** | S2 needs until about May 2027 | Port only what has a future; each phase says what retires |
| **The paper book is disturbed by accident** | It runs daily from the main checkout and its fingerprint covers many shared files | All Rust work in `rust/`, the fingerprint checked at every phase, no file moves |
| **Missing data that looks fine** | In the test window, a missing address returned the web page with "OK" instead of an error | Both server calls are replaced by commands, and a wrong reply shows as an error |

## 11. Decisions for you

| # | Question | My recommendation |
|---|---|---|
| 1 | Port the old crypto engine (S1–S10) to Rust? | **No, not now.** Leave it in JavaScript inside the window. Look again when `paper-v1` ends, and port only a sleeve that passed |
| 2 | Start with today's panel in a Tauri window, without Node, and replace parts one by one? | **Yes** |
| 3 | Merge the frontend rework before phase 1? | **Yes,** after you've looked at it |
| 4 | When do new theories move to Rust? | **As soon as phase 2 passes its gate.** Until then research goes on in JavaScript |
| 5 | Keep `paper-v1` on Node until it has 20 trades per sleeve, probably May 2027? | **Yes.** That is already the rule. Only the date is new |
| 6 | Keep the keys in `.env` for now? | **Yes,** until the last Node tool that needs them is gone |
| 7 | Do you want an installer, or just the program file? | **Just the program file.** An installer needs the Tauri command-line tool, which isn't installed. I'd install it only with your yes |
| 8 | Use the faster three-line loading in the JavaScript lab now? | **Yes, between two theories,** because it changes a file that locks depend on |

---

# Appendix

## A. Evidence

All experiments ran in a scratch folder outside the repository. Sealed data wasn't used, `tests.jsonl` wasn't touched, and no key was
read by the experiments.

| Check | Result |
|---|---|
| Tools present | `rustc` and `cargo` 1.101.0 (MSVC), C++ build tools 2019 and 2022, WebView2 159.0.4402.78, Node 22.14.0 |
| Tools missing, not installed | Tauri command line (`cargo tauri`), the `wasm32` target, `wasm-pack`. The plan needs none of them. A plain `cargo build` made the test app |
| `x*x` and square root | Identical over 2 million values |
| `Math.log` | Differences: Rust standard library 7.5% and 1.6% (two value ranges), `libm` crate 2.8% and 0.23%, own copy of V8's method 0 of 4 million |
| `Math.exp` | Rust standard library 9.5%, `libm` crate 0 of 2 million |
| Third powers, powers of ten | Rust 9.9% and 11%, `libm` 4.5% and 5%, always in the last digit |
| Seeded generator | 0 of 2 million differ with a signed shift; with the usual unsigned shift, everything differs |
| Number printing and `toFixed` | `ryu-js` crate 0 of 300,000 differ; Rust's own printing 7–13% |
| `Math.round` | Own version 0 differ; Rust's `round()` 0.42% |
| Node 22 against WebView2 | `log`, `exp` and third powers differ; squares and square roots are the same. The panel's engine uses none of the differing ones |
| Engine core in Rust | 245 of 245 golden records identical in every bit, 64,660 values. The old `score` part was not ported |
| The same code on real 4-hour bars up to 2026-09-04 | BTC, ETH and DOGE, 42,208 bars, identical hash |
| T14 in Rust, first period | Equals the recorded row at its recorded precision: 139 dates, gross 10.18, net 2.01, error 19.72 bp, p-values 0.371 and 0.493. Same with 1 and 12 threads. Second period not run, because T14 never opened it |
| Stock loading, first 100 tickers under "A" | Node 10–13 s, Node with the three-line change 2.8 s, Rust 0.8 s (1 thread) and 0.25–0.33 s (12). Same data hash in all four |
| Model fit, 200,000 rows × 21 inputs, 100 trees | Boosted trees: Node 7.0 s, Rust 2.55 s (1 thread), 1.28 (4), 1.10 (6), 1.30 (12). Ridge: 0.12 and 0.09 s. Identical predictions |
| Tauri test window, Tauri 2 | First build 4 min 55 s with five jobs, later 51 s, program 8.5 MB, page loaded in 0.5–0.85 s, build folder 1.1 GB |
| Page to Rust and back, 4,800 numbers | 3.4 ms as JSON, 2.7 ms as bytes |
| Permissions | Allowed command works. Refused: a path off the list, a command without permission, a built-in Tauri command, another web address |
| Locks in `lab/tests.jsonl` | 28 locks at `33d4635`: 10 match today's files, 18 were changed after their result, all 28 found in Git history |
| Data | Daily stocks 18,453 files, 940 MB; stock dollars 8,271 files; hourly crypto 930 files, 978 MB; 6.4 GB in total |

**Not tested:** the scenarios, geometry, simulator and paper engine in Rust; the crypto and index lab tests; T14's leak check; live
Alpaca calls from Rust; installers; whether Windows warns about an unsigned program on another PC.

## B. JavaScript behaviour the Rust code must copy

| JavaScript | What Rust would do | Rule |
|---|---|---|
| `Math.round(-1.5)` is −1 (`src/core/regime.js`) | −2 | `jsnum::round` |
| `(-0).toFixed(2)` is `"0.00"`; shortest number printing | Different text | `ryu-js`, with a test for negative zero |
| `Math.max` with a missing number gives NaN | Ignores the NaN | `jsnum::max` and `min` |
| `x \|\| fallback` replaces 0 and NaN | No equivalent | Write out both cases |
| `undefined` becomes `null` or vanishes in JSON | Must be chosen | `Option`, checked per field |
| `slice` past the end is allowed (`detectBBKCSqueeze`) | Stops the program | Limit the end |
| Equal values keep their order when sorted | `sort_by` does, `sort_unstable_by` doesn't | Stable sort only |
| `Map` and `Set` keep insertion order, and it affects sums (`lab/stocks/weekly.js`) | `HashMap` order is random | Vectors or an ordered map |
| `Float32Array` rounds on every write | Only when told to | `f32` at the same places |
| `x >> 17` is signed in the generator | Unsigned for `u32` | Shift as `i32` |
| Sums run left to right | A parallel float sum isn't repeatable, as rayon's own docs say | Parallel per item, collect in order, add in one thread |

Don't use fused multiply-add or other "fast math" switches: they change the last digit.

JSON is read with exact number parsing (`serde_json` with `float_roundtrip`; the default is only best effort). JSON that is hashed or
committed is written with JavaScript's number printing.

## C. Technical design

**The parts**

| Part | What it owns | May use |
|---|---|---|
| `jsnum` | Number rules copied from JavaScript: `log`, `exp`, rounding, number printing, the seeded random generator, ranks | nothing |
| `lab-core` | Clock, sealed dates, account rules, judge, test list, learning models | `jsnum` |
| `store` | Reading and writing the data files; cuts sealed data off while reading | `lab-core` |
| `macro-data` | Rates, inflation, event dates, US trading sessions | `store` |
| `lab-stocks` | The stock research engine | `lab-core`, `store`, `macro-data` |
| `lab-crypto` | The crypto research engine | `lab-core`, `store`, `macro-data` |
| `net` | GET-only requests to a fixed list of hosts; the only part that reads keys | nothing |
| `feeds` | Live Alpaca and Binance data | `net`, `jsnum` |
| `fetch` | Downloads for the lab, ending at the sealed date | `net`, `lab-core`, `store` |
| `stocks-live` | The panel's stock maths: sizing, sessions, setups | `jsnum` |
| `paper` | A future Rust paper book | `jsnum`, `feeds` and the one engine it trades |
| `cli` | The commands we type (`lab find`, `lab confirm`, fetching) | the lab parts, `fetch` |
| `app` | The Tauri window and its short list of commands | `feeds`, `stocks-live`, `paper` (reading) |

**Workspace.** `rust/Cargo.toml` with crates in `rust/crates/` and the window in `rust/app/`. `Cargo.lock` and `rust-toolchain.toml`
(1.101.0) are committed. `rust/.gitattributes` pins line endings to LF, because locks hash the source files. `rust/.gitignore` covers
`target/`. Vite must ignore `rust/` when watching files (`vite.config.js`), or every build would keep it busy. Each worktree gets its
own build folder of 1 GB or more, so clean up old ones.

**The bridge.** `src/adapters/host.js` is the only file that knows whether the page runs in Tauri or in a browser. It offers
`calendar`, `snapshots`, `bars` and `paperLedger`. In a browser it calls today's addresses, so `npm run dev` and existing tests keep
working. In the app it calls Tauri's `invoke`. `src/adapters/alpaca.js` keeps its parsing and only changes how it fetches. The app
finds the project folder, and with it `.env` and `paper/ledger.json`, through a setting on the Rust side. The page never sends a path.

**Permissions.** No file-system, shell or web-request plugin is installed. The commands are declared in `build.rs` with `AppManifest::commands`. One file in `rust/app/capabilities/` allows
exactly these for the main window. The content policy allows `self`, Tauri's own channel and the Binance addresses used in
`src/adapters/binance.js`. When Binance moves to Rust in phase 4, those addresses come out too. The single-instance plugin prevents
two copies running at once.

**Requests (`net`).** `reqwest` with GET only, `https_only(true)`, `redirect::Policy::none()` (the default follows up to ten), and a
timeout. The key headers are marked sensitive so they aren't printed. Hosts and paths are constants, and tickers and dates are parsed
into types before use. The tests in `test/stocks.test.js` for `resolveAlpaca` are copied, including orders, positions, account,
`..` in paths, and other methods.

**Sealed dates.** `lab-core::sealed` holds the dates and periods from `lab/core/sealed.js`. `store` exposes `open_stocks()` and
`open_crypto()`, which drop sealed rows and take no date argument. A raw file reader is private to the crate. A test searches the
crates for other uses of file access. Downloaders in the lab stop at the sealed date, as now. Rust's privacy rules make the wrong path
hard to write by accident; review still matters, because no language can stop someone who edits the rule itself.

**Locks from Rust.** A line in `tests.jsonl` keeps today's shape and adds `lang`, compiler version and target. The hashed files are the
test's own source, all of `lab-core`, `store`, `macro-data` and `jsnum`, the crate manifests, `Cargo.lock` and `rust-toolchain.toml`.
So no library update happens while a Rust test is open. New JavaScript locks should note the Node version.

**Threads.** `rayon`, per stock, date or fold, with results collected in input order. Default to 8 threads so the PC stays usable. The
model fit was fastest with 6.

**Comparison files.** Node scripts in `rust/oracle/` import the existing JavaScript and write inputs and outputs with the Node version
and Git commit. Small files are committed. Large ones are hashes plus a command that rebuilds them. None may include sealed data.
Nothing in `test/golden/` changes, and `golden:capture` isn't used.

**Libraries**

| Crate | For | Checked |
|---|---|---|
| `tauri` 2 | The window. Version 3 is only an alpha, so stay on 2 | Context7 and test build |
| `serde_json` | JSON | Context7 |
| `ryu-js` | JavaScript number printing | Its own README and 300,000 values; not in Context7 |
| `libm` | `exp`. `log` is our own copy | Context7 and 2 million values |
| `rayon` | Threads | Context7 and T14 |
| `reqwest` | Alpaca and downloads | Context7 |
| `tokio-tungstenite` | Binance streams in phase 4; needs a TLS feature switched on | Context7 |
| `jiff` | New York time and daylight saving; carries its own time zone data on Windows, so update it when US rules change | Context7 |
| `sha2` | Fingerprints and locks | Context7 and test code |
| `tauri-plugin-single-instance` | One running copy | Tauri docs in Context7 |
| `keyring` | Credential Manager, only if you want it later | Context7 |

Exact versions are fixed in phase 0. No data-frame, machine-learning or interface framework is needed.

## D. Existing issues noticed, not changed

- `lab/stocks/panel.js` turns dates into text and back while loading. Using whole day numbers gives the same data about 4 times faster.
- `tools/golden-verify.js` is described as a byte comparison but accepts relative differences below one in a billion.
- The roadmap gives 2027-03-03 as the first decision point, and only for sleeves with 20 trades. No document says yet that S2 will
  probably miss it.
