# Plan: Trading Platform in Rust, as a Windows desktop app

**Status: approved by the user on 2026-12-30.** Phases 0, 1 and 2 are built and merged into `feat/lab` (2026-12-31, `rust/README.md`), and phase 2 passed its gate
(section 5). **Rust now has the repaired judge of 30 December as well,** so new theories can move there when you say so (section 10).
**Phase 3 is ready, not finished:** all lab commands and downloads work without Node, and a made-up theory went from its lock to its last result on
a copy of the test list. It is finished when a real theory has done the same, and none is worth locking now. What still needs Node is in
[NODE-LEFT.md](NODE-LEFT.md).
Written on commit `33d4635`, reviewed by Codex, and corrected.

The move to Rust and Tauri is already decided. This plan says how to do it, how we prove the results stay the same, and what can
go wrong. **Read sections 1, 4 and 11 for the ten-minute version.** The other sections give the
reasons, and the appendix has the measurements and technical details.

## 1. The short version

- **Path: put today's panel in a Tauri window first, then replace the parts behind it one at a time.** The panel needs only two
  things from its server, so Rust can take those over at once and the app needs no Node inside it.
- **First useful result: the panel as a normal Windows program.** Double-click it: no terminal, no dev server, and the Alpaca keys
  are out of the web page's reach.
- **Second useful result: the research lab in Rust.** This is where speed matters. T14 with its leak check takes
  45 to 48 seconds there, against 173 to 177 in JavaScript (section 8).
- **The same results are achievable, and I tested it.** In throwaway code, a Rust copy of the engine core matched all 245 golden
  records (the old score was left out). A Rust copy of T14 reproduced its recorded result to every recorded digit.
- **The running paper book is not touched.** `paper-v1` stays on Node until you decide it has ended. There is no date for that yet
  (section 6).
- **Research doesn't wait for Rust.** T27, the month-end Treasuries theory, came closest so far, but it isn't proven (section 10). Any
  further work on it stays in JavaScript.
- **The old crypto engine (S1–S10) should not be ported now.** It is frozen, has no proven edge and is due for the archive. It
  keeps running as JavaScript inside the window. This is the biggest saving in the plan, and decision 1 in section 11.
- **Effort:** roughly 3½ to 5½ hours of Claude session time for phases 0, 1, 2 and 4, plus your time to try and approve each
  phase. Section 9 says what that rests on.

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

- A command can run in the background and use all processor cores, so the page stays responsive.
- The page gets only the finished answer. A round trip carrying 4,800 numbers took about 3 ms.
- The app and the command line share one build. WebAssembly needs a second one. Its advantage, that the engine also works in an
  ordinary browser, isn't needed in the end.

## 4. The steps

Each phase ends with a check that proves it's finished, and each can be undone. **Every phase also has to pass:** `npm test`, golden
verify, and an unchanged paper book fingerprint (`5332affbd42d`).

**Before phase 1:** you approve and merge the frontend rework, including its small test patch (`docs/archive/ROADMAP-2026-12-31.md`, section 1), and look
at it once in a browser.

| Phase | You get | Files | Finished when | Way back | Session time |
|---|---|---|---|---|---|
| **0. Base** | Nothing visible | New `rust/`: workspace, `jsnum`, and Node scripts that write comparison files | `jsnum` matches Node on a million values per function; the separation test works | Delete `rust/` | 20–30 min |
| **1. Desktop app** | **The panel as a program** | `net`, `feeds` (Alpaca part), `app`; new `src/adapters/host.js`; small changes in `src/adapters/alpaca.js`, `src/ui/app-state.js`, `vite.config.js`, `eslint.config.js` | Every screen shows the same in the window and the browser; the finished program refuses everything listed in section 7; a dummy key appears nowhere in the page, messages or logs | `npm run dev` keeps working | 40–60 min |
| **2. Lab** | **Faster research** | `lab-core`, `store`, `macro-data`, `lab-stocks`, `lab-crypto`, `cli` | The gate in section 5 | Keep using the JavaScript lab | 1.5–2.5 h |
| **3. New theories in Rust** | New tests run in Rust | One module per theory; `fetch`, as theories need new downloads | The first new theory is locked, run and recorded from Rust | Write the next theory in JavaScript | As today, per theory |
| **4. Live data and stock maths** | Stock maths and live data outside the page; Binance's request count becomes visible, which the browser hides | `feeds` for Binance, only for screens that will survive; `stocks-live`; `src/adapters`, `src/ui/stocks` and the three stock screens | Same saved input gives the same output; late or outdated answers never show; five US sessions side by side without a difference | A switch in `host.js`. The Binance permission stays until the trial is over, so the switch really works | 1–1.5 h, plus five US sessions of waiting |
| **5. Old crypto engine (only if you want it)** | S1–S10 in Rust | New crate `engine-v09` | All golden records; the eight bar-by-bar scenarios, each with real signals; S8 and S9 separately, because they are portfolio tests; the existing ledger reproduced read-only | Keep the JavaScript engine | 2–3 h |
| **6. Rust paper book (when a theory passes)** | A forward test of that theory | `paper` | Section 6 | It is a new book, so nothing old depends on it | 45–90 min |
| **7. Retire Node** | One language behind the window | Archive JavaScript that nothing uses any more | A written list shows what still depends on it; a fresh copy builds and passes its tests | Git | 20–30 min |

**What can run at the same time:**

- Phase 0 comes first and is short. It also adds all the outside libraries. Then **phases 1 and 2 can be two parallel sessions**: they
  work in different folders. Later library updates go through one session, and never while a Rust test is locked.
- Inside phase 2, `lab-core` and `store` come first. Then `lab-stocks` and `lab-crypto` can be two sessions.
- Phase 4 waits for phase 1. Phase 5 can run at any time after phase 0.

**When JavaScript parts retire:** the Vite proxy after phase 1 in daily use; the lab's code when every test locked in JavaScript has
finished; the stock maths and adapters after phase 4; the old engine, simulators and paper tools only after `paper-v1` has ended. The
panel itself uses three files from `tools/` (regime, simulator, ledger), so those go last. **`lab/tests.jsonl` is kept for good.** Vite
can stay as the tool that packs the web page. It isn't part of the program.

The approved rebuild plan archives the old engine later, but says nothing about the crypto screens built on it (TradeRecon, Watchdog,
Predictive Engine). Without the engine they can't work, so they would go too. That is part of decision 1.

## 5. How we know the results are the same

**The JavaScript stays the reference.** For every part we move, a Node script runs the existing code and saves its answers. The Rust
version must give the same answers before anything uses it. We never "fix" a difference by adjusting the saved answers.

| Level | Where | Why |
|---|---|---|
| **Exactly equal, every bit** | Engine core, regime, scenarios, geometry, simulator, sizing, account, judge, random generator, number printing | They use only basic arithmetic, square roots and rounding, which behave the same in both languages once the traps below are handled |
| **Exactly equal to Node 22** | Everything using `log` and `exp`: stock and crypto tables, returns, learning models | Rust's own `log` and `exp` differ in the last digit for up to 9.5% of values. A small copy of Node's `log`, and the `libm` crate's `exp` with one exception, give no differences in millions of tries |
| **Within a written tolerance** | Powers: the deflated Sharpe ratio and T27's bond formula | Allowed: a difference below 0.000000000001, and the same recorded number. In 200,000 bond examples the largest was 2,000 times smaller than that |

A pass or fail verdict must always be the same. No tolerance may flip one.

**Traps already found:** JavaScript rounds −1.5 to −1 and Rust rounds it to −2. Number printing differs. The random generator uses a
shift that is easy to copy wrongly. Adding numbers in parallel changes the last digit, so we may split work by item but must add up in
a fixed order, starting from the same input order. The full list is in appendix B.

**The golden baseline isn't enough on its own.** Its 245 records cover the engine core and the old score, not the scenarios, geometry,
simulator or lab. It also treats −0 as 0, and `golden:verify` accepts tiny differences. The Rust check compares raw numbers and needs
its own comparison files. The parity test has the same limit: it is happy with one signal across all scenarios, and it is skipped
when the price files are missing. The Rust version must show signals for every scenario and must fail if data is missing.

**The gate for the Rust lab (end of phase 2):**

1. The four core checks from the rebuild plan pass in Rust: change the future, pure noise, planted signal, known results. For the
   last one Rust compares with saved Node output, so it doesn't need the old simulator. The first one must also move and remove
   dates: T27's calendar fault got past the JavaScript check, because that one changes values only.
2. Rust reproduces a stock test (T14), a crypto test (T19), an index test (T18b) and T27, including each day's result and not just the
   final row. The comparison is with JavaScript run on the same data.
3. Each old test is replayed against the test list **as it was then**. The pass mark depends on how many tests existed, so today's list
   would give a different answer.
4. Sealed data can't be reached, tested on both sides of each date, for prices, macro data and comparison files.
5. Both languages go through the same made-up test histories on a copy of the list: a pass, a fail, a withdrawal, a changed file, a
   repeated result, and a run that was interrupted. They must accept and refuse the same steps.

**The gate was passed on 2026-12-30.** `cargo test` repeats all of it, in about four minutes on four processors.

| Test | Bets, first and second period | Tests on the list then | Compared with JavaScript |
|---|---|---:|---|
| T14, stocks | 139, second period never opened | 21 | Every bet and day, equal to the last bit |
| T19, crypto | 1,786 and 3,624 | 23 | The same |
| T18b, index | 432 and 107 | 19 | The same |
| T27, Treasuries | 480 and 108 | 31 | Every bet and day, at most 4.5e-16 apart |
| T29, crypto, under the repaired judge | 1,387 and 972 days, 5,185 orders filled | 32 | Every list, order and day, equal to the last bit |

The recorded rows came out word for word. The leak check with moved dates found T27's calendar fault, and the same fault in T18b, which
`docs/LAB-FINDINGS.md` doesn't mention yet. T18b had failed anyway. T27 with the corrected calendar passes the leak check and gives the numbers in round 9 of
`docs/LAB-FINDINGS.md`.

**Sealed data gets a stronger lock than today.** Stocks are sealed from 2025-01-01 and crypto from 2026-09-04. Prices are cut while
loading. Macro data isn't: `lab/macro/fetch.js` downloads everything up to today, including the Nasdaq index, and each theory relies on
a later step to cut it. I found no test that used sealed macro data. In Rust, every reader cuts before any lab code sees a value, with
no option to turn it off, and the Nasdaq and volatility indexes always follow the stock date, even in a crypto test.

Opening the sealed period for a theory that earned it is a separate step that you approve, once per theory. Paper and live code must
see recent prices, which is why the lab isn't allowed to depend on them.

## 6. The running paper book

`paper-v1` keeps running exactly as today: Node, the main checkout, the daily Windows task at 15:10. The Rust work adds a folder
beside it and changes none of its files.

**Nobody can say yet when it ends.** The first possible decision is 3 March 2027, but a decision isn't the end: a good result means keep
collecting. S2 is the difficulty. It has 9 closed trades in 116 days, all losses. At that pace:

- It reaches 20 trades around 20 May 2027.
- The rule judges 180 days at a time and needs 20 trades in them. S2 would have about 14, so **the rule may never give a verdict on S2**.

Node, the daily task and the frozen files therefore stay until you end the book. What ends it is decision 5.

**A Rust paper book is always a new book,** with its own name, ledger and start date. We never switch a running book to Rust, even if
the numbers match, because the rule is that a book's code doesn't change. A new book needs:

- A fingerprint of its rules, its Rust source, the exact library versions and the compiler version, plus a saved copy of the program
- A ledger that only grows, written in a way a crash can't damage, with the same drift check
- Funding and fees from the start, and trades recorded only from its start date on
- Its own Windows task, and a dated protocol page before the first trade

If a theory passes before Rust is ready, its book is written in JavaScript and stays there.

## 7. Keys and safety

| Today | In the app |
|---|---|
| Vite's server reads `.env` and adds the keys. The folder above can hold a second `.env` | Rust reads the same two files. Each key goes only to its own service. The page can't ask for a key, and no message to the page contains one |
| The page sends a web address and the proxy checks it against a list | The page can't send an address at all. It can only call `calendar`, `snapshots` and `bars` with checked values |
| GET only; orders, positions and account refused | The same, by construction: Rust has no function that sends anything else. Today's test only checks addresses, so the new one also tries other methods on the finished program |
| Local port 5190 is open while the panel runs | No open port |

One permission file lists what the window may do. It can't start programs, read files, go to another site or open a new window. In my
test, an unlisted command and an unlisted address were both refused. Leaving the page and new windows need their own block, which I
haven't tested. The FRED key travels inside the web address, so error messages must never show an address.

**There is still no order path.** Adding one would be a separate decision with its own plan.

## 8. Speed: what will really change

Measured with throwaway code on this PC, an i5-12400F with 12 logical processors, while other sessions were using it. Treat the numbers
as rough. The finished code does more, for example the check that changing the future changes nothing, so expect somewhat less.

| Work | Node today | Rust, 1 thread | Rust, 12 threads |
|---|---:|---:|---:|
| Engine, per bar | 0.61–0.65 ms | 0.17–0.21 ms | about 0.04 ms |
| Learning model, 200,000 rows | 7.1 s | 2.6 s | 1.4 s |
| T14, calculation | 78 s | 38 s | 10–12 s |
| T14, loading | 47 s | 9–18 s | about the same |
| Loading 100 stocks once Windows has the files in memory | 10–13 s | 0.8 s | 0.3 s |

**Measured again with the finished lab,** T14's first period with its leak check, all files already in memory, two runs each. Rust's leak check
does more than twice the work, because it tries two altered futures and one more cut.

| T14 | Loading | Calculation | Leak check | Total |
|---|---:|---:|---:|---:|
| Node, as it was | 36–38 s | 58–63 s | 114–116 s | 212–214 s |
| Node, with the faster date handling | 14–16 s | 53 s | 106–109 s | 173–177 s |
| Rust, 8 threads | 6–7 s | 7–8 s | 32–34 s | 45–48 s |
| Rust, 1 thread | 3 s | 20 s | 76 s | 99 s |

In plain terms, from the first measurements:

- **Rust alone is about 2 to 4 times faster. Using all cores brings some work to 7 times and simple repeated work to 15.** T14 as a
  whole would be about 4 to 6 times faster. The T14 comparison is not perfect: the Node times are the ones given to me, and my copy
  leaves out the leak check.
- **Loading is limited by 18,000 small files and by memory,** not by the language. Packing them into a few large files would help more
  than extra threads.
- **Part of today's slowness is not JavaScript's fault.** Loading turns every date into text and back. Changing three lines made the
  100-stock load about 4 times faster in Node with identical data. The lab has that now.
- **The leak check is now most of a big test.** It compares with 21 other futures instead of 8. On four processors, T14 takes 2 minutes 11 seconds in Rust, 1:56 of it for the
  leak check. Node takes 4 minutes 41 with the old, smaller check. T29 takes 9 seconds in Rust and 22 in Node.
- **Where you won't notice much:** a crypto test already takes 6 seconds, and all 364 tests take 9. Rust also has to compile: the first
  app build took 5 minutes and later ones 51 seconds.

## 9. Effort

The times in section 4 are Claude's working time, including building and testing. They are not your time or calendar time.

**They are my judgement, with two anchors from this session.** The test window took about 10 minutes, half of it building. Copying T14
also took about 10 minutes and covers roughly a quarter of the lab's code. Both were throwaway code without tests, error messages or
review, which usually take several times longer than the first version. Being wrong by a factor of two wouldn't surprise me.

**Phase 2 took about 1 hour 35 minutes,** against the estimate of 1.5 to 2.5 hours, with the review and its fixes included. The repaired judge and T29 took
about 45 minutes more.

**Your part** is trying the app after phases 1 and 4, and approving each merge. That will probably set the pace, not the coding.

## 10. Fit with the other work, and the risks

**Frontend branch.** Merge `claude/frontend-rework-648864` before phase 1. It changes 42 files, and one of them conflicts (Order Ticket);
the roadmap says how to resolve it. It also stores the fonts locally, which the app needs because it blocks outside addresses.

**Research on `feat/lab` doesn't stop.** New theories are written in JavaScript until you decide to move them. Rust is ready for that. After the move:

- **A test finishes in the language it was locked in.** Nothing is translated between locking and confirming.
- **T27 stays in JavaScript, and it isn't proven.** It passed both periods as locked. The attack then found that its calendar knew two
  unexpected market closures in advance (September 1985, October 2012). Corrected, each period still passes, but both together only tie
  with the mark (p 0.00163 against 0.00161). Details are in `docs/LAB-FINDINGS.md`, round 9. The Rust copy must reproduce it as locked.
- **There is still one test list,** in one checkout. Each worktree has its own copy, so only one checkout may lock and record tests, in
  either language. The count of past tests sets the bar for new ones, so it carries over and never restarts.
- **Failed theories aren't translated.** They stay repeatable from Git: I found the exact locked code of all 28 tests in the history.
  Only the few needed for the gate are ported.
- **The Rust lab's rules are frozen the same way.** Each lock also covers the libraries and the compiler, and the program refuses to run
  if it was built from different code.
- **The lab changed the evening phase 2 was built** (`f488772`), and Rust followed the same night. Near a mark the judge now draws up to 1.6 million
  resamples, and what is still too close is a tie, which is no pass. The leak check now also removes and moves dates.
- **T1 to T27 keep their old judge in both languages.** Rust has both and refuses to lock a new test with the old one.
- **T29 never comes near a mark, so it doesn't test the new part of the judge.** That was compared with Node on 49 made-up results at and near their marks,
  and on T27's real days. T27 needs up to 1,587,200 resamples there and still passes, as locked and with its calendar fault.
- **Rust's leak check is stricter than JavaScript's in four places:** it also checks the last decision of the period (JavaScript leaves out the last twelfth), the rule a
  theory is compared with, other dates in the two big price tables, and the decision moments even when a theory gives a reason in words. So Rust can refuse a rule
  that JavaScript lets through, but not the other way round: both compare with the same changed prices, which `cargo test` checks for the big tables too.
- **When the JavaScript lab changes again, `cargo test` turns red on purpose.** The change has to be copied before the next lock in Rust.

**The biggest risks:**

| Risk | Evidence | What we do |
|---|---|---|
| **Small number differences that look harmless** | Rust's own `log` differs in 1.6–7.5% of values. My first engine copy got 233 of 245 records right, because one JavaScript slice reads one past the end | Exact comparison per part, never "close enough"; own number library; compare before use |
| **The reference itself moves** | Node 22 and the app's web view give different last digits for `log` and `exp` | Fix Node 22.14 as the reference and record it with every comparison file |
| **The lab changes under us** | Three tests were locked and finished while I wrote this. One passed, and hours later a fault was found in it. 18 of the 28 locks I checked no longer match today's files, by design | Compare with JavaScript rerun on the same data, not only with old records |
| **Two versions live too long** | `paper-v1` has no end date, and S2 may never get a verdict | Port only what has a future; each phase says what retires |
| **The paper book is disturbed by accident** | It runs daily from the main checkout and its fingerprint covers many shared files | All Rust work in `rust/`, the fingerprint checked at every phase, no file moves |
| **Missing data that looks fine** | In the test window, a missing address returned the web page with "OK" instead of an error | Both server calls are replaced by commands, and a wrong reply shows as an error |

## 11. Decisions for you

| # | Question | My recommendation |
|---|---|---|
| 1 | Port the old crypto engine (S1–S10) to Rust? | **No, not now.** Leave it in JavaScript inside the window. Look again when `paper-v1` ends, and port only a sleeve that passed. Otherwise the three crypto screens are archived with it |
| 2 | Start with today's panel in a Tauri window, without Node, and replace parts one by one? | **Yes** |
| 3 | Merge the frontend rework before phase 1? | **Yes,** after you've looked at it |
| 4 | When do new theories move to Rust? | **Now, between two rounds.** Both conditions are met: the gate is passed and Rust has the repaired judge. Until you say yes, research goes on in JavaScript |
| 5 | What ends `paper-v1`, if the rule can't judge S2? | **Decide before 3 March 2027,** together with the open question about the GO threshold. I'd keep the book running unchanged until then |
| 6 | An installer, or just the program file? | **Just the program file.** An installer needs the Tauri command-line tool, which isn't installed. I'd install it only with your yes |
| 7 | Use the faster three-line loading in the JavaScript lab now? | **Yes, between two theories,** because it changes a file that locks depend on |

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
| `Math.exp` | Rust standard library 9.5%, `libm` crate 0 of 2 million random values. Phase 0 then found one exception, exactly 1 |
| T27's bond formula, 200,000 made-up cases | Rust 8.6% and `libm` 4.1% of results differ from Node, by at most 4.4e-16 |
| Third powers, powers of ten | Rust 9.9% and 11%, `libm` 4.5% and 5%, always in the last digit |
| Seeded generator | 0 of 2 million differ with a signed shift; with the usual unsigned shift, everything differs |
| Number printing and `toFixed` | `ryu-js` crate 0 of 300,000 differ; Rust's own printing 7–13% |
| `Math.round` | Own version 0 differ; Rust's `round()` 0.42% |
| Node 22 against WebView2 | `log`, `exp` and third powers differ; squares and square roots are the same. The panel's engine uses none of the differing ones |
| Engine core in Rust | 245 of 245 golden records identical, 64,660 values, as the golden format stores them: −0 counts as 0, and arrays over 50 long are compared by hash. The old `score` part, which every record also contains, was not ported |
| The same code on real 4-hour bars up to 2026-09-04 | BTC, ETH and DOGE, 42,208 bars, identical hash |
| T14 in Rust, first period | Equals the recorded row at its recorded precision: 139 dates, gross 10.18, net 2.01, error 19.72 bp, p-values 0.371 and 0.493. Same with 1 and 12 threads. Second period not run, because T14 never opened it |
| Stock loading, first 100 tickers under "A" | Node 10–13 s, Node with the three-line change 2.8 s, Rust 0.8 s (1 thread) and 0.25–0.33 s (12). Same data hash in all four |
| Model fit, 200,000 rows × 21 inputs, 100 trees | Boosted trees: Node 7.0 s, Rust 2.55 s (1 thread), 1.28 (4), 1.10 (6), 1.30 (12). Ridge: 0.12 and 0.09 s. Identical predictions |
| Tauri test window, Tauri 2 | First build 4 min 55 s with five jobs, later 51 s, program 8.5 MB, page loaded in 0.5–0.85 s, build folder 1.1 GB |
| Page to Rust and back, 4,800 numbers | 3.4 ms as JSON, 2.7 ms as bytes |
| Permissions | Allowed command works. Refused: a path off the list, a command without permission, a built-in Tauri command, another web address |
| Locks in `lab/tests.jsonl` | 28 locks at `33d4635`: 10 match today's files, 18 were changed after their result, all 28 found in Git history. `feat/lab` has 31 since then, and Codex matched all 31 |
| Paper book, ledger of 2026-12-30 | S1 28 closed trades, S2 9 closed trades. 20 trades at 9 per 116 days is day 258; 180 days give 14 |
| Data | Daily stocks 18,453 files, 940 MB; stock dollars 8,271 files; hourly crypto 930 files, 978 MB; 6.4 GB in total |

**Not tested when this was written:** the old score, scenarios, geometry, simulator and paper engine in Rust; the crypto,
index and bond lab tests and T14's leak check (both done since, section 5); blocking navigation and new windows; live Alpaca calls from Rust; installers; whether Windows warns about an unsigned program on another PC.

## B. JavaScript behaviour the Rust code must copy

| JavaScript | What Rust would do | Rule |
|---|---|---|
| `Math.round(-1.5)` is −1 (`src/core/regime.js`) | −2 | `jsnum::round` |
| `(-0).toFixed(2)` is `"0.00"`; shortest number printing | Different text | `ryu-js`, with tests for negative zero |
| `toPrecision(3)` in the test list sends an exact half up | Rust's own printing sends it to the even digit; `ryu-js` doesn't have it | `jsnum::to_precision` |
| `Math.exp(1)` is exactly `Math.E`, a special case in V8 | One off in the last digit, also in `libm` | `jsnum::exp` |
| `Math.max(0, -0)` is 0 | Either zero | `jsnum::max` and `min` |
| `Math.max` with a missing number gives NaN | Ignores the NaN | `jsnum::max` and `min` |
| `x \|\| fallback` replaces 0 and NaN | No equivalent | Write out both cases |
| `undefined` becomes `null` or vanishes in JSON | Must be chosen | `Option`, checked per field |
| `slice` past the end is allowed (`detectBBKCSqueeze`) | Stops the program | `jsnum::slice` |
| Equal values keep their order when sorted | `sort_by` does, `sort_unstable_by` doesn't | Stable sort only |
| `Map` and `Set` keep insertion order, and it affects sums (`lab/stocks/weekly.js`) | `HashMap` order is random | Vectors or an ordered map |
| `Float32Array` rounds on every write | Only when told to | `f32` at the same places |
| `x >> 17` is signed in the generator | Unsigned for `u32` | Shift as `i32` |
| `readdirSync` sets the order of coins and stocks, and so of sums | Order of `read_dir` isn't fixed | Sort names explicitly, and save the reference order |
| Sums run left to right | A parallel float sum isn't repeatable, as rayon's own docs say | Parallel per item, collect in order, add in one thread |

Don't use fused multiply-add or other "fast math" switches: they change the last digit.

JSON is read with exact number parsing (`serde_json` with `float_roundtrip`; the default is only best effort). JSON that is hashed or
committed is written with JavaScript's number printing.

## C. Technical design

**The parts**

| Part | What it owns | May use |
|---|---|---|
| `jsnum` | Number rules copied from JavaScript: `log`, `exp`, rounding, number printing, the seeded random generator, ranks | nothing |
| `us-session` | New York time and US trading sessions, one copy for the lab and the panel | nothing |
| `lab-core` | Clock, sealed dates, account rules, judge, test list, learning models | `jsnum` |
| `store` | Reading the data files; cuts sealed data off while reading | `lab-core` |
| `macro-data` | Rates, inflation, event dates | `store`, `us-session` |
| `lab-stocks` | The stock research engine, and which stock data it needs | `jsnum`, `lab-core`, `store`, `macro-data` |
| `lab-crypto` | The crypto research engine, and which crypto data it needs | `jsnum`, `lab-core`, `store`, `macro-data` |
| `net` | GET-only requests to a fixed list of hosts; the only part that reads keys | nothing |
| `feeds` | Live Alpaca and Binance data | `net`, `jsnum` |
| `fetch` | Downloads for the lab, the same files as the JavaScript ones write; unpacking Binance archives. The command line passes it the engines' lists | `net`, `lab-core`, `us-session`, `jsnum` |
| `stocks-live` | The panel's stock maths: sizing, setups | `jsnum`, `us-session` |
| `paper` | A future Rust paper book | `jsnum`, `feeds` and the one engine it trades |
| `cli` | The commands we type (`lab find`, `lab confirm`, fetching) | the lab parts, `fetch`, `net` |
| `app` | The Tauri window and its short list of commands | `feeds`, `stocks-live`, `paper` (reading) |

**Workspace.** `rust/Cargo.toml` with crates in `rust/crates/` and the window in `rust/app/`. `Cargo.lock` is committed.
The compiler version (1.101.0) is written in `Cargo.toml` and checked by a test. A `rust-toolchain.toml` made rustup install a second copy
of the same compiler, so there is none. `rust/.gitattributes` pins line endings to LF, because locks hash the source files. `rust/.gitignore` covers
`target/`. Vite must ignore `rust/` when watching files (`vite.config.js`), or every build would keep it busy, and ESLint must skip `rust/target` once the window is built. Each worktree gets its
own build folder of 1 GB or more, so clean up old ones.

**The bridge.** `src/adapters/host.js` is the only file that knows whether the page runs in Tauri or in a browser. It offers
`calendar`, `snapshots`, `bars` and `paperLedger`; phase 4 adds the Binance calls and live streams with subscribe, cancel and reconnect,
as `src/adapters/binance.js` has them now. In a browser it calls today's addresses, so `npm run dev` and existing tests keep
working. In the app it calls Tauri's `invoke`. `src/adapters/alpaca.js` keeps its parsing and only changes how it fetches. The app
finds the project folder, and with it `.env` and `paper/ledger.json`, through a setting on the Rust side. The page never sends a path.

**Permissions.** No file-system, shell or web-request plugin is installed. The commands are declared in `build.rs` with
`AppManifest::commands`. One file in `rust/app/capabilities/` allows exactly these for the main window. The content policy allows `self`, Tauri's own channel and the Binance addresses used in
`src/adapters/binance.js`. They come out when the phase 4 trial is over. `on_navigation` refuses every address but the app's own, and
`on_new_window` refuses all. Commands that take time are asynchronous, because others block the window. Every answer carries the symbol
and request it belongs to, and a late one is dropped. The single-instance plugin prevents two copies running at once.

**Requests (`net`).** `reqwest` with GET only, `https_only(true)`, `redirect::Policy::none()` (the default follows up to ten), and a
timeout. The key headers are marked sensitive so they aren't printed. The FRED key is part of the address, so
addresses are removed from errors (`without_url`). Tests use dummy keys. Hosts and paths are constants, and tickers and dates are parsed
into types before use. The tests in `test/stocks.test.js` for `resolveAlpaca` are copied, including orders, positions, account,
`..` in paths, and other methods.

**Sealed dates.** `lab-core::sealed` holds the dates and periods from `lab/core/sealed.js`. `store` exposes `open_stocks()` and
`open_crypto()`, which drop sealed rows and take no date argument. `macro-data` cuts each series by the market that asks; US index and
volatility series always use the stock date. Raw file readers are private. A test searches the lab crates for other file access.
Downloads go as far as the JavaScript ones do, so that the files stay the same: macro series and five-minute bars reach past the sealed date,
and `store` cuts them while reading. Rust makes the wrong path hard to write by accident; review still matters, because no language can stop someone who edits the rule itself.

**Recent prices for a paper book.** A theory's rules are written as functions that receive data and never open a file themselves. In the
lab, `store` hands them data cut at the sealed date. In a paper book, `paper` hands them live data from `feeds`. The sealed exam would
work the same way, through its own command that you approve.

**Locks from Rust.** A line in `tests.jsonl` keeps today's shape and adds `lang`, compiler version and target. The hashed files are all
sources of the theory's market engine and of `lab-core`, `store`, `macro-data`, `us-session` and `jsnum`, plus the crate manifests, the build settings,
`Cargo.lock` and the compiler version. The build stores the same hash inside the program, and `find` and `confirm` refuse to run when it
differs from the lock. Checking, counting and adding a line happen as one step under a file lock. The JavaScript side needs the same
file lock, or must not write while Rust does. New JavaScript locks should note the Node version.

**Threads.** `rayon`, per stock, date or fold, with results collected in input order. Default to 8 threads so the PC stays usable. The
model fit was fastest with 6.

**Comparison files.** Node scripts in `rust/oracle/` import the existing JavaScript and write inputs and outputs with the Node version
and hashes of the JavaScript they ran. Small files are committed. Large ones are hashes plus a command that rebuilds them. The inputs of `lab/proof.js` exist only in
`results/lab/` in the main checkout, outside Git, so save its answers before anyone clears that folder. None may include sealed data.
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
| `serde`, `tokio`, `futures-util`, `flate2` | Data types, asynchronous requests, streams, Binance's archives. Added in phase 0 | Context7 |
| `sha2` | Fingerprints and locks | Context7 and test code |
| `tauri-plugin-single-instance` | One running copy | Tauri docs in Context7 |
| `keyring` | Credential Manager, only if you want it later. Not in the lock file | Context7 |

Exact versions are in `rust/Cargo.lock`. Encrypted connections use Windows' own TLS, so no C library has to be compiled. No data-frame, machine-learning or interface framework is needed.

## D. Existing issues noticed, not changed

- `lab/stocks/panel.js` turned dates into text and back while loading. Changed after phase 2's gate, with identical data.
- `tools/golden-verify.js` is described as a byte comparison but accepts relative differences below one in a billion.
- S2 trades too rarely for the paper book's rule: about 14 trades per 180 days against the 20 it needs. No document says so yet.
- `lab/macro/fetch.js` stores macro series past the sealed dates. No test I checked used them.
- `test/live-parity.test.js` passes with a single signal across all scenarios.

Found while building phase 2, in the JavaScript lab of `0b1165a`. Rust copies the first two, so that its results stay the same, and avoids the others:

- T14 can leave a position late when a stock has no price on the planned day. It never happened in the first period (0 of 13,897 positions).
- The crypto lab knows a trading halt before it happens. Without that, T19 would have 5,418 bets instead of 5,410.
- JavaScript runs a Rust lock without a warning. Only Rust refuses the other language's locks.
- A second run of a finished test computes the second period again before it is refused.
- The test list isn't locked while JavaScript writes to it, and a last line without its line break would swallow the next one.
