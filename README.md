# Trading Platform

A Windows desktop app and research lab for trading ideas, built on the Strategy Selector engine (v0.9). It evaluates rule-based
trade setups on closed price bars and tests ideas on data that wasn't used to find them.

**Paper only.** Nothing here places orders or trades real money, and nothing here is investment advice. No strategy in
this repository is a confirmed edge.

- **Crypto:** Binance USDT-M contracts. A forward paper test of two setups was ended early on 2026-12-31, without a verdict.
- **Stocks:** US equities, researched on Alpaca data. The panel plans an order; the user enters it by hand on Binance.
  No stock setup has passed its test.
- **Research lab:** every idea is written down and locked before it is tested. 35 tests, no method for real money
  ([findings](docs/LAB-FINDINGS.md)).
- **The map:** 88 questions about what moves crypto prices, frozen before the first answer. Nine effects are real, all within a minute and
  far smaller than the cost of a trade ([result](docs/research/map/GATE-2.md)).
- **Now:** research is paused while a recorder collects data that nobody archives: liquidations, best prices and order book depth.

## Rust and JavaScript

The project is moving from Node to Rust and Tauri 2, one part at a time ([plan](docs/RUST-TAURI-PLAN.md)). It is **not finished**:

| Part | Runs in |
|---|---|
| Desktop window, API keys, access to Alpaca and the macro sources, stock answers | Rust |
| Research lab, data downloads, the map, the recorder | Rust |
| Screens | JavaScript, inside the desktop window |
| Engine and scenarios S1 to S10, Binance data for the crypto screens | JavaScript, inside the desktop window |
| Building and testing the screens; the old lab, kept to check the Rust one | JavaScript on Node |

The finished program needs no Node to run. What still needs it, and until when: [docs/NODE-LEFT.md](docs/NODE-LEFT.md).

## Desktop app

You need Windows with WebView2, Rust 1.101 (MSVC) and Node (the version is under `engines` in [package.json](package.json)).

```powershell
npm ci
npm run app
```

This builds `rust/target/release/trading-platform.exe`. Leave it in that folder: it looks from there for `.env` and the project's data.
Details: [rust/app/README.md](rust/app/README.md).

The stock screens need Alpaca keys, and some Macro figures need a FRED key: copy [.env.example](.env.example) to `.env` and fill it in.
`.env` is git-ignored.

## For development

`npm run dev` opens the screens in a browser at http://127.0.0.1:5190. The Macro screen works in the desktop app only.

| Command | What it does |
|---|---|
| `npm test`, `npm run lint` | Tests and checks the JavaScript |
| `cargo test`, `cargo clippy --all-targets` in `rust/` | Tests and checks the Rust code. The tests need the market data, which isn't in the repository |
| `npm run golden:verify` | Checks that engine output hasn't changed. Needs the `../legacy/` folder |

The full command lists are in [CLAUDE.md](CLAUDE.md) and [rust/README.md](rust/README.md).

## Where things are

| Path | Content |
|---|---|
| [rust/](rust/) | The desktop app, the lab, the downloads, the map and the recorder |
| [src/](src/) | Engine, scenarios, data adapters and the screens |
| [map/](map/) | The map's frozen questions and their answers |
| [lab/](lab/) | The list of locked tests, and the old JavaScript lab |
| [tools/](tools/) | Checks and data tools that still run on Node |
| [paper/REPORT.md](paper/REPORT.md) | Last results of the ended paper book. Never edited by hand |
| [archive/](archive/node-2026-12/README.md) | JavaScript that nothing uses any more |
| [docs/](docs/README.md) | Plans, decisions and findings, with an index |
| [AGENT-HANDOFF.md](AGENT-HANDOFF.md) | Live state of the work |
| [AGENTS.md](AGENTS.md) | Working rules for AI agents |
