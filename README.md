# Trading Platform

A Windows desktop app and research lab for trading ideas, built on the Strategy Selector engine (v0.9). It evaluates rule-based
trade setups on closed price bars and records how they do on data that didn't exist when the rules were set.

**Paper only.** Nothing here places orders or trades real money, and nothing here is investment advice. No strategy in
this repository is a confirmed edge.

- **Crypto:** Binance USDT-M majors. A forward paper test of two setups is running.
- **Stocks:** US equities, researched on Alpaca data. The panel plans an order; the user enters it by hand on Binance.
  No stock setup has passed its test.
- **Research lab:** every idea is written down and locked before it is tested. 35 tests so far, no method for real money.
  Results: [docs/LAB-FINDINGS.md](docs/LAB-FINDINGS.md).

## Rust and JavaScript

The project is moving from Node to Rust and Tauri 2, one part at a time ([plan](docs/RUST-TAURI-PLAN.md)). It is **not finished**:

| Part | Runs in |
|---|---|
| Desktop window, Alpaca access, keys, reading the paper ledger | Rust |
| Research lab: judge, leak check, data readers and five finished tests | Rust, checked against the JavaScript lab |
| Screens | JavaScript, inside the desktop window |
| Engine and scenarios S1 to S10, Binance data | JavaScript, inside the desktop window |
| New lab tests, data downloads, backtests, paper book | JavaScript on Node |

The finished program needs no Node to run. Building it and everything in the last row do.

## Desktop app

You need Windows with WebView2, Rust 1.101 (MSVC) and Node (the version is under `engines` in [package.json](package.json)).

```powershell
npm ci
npm run app
```

This builds `rust/target/release/trading-platform.exe`. Leave it in that folder: it looks from there for `.env` and the paper
ledger. Details: [rust/app/README.md](rust/app/README.md).

The stock screens need Alpaca keys: copy [.env.example](.env.example) to `.env` and fill it in. `.env` is git-ignored.

## In the browser, for development

```powershell
npm run dev
```

The same screens open at http://127.0.0.1:5190.

| Command | What it does |
|---|---|
| `npm test` | Runs the JavaScript tests |
| `cargo test` in `rust/` | Runs the Rust tests. Needs the market data, which isn't in the repository |
| `npm run golden:verify` | Checks that engine output hasn't changed. Needs the `../legacy/` folder |
| `npm run paper` | Updates the forward paper book. On the author's PC a daily Windows task already does this |

The full command list is in [CLAUDE.md](CLAUDE.md).

## Where things are

| Path | Content |
|---|---|
| [rust/](rust/) | The desktop app and the lab in Rust |
| [src/](src/) | Engine, scenarios, data adapters and the screens |
| [lab/](lab/) | The JavaScript research lab and the list of locked tests |
| [tools/](tools/) | Backtests, data fetchers and the paper book |
| [paper/REPORT.md](paper/REPORT.md) | Current paper results. Generated, never edited by hand |
| [AGENT-HANDOFF.md](AGENT-HANDOFF.md) | Live state of the work |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What is next |
| [docs/DECISIONS.md](docs/DECISIONS.md) | What has been decided |
| [docs/CHRONICLE.md](docs/CHRONICLE.md) | What happened, including what turned out wrong |
| [docs/PAPER-TEST-PROTOCOL.md](docs/PAPER-TEST-PROTOCOL.md) | The paper test's rules |
| [AGENTS.md](AGENTS.md) | Working rules for AI agents |
