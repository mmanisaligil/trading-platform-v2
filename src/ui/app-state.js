// ══════════════════════════════════════════════════════════════════
// UI · APP STATE — the exchange link and the paper ledger
//
// Both are polled here once for the whole app, so every screen reads the same
// snapshot. The ledger is READ-ONLY in the panel: it is written exclusively
// by `npm run paper` (tools/paper-run.js), and served by Vite from the repo.
// ══════════════════════════════════════════════════════════════════

import { createStore } from './lib/store.js';
import { ping } from '../adapters/binance.js';

export const appState = createStore({
  exchange: { status: 'connecting', rttMs: null, skewMs: null, checkedAt: null, error: null },
  ledger:   { status: 'loading', data: null, loadedAt: null, error: null },
});

const LEDGER_URL = '/paper/ledger.json';
const PING_EVERY_MS = 30_000;
const LEDGER_EVERY_MS = 60_000;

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

export function startPolling() {
  refreshExchange();
  refreshLedger();
  const a = setInterval(refreshExchange, PING_EVERY_MS);
  const b = setInterval(refreshLedger, LEDGER_EVERY_MS);
  return () => { clearInterval(a); clearInterval(b); };
}
