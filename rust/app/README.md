# The desktop program

The panel in its own window, with no Node, dev server or open port. Phase 1 of [docs/RUST-TAURI-PLAN.md](../../docs/RUST-TAURI-PLAN.md).

```bash
npm ci            # once per checkout
npm run app       # packs the page, then builds rust/target/release/trading-platform.exe
```

Build it with `npm run app`, not with `cargo build` alone: the program carries the page as `dist/` was at that moment.

- **Starting it:** double-click `trading-platform.exe`, or make a shortcut to it. Leave the program inside the project folder: it looks upwards from
  its own file for the main checkout, and passes over worktrees, whose ledger is an old copy. `TRADING_PLATFORM_DIR` names another folder.
- **What it reads:** `.env`, the `.env` of the folder above, `paper/ledger.json`, `map/results.json` and `data/recorded/status.json`. It writes to none of them.
- **What the program itself asks on the internet:** Alpaca, Binance's futures host, and for the Macro screen FRED, Alternative.me and CoinGecko. Only
  reading, only the addresses listed in `rust/crates/net`. The FRED key is part of the address, so no error ever shows one.
- **What the page can ask for:** the fourteen commands in `capabilities/main.json`. A new one has to be added there, in `build.rs` and in
  `src/adapters/host.js`.
- **Who answers the stock hub:** Rust (`src/stocks.rs`). Started with `--stocks-in-javascript` (add it to the target of a shortcut), the window
  uses the JavaScript answers of the browser version instead. That is the way back while `npm run trial` compares the
  two for five US sessions. `calendar`, `snapshots` and `bars` are only for that. Close the program first: a second copy only brings the first to the front.
- **Where the page can go:** nowhere. It may read Binance's two hosts, for the crypto screens. They are named in the content policy (`tauri.conf.json`) and
  in the web view's host list (`src/main.rs`). Both are needed: when the window refuses to leave, WebView2 has already sent one request.
  Neither covers WebRTC (calls between browsers), so a setting of its own beside the host list closes it, over UDP and TCP.
- **Proxies** in the environment are ignored for Alpaca, as in the browser version.
- **Saved filters** are kept per program, so the window doesn't share them with the browser version.

## Checks on the finished program

```bash
node rust/app/check/refuse.mjs           # everything it must refuse
node rust/app/check/leak.mjs             # dummy keys: page, page memory, answers, console, output, browser files
node rust/app/check/late.mjs             # the stock screens never show a late, old or foreign answer
node rust/app/check/switch.mjs           # who is asked, in both positions of the switch (live data)
node rust/app/check/fail.mjs files       # no keys, no ledger, a damaged ledger, no project folder
node rust/app/check/fail.mjs network     # no network, and back
node rust/app/check/fail.mjs ports       # a normal start opens no port
cd rust && cargo test --release -p app
```

Run them one after another, because only one copy of the program can run. Close the program before you start them. They need Python.

**A test never shows a window.** Every check starts the program through `check/hidden.py`, on a Windows desktop of its own that is never switched
to, and ends it with the test. Never start the program from a script in any other way.
