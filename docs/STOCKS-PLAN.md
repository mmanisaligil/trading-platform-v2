# Stock track — plan and decisions

_Started 2026-10-11. Live status: `AGENT-HANDOFF.md`. P1 findings: `EQUITY-DIAGNOSTICS.md`._

## Why

The crypto track ended its research with no confirmed edge (`STAT-HARDENING-FINDINGS.md`)
and runs a forward paper book (`paper-v1`). The user's thesis is that US stocks fit the goal
better. S8 (cross-sectional momentum) is the one parked crypto idea with a structural
reason to transfer: it failed on 18 BTC-correlated coins because it needs dispersion, and
US equities are where the effect is documented.

## Decisions (user, 2026-10-11)

| | decision |
|---|---|
| Menu | Two hubs on the landing page: **Crypto Trading** (the existing panel) and **Stock Trading**. |
| Strategy | A new strategy built for stocks: catch a long or short **early**, enter with a stop, close **50% at TP1** and **50% at TP2**. |
| Holding | **Intraday only**: flat before the close, no overnight or weekend exposure. |
| Execution | **Manual entry** on Binance USDT-M TradFi perps. The panel plans orders; it has no order path. |
| Account | $50, **$10 margin per ticker at 3x** (about $30 notional), at most **5 positions** at once. |
| Data | **Alpaca** free tier. SIP history goes back to 2016 for research; the IEX feed is live. |
| Defaults taken (not stated by the user) | Stop moves to **break-even after TP1** (the simulator's existing behaviour). **Leveraged/inverse ETPs and pre-IPO contracts excluded.** |

## Phases

| phase | content | state |
|---|---|---|
| **P0 Foundations** | `.env` keys and a read-only Alpaca proxy on the Vite server (keys never reach the browser); `tools/lib/alpaca.js` (SIP bars, calendar, assets, cache under `data/equity/`); the US session model (`src/markets/us-session.js`, from Alpaca's calendar: DST and early closes); Binance TradFi equity contracts (`src/stocks/instruments.js`); sizing and order ticket (`src/stocks/sizing.js`); research universe **us-eq-v1** (60 tickers, frozen in `src/stocks/universe.js`) | **done 2026-10-11** |
| **P1 Diagnostics** | `tools/equity-diagnostics.js`: perp vs tape tracking (regular hours and pre-market), the open, liquidity, funding | **done 2026-10-11** → `EQUITY-DIAGNOSTICS.md` |
| **P2 Strategy research** | Pre-registered candidates (written before testing): **E1** opening-range breakout, **E2** relative-strength pullback, **E3** gap continuation. Veto + geometry, two-sided, the 50/50 + break-even exit already in `tools/harness/simulator.js`. 2016–2026 SIP history, real costs, walk-forward, deflated Sharpe counting **every** trial (including the crypto search), the 5-slot constraint simulated, and a **random-entry null with the same geometry on the same universe** | **done 2026-12-28: none passes** → `STOCKS-P2-FINDINGS.md` |
| **P3 UI** | Stock Recon, Order Ticket (**done in P0**); Stock Watchdog (**done 2026-12-28**) | **done** |
| **P4 Forward paper** | `paper-eq-v1`: pre-registered, append-only, account-faithful (5 slots, $10 × 3x, flat by the close). Horizon is a trade count. | **blocked**: needs a candidate that passes |
| **P5 Real $50** | The user's decision, after P2 and P4. Manual entry. | — |

## Rules carried over from the crypto track

- Veto + geometry. No score headline, and no gate without a `decide-*`-style experiment
  (`AGENTS.md` rule 1).
- Costs are real by default. Binance taker 0.05% / maker 0.02% (conservative VIP0; the
  crypto backtests assumed 0.04%). Spread is measured, and funding is charged when a hold
  spans a settlement (16:00 UTC is inside US regular hours).
- A selection is a dated, hand-made act. The universe tool and calibration tools print
  candidates; they never commit them.
- Selection bias is stated, not hidden. Universe v1 is what is popular and listed **today**
  applied to ten years of history. Long-only results on it are inflated by construction,
  which is why every candidate is two-sided and judged against the random-entry null.
- A stock strategy gets its own book. `paper-v1` is never touched.
