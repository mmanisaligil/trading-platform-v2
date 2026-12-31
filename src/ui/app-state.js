// ══════════════════════════════════════════════════════════════════
// UI · APP STATE — the exchange link, the paper ledger, the US market calendar
//
// All are polled here once for the whole app, so every screen reads the same
// snapshot. The ledger is READ-ONLY in the panel: it is written exclusively
// by `npm run paper` (tools/paper-run.js), and handed over by src/adapters/host.js.
// ══════════════════════════════════════════════════════════════════

import { createStore } from './lib/store.js';
import { ping } from '../adapters/binance.js';
import { paperLedger } from '../adapters/host.js';
import { tradingDays } from './stocks/answers.js';

export const appState = createStore({
  exchange: { status: 'connecting', rttMs: null, skewMs: null, checkedAt: null, error: null },
  ledger:   { status: 'loading', data: null, loadedAt: null, error: null },
  // US trading days (Alpaca calendar) and the phases they make — the stock
  // hub looks its session state up in these every second, no polling.
  market:   { status: 'loading', days: null, phases: null, loadedAt: null, error: null },
});

const PING_EVERY_MS = 30_000;
const LEDGER_EVERY_MS = 60_000;
const MARKET_EVERY_MS = 6 * 3_600_000;
const MARKET_RETRY_MS = 60_000;                // while the calendar is missing or old

export async function refreshExchange() {
  try {
    const p = await ping();
    appState.set({ exchange: { status: 'online', ...p, checkedAt: Date.now(), error: null } });
  } catch (e) {
    appState.set(s => ({ exchange: { ...s.exchange, status: 'offline', checkedAt: Date.now(), error: e.message } }));
  }
}

export async function refreshLedger() {
  try {
    const data = await paperLedger();
    if (!data?.book?.sleeves) throw new Error('ledger predates the panel — run `npm run paper` once to add the book description');
    appState.set({ ledger: { status: 'ready', data, loadedAt: Date.now(), error: null } });
  } catch (e) {
    appState.set(s => ({ ledger: { ...s.ledger, status: s.ledger.data ? 'stale' : 'error', loadedAt: Date.now(), error: e.message } }));
  }
}

let marketAsked = 0;                                      // a slow answer never replaces a newer one
export async function refreshMarket() {
  const id = ++marketAsked;
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  try {
    const { days, phases } = await tradingDays({ start: day(-10), end: day(45) });
    if (id !== marketAsked) return;
    appState.set({ market: { status: 'ready', days, phases, loadedAt: Date.now(), error: null } });
  } catch (e) {
    if (id !== marketAsked) return;
    appState.set(s => ({ market: { ...s.market, status: s.market.days ? 'stale' : 'error', loadedAt: Date.now(), error: e.message } }));
  }
}

export function startPolling() {
  refreshExchange();
  refreshLedger();
  refreshMarket();
  const a = setInterval(refreshExchange, PING_EVERY_MS);
  const b = setInterval(refreshLedger, LEDGER_EVERY_MS);
  const c = setInterval(refreshMarket, MARKET_EVERY_MS);
  const d = setInterval(() => { if (['error', 'stale'].includes(appState.get().market.status)) refreshMarket(); }, MARKET_RETRY_MS);
  return () => { for (const timer of [a, b, c, d]) clearInterval(timer); };
}
