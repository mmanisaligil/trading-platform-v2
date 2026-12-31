// ══════════════════════════════════════════════════════════════════
// TEST · the panel in the desktop window (src/adapters/host.js)
//
// In the window every question goes through a Tauri command and never through
// fetch: Tauri answers an unknown address with the page itself and "OK", so a
// forgotten fetch would look like data. The browser side is in adapters.test.js.
// The finished program is tested separately (rust/app/README.md).
// ══════════════════════════════════════════════════════════════════

import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as host from '../src/adapters/host.js';
import { FAPI, FSTREAM } from '../src/adapters/binance.js';
import { fetchCalendar, fetchSnapshots, fetchIntradayBars } from '../src/adapters/alpaca.js';
import { appState, refreshLedger, refreshMarket } from '../src/ui/app-state.js';

const realFetch = globalThis.fetch;
let asked, answer;
beforeEach(() => {
  asked = [];
  answer = async () => ({});
  globalThis.fetch = async (url) => { throw new Error(`fetched ${url}`); };
  globalThis.__TAURI__ = { core: { invoke: (name, args) => { asked.push([name, args]); return answer(name, args); } } };
});
after(() => { globalThis.fetch = realFetch; delete globalThis.__TAURI__; });

test('the seven questions of both hubs are seven commands, with plain values and no address', async () => {
  answer = async (name) => (name === 'calendar' ? [] : {});
  await fetchCalendar('2026-10-01', '2026-10-31');
  await fetchSnapshots(['NVDA', 'BRK.B']);
  await fetchIntradayBars(['NVDA', 'SPY'], Date.UTC(2026, 9, 9, 13, 30), Date.UTC(2026, 9, 9, 20));
  await host.paperLedger();
  await host.mapResults();
  await host.recorderStatus();
  await host.macroFigures();
  assert.deepEqual(asked, [
    ['calendar', { start: '2026-10-01', end: '2026-10-31' }],
    ['snapshots', { symbols: ['NVDA', 'BRK.B'] }],
    ['bars', { symbols: ['NVDA', 'SPY'], start: '2026-10-09T13:30:00.000Z', end: '2026-10-09T20:00:00.000Z', pageToken: null }],
    ['paper_ledger', undefined],
    ['map_results', undefined],
    ['recorder_status', undefined],
    ['macro_figures', { again: false }],
  ]);
});

test('bars: every page is asked for, and the rows are joined in order', async () => {
  const bar = (t, c) => ({ t, o: 1, h: 2, l: 0.5, c, v: 10 });
  const pages = [
    { bars: { NVDA: [bar('2026-10-09T13:30:00Z', 1.25)] }, next_page_token: 'abc=' },
    { bars: { NVDA: [bar('2026-10-09T13:35:00Z', 1.5)] }, next_page_token: null },
  ];
  answer = async () => pages.shift();
  const rows = await fetchIntradayBars(['NVDA'], 0, 1000);
  assert.deepEqual(asked.map(([, a]) => a.pageToken), [null, 'abc=']);
  assert.deepEqual([...rows.get('NVDA')], [Date.UTC(2026, 9, 9, 13, 30), 1, 2, 0.5, 1.25, 10, Date.UTC(2026, 9, 9, 13, 35), 1, 2, 0.5, 1.5, 10]);
});

test('a refusal reaches the screen as its own words, old data stays, and the next good answer clears it', async () => {
  const LEDGER = { book: { sleeves: [] } };
  const { ledger, market } = { ledger: () => appState.get().ledger, market: () => appState.get().market };
  answer = async () => { throw 'no connection to Alpaca'; };           // Tauri rejects with text, not an Error
  await refreshMarket();
  assert.deepEqual([market().status, market().error], ['error', 'no connection to Alpaca']);
  answer = async () => { throw 'the ledger file is damaged or was being written'; };
  await refreshLedger();
  assert.deepEqual([ledger().status, ledger().error], ['error', 'the ledger file is damaged or was being written']);
  answer = async () => LEDGER;
  await refreshLedger();
  assert.deepEqual([ledger().status, ledger().data], ['ready', LEDGER]);
  answer = async () => { throw { odd: 'shape' }; };
  await refreshLedger();
  assert.deepEqual([ledger().status, ledger().data, ledger().error], ['stale', LEDGER, 'paper_ledger failed']);
});

test('the window may use exactly these commands, and only host.js talks to Tauri', () => {
  const file = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const { permissions, windows, remote } = JSON.parse(file('rust/app/capabilities/main.json'));
  assert.deepEqual(permissions, ['calendar', 'snapshots', 'bars', 'paper-ledger', 'map-results', 'recorder-status', 'macro-figures', 'trading-days', 'stock-recon', 'stock-watch', 'ticket-contract', 'last-price', 'ticket-levels', 'ticket-plan'].map(c => `allow-${c}`));
  assert.deepEqual([windows, remote], [['main'], undefined]);
  assert.deepEqual(fs.readdirSync(new URL('../rust/app/capabilities', import.meta.url)), ['main.json']);
  // The two Binance hosts are named in the adapter, in the content policy and in the web view's host list.
  const { csp } = JSON.parse(file('rust/app/tauri.conf.json')).app.security;
  assert.equal(csp['connect-src'], `ipc: http://ipc.localhost ${FAPI} ${FSTREAM}`);
  const hosts = [...file('rust/app/src/main.rs').matchAll(/EXCLUDE ([a-z.]+)/g)].map(m => m[1]);
  assert.deepEqual(hosts, [FAPI, FSTREAM].map(u => new URL(u).host));
  const pages = fs.readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter(f => f.endsWith('.js'));
  const talks = pages.filter(f => file(`src/${f.replaceAll('\\', '/')}`).includes('__TAURI'));
  assert.deepEqual(talks.map(f => f.replaceAll('\\', '/')), ['adapters/host.js']);
});
