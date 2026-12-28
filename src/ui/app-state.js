// ══════════════════════════════════════════════════════════════════
// UI · APP STATE — the exchange link, the paper ledger, the US market calendar
//
// All are polled here once for the whole app, so every screen reads the same
// snapshot. The ledger is READ-ONLY in the panel: it is written exclusively
// by `npm run paper` (tools/paper-run.js), and served by Vite from the repo.
// ══════════════════════════════════════════════════════════════════

import { createStore } from './lib/store.js';
import { ping } from '../adapters/binance.js';
import { fetchCalendar } from '../adapters/alpaca.js';
import { normalizeCalendar } from '../markets/us-session.js';

export const appState = createStore({
  exchange: { status: 'connecting', rttMs: null, skewMs: null, checkedAt: null, error: null },
  ledger:   { status: 'loading', data: null, loadedAt: null, error: null },
  // US trading days (Alpaca calendar through the local proxy) — the stock
  // hub's session state is computed from these every second, no polling.
  market:   { status: 'loading', days: null, loadedAt: null, error: null },
});

const LEDGER_URL = '/paper/ledger.json';
const PING_EVERY_MS = 30_000;
const LEDGER_EVERY_MS = 60_000;
const MARKET_EVERY_MS = 6 * 3_600_000;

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
    const res = await fetch(LEDGER_URL, { cache: 'no-store' });
    if (res.status === 404) throw new Error('no ledger yet — run `npm run paper` in v0.9');
    if (!res.ok) throw new Error(`ledger HTTP ${res.status}`);
    const data = await res.json();
    if (!data?.book?.sleeves) throw new Error('ledger predates the panel — run `npm run paper` once to add the book description');
    appState.set({ ledger: { status: 'ready', data, loadedAt: Date.now(), error: null } });
  } catch (e) {
    appState.set(s => ({ ledger: { ...s.ledger, status: s.ledger.data ? 'stale' : 'error', loadedAt: Date.now(), error: e.message } }));
  }
}

export async function refreshMarket() {
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  try {
    const days = normalizeCalendar(await fetchCalendar(day(-10), day(45)));
    appState.set({ market: { status: 'ready', days, loadedAt: Date.now(), error: null } });
  } catch (e) {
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
  return () => { clearInterval(a); clearInterval(b); clearInterval(c); };
}
