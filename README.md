# Trading Platform

A local trading panel on the Strategy Selector engine (v0.9). It evaluates rule-based trade setups on closed price bars
and records how they do on data that didn't exist when the rules were set.

**Paper only.** Nothing here places orders or trades real money, and nothing here is investment advice. No strategy in
this repository is a confirmed edge.

- **Crypto:** Binance USDT-M majors. Research is finished and a forward paper test is running.
- **Stocks:** US equities, researched on Alpaca data. The panel plans an order; the user enters it by hand on Binance.
  No stock strategy exists yet.

## Run it

You need Node (the version is under `engines` in [package.json](package.json)).

```powershell
npm install
npm run dev
```

The panel opens at http://127.0.0.1:5190. The stock screens also need Alpaca keys: copy
[.env.example](.env.example) to `.env` and fill it in. `.env` is git-ignored.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run golden:verify` | Checks that engine output hasn't changed. Needs the `../legacy/` folder |
| `npm run paper` | Updates the forward paper book. A daily Windows task already does this |

The full command list is in [CLAUDE.md](CLAUDE.md).

## Where things are

| Path | Content |
|---|---|
| [src/](src/) | Engine, scenarios, data adapters and the panel |
| [tools/](tools/) | Backtests, data fetchers and the paper book |
| [paper/REPORT.md](paper/REPORT.md) | Current paper results. Generated, never edited by hand |
| [AGENT-HANDOFF.md](AGENT-HANDOFF.md) | Live state of the work |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What is next |
| [docs/DECISIONS.md](docs/DECISIONS.md) | What has been decided |
| [docs/CHRONICLE.md](docs/CHRONICLE.md) | What happened, including what turned out wrong |
| [docs/PAPER-TEST-PROTOCOL.md](docs/PAPER-TEST-PROTOCOL.md) | The paper test's rules |
| [AGENTS.md](AGENTS.md) | Working rules for AI agents |
