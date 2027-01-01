// ══════════════════════════════════════════════════════════════════
// SCREEN · TRADERECON — the scenario scanner
//
// The v0.8 scanner's shape (universe table, live prices, batch / full /
// auto scans, three-state sort) with v0.9's content: per-pair eligibility
// pips for every registry scenario instead of a conviction score. A pip is a
// claim about ONE closed bar; the BAR column says which, and a pip is only
// called a SIGNAL when the scenario is on the paper book, the geometry clears
// its floor, and — for anything but 4h on the nine majors — it is flagged as
// untested, because that is where the forward evidence ends.
// ══════════════════════════════════════════════════════════════════

import { html, render, repaint, keepFocus } from '../lib/html.js';
import { answerSlot, setAnswer } from '../lib/answer.js';
import { createPrefs } from '../lib/prefs.js';
import { px, utc, ago } from '../lib/format.js';
import { appState } from '../app-state.js';
import { openMiniTickerStream, fetchTickers24h, usedWeight, WEIGHT_LIMIT_1M } from '../../adapters/binance.js';
import { getUniverse } from '../universe.js';
import { CancelledError } from '../../adapters/queue.js';
import { lastClosedOpen } from '../recon/scanner.js';
import { scanQueue, scanner as sharedScanner } from '../scan-service.js';
import { PIP, PIP_GLYPH, STATUS_TEXT, isRefused, isSetup, pipTitle } from '../recon/pips.js';
import { isBeyondStop, roomText } from '../recon/min-risk.js';
import { scanResult } from '../recon/result.js';
import { SCENARIOS } from '../../scenarios/registry.js';
import { BOOK, BOOK_RUNS } from '../../paper/book-end.js';

const TFS = ['15m', '1h', '4h', '1d'];
const BOOK_TF = BOOK.tf, BOOK_TF_TITLE = BOOK_RUNS ? 'The paper book’s timeframe' : 'The timeframe paper-v1 was tested on, until it ended';
const FALLBACK_BOOK = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'DOGEUSDT'];
const SCOPES = { book: BOOK_RUNS ? 'BOOK · 9 MAJORS' : '9 MAJORS', top50: 'TOP 50 BY VOLUME', top100: 'TOP 100 BY VOLUME', all: 'ALL USDT-M' };
const SETUP = BOOK_RUNS ? 'PAPER SIGNAL' : 'S1 / S2 SETUP';
const FILTERS = { all: 'ALL ROWS', signal: SETUP, S2: 'S2 ELIGIBLE', S1: 'S1 ELIGIBLE', eligible: 'ANY ELIGIBLE', vetoed: 'VETOED ONLY', unscanned: 'NOT SCANNED' };
const BATCH = 25;
const COLS = 10 + SCENARIOS.length;
const NOT_TAKEN = ['SKIPPED', 'EXPIRED'];   // ledger statuses that never became a position
const RELOAD_MS = 20_000;                  // a pair list that failed to load is tried again
const store = createPrefs('ss.recon.prefs.v1');

const compactVol = (v) => !Number.isFinite(v) ? '—' : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`;
const fundPct = (f) => (Number.isFinite(f) ? `${(f * 100).toFixed(4)}%` : '—');
const signedPct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%` : '—');
const cls = (v) => (!Number.isFinite(v) || v === 0 ? 'dim' : v > 0 ? 'pos' : 'neg');

export function mountTradeRecon(root) {
  const prefs = store.load();
  const st = {
    tf: TFS.includes(prefs.tf) ? prefs.tf : BOOK_TF,
    scope: SCOPES[prefs.scope] ? prefs.scope : 'book',
    filter: FILTERS[prefs.filter] ? prefs.filter : 'all',
    search: '', sortCol: 'rank', sortDir: 1, expanded: null,
    auto: !!prefs.auto, ws: 'off', run: null,
  };
  const persist = () => store.save({ tf: st.tf, scope: st.scope, filter: st.filter, auto: st.auto });

  let universe = [];
  const bySym = new Map();
  const queue = scanQueue;                 // shared with the Predictive Engine (src/ui/scan-service.js)
  const scanner = sharedScanner;
  const inflight = new Set();
  const failures = new Map();              // `symbol|tf` → error text, until a scan of it succeeds
  let runToken = 0, closeWs = null, lastSeenClose = lastClosedOpen(st.tf);
  let loading = false, loadError = null, loadTriedAt = 0, lastPriceAt = 0;
  let closed = false;                      // set by teardown
  let held = false;                        // a pointer is down: don't replace what it is pressing

  root.className = 'screen';
  render(root, html`
    <div class="module-header answer-header">
      <div class="mh-left" title="Scenario scanner · Binance USDT-M · one closed bar per pair">
        <span class="mh-icon">◈</span><span class="mh-title">TRADERECON</span>
      </div>
      ${answerSlot()}
    </div>
    <div class="module-toolbar">
      <div class="toolbar-filters">
        <select class="filter-sel" data-scope aria-label="Scope">${Object.entries(SCOPES).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
        <select class="filter-sel" data-filter aria-label="Rows to show">${Object.entries(FILTERS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
        <input class="search-box" data-search aria-label="Search pair" placeholder="Search pair…" spellcheck="false" autocomplete="off"/>
      </div>
      <div class="tf-selector" role="group" aria-label="Timeframe"><span class="tf-label">TF</span>
        ${TFS.map(tf => html`<button class="tf-btn" data-tf="${tf}" title="${tf === BOOK_TF ? BOOK_TF_TITLE : 'Untested: no forward evidence on this timeframe'}">${tf.toUpperCase()}</button>`)}
      </div>
      <div class="toolbar-group">
        <button class="btn-primary recon-scan" data-act="scan"></button>
        <button class="btn-ghost" data-act="batch" title="The next ${BATCH} pairs of the whole universe that are not read on this bar, by volume rank">SCAN +${BATCH}</button>
        <button class="btn-ghost" data-act="stop" title="Cancel the running scan">STOP</button>
        <button class="btn-ghost" data-act="auto"></button>
      </div>
      <button class="btn-ghost toolbar-spacer" data-act="universe" title="Load the USDT-M pair list again">↺ RELOAD PAIRS</button>
    </div>
    <div class="table-wrap recon-wrap">
      <table class="data-table recon-table">
        <thead><tr data-head></tr></thead>
        <tbody data-body></tbody>
      </table>
    </div>
    <div class="recon-foot">
      <div class="recon-legend" data-legend></div>
      <div class="recon-meters" data-meters></div>
    </div>
    <div class="module-log" data-log></div>`);

  const $ = (s) => root.querySelector(s);
  const tbody = $('[data-body]'), logEl = $('[data-log]');

  // ── log ─────────────────────────────────────────────────────────
  function log(msg, kind = 'log-info') {
    const line = document.createElement('div');
    line.className = 'log-line';
    const ts = document.createElement('span'); ts.className = 'log-ts'; ts.textContent = new Date().toISOString().slice(11, 19);
    const tx = document.createElement('span'); tx.className = kind; tx.textContent = msg;
    line.append(ts, tx);
    logEl.append(line);
    while (logEl.childElementCount > 200) logEl.firstElementChild.remove();
    logEl.scrollTop = logEl.scrollHeight;
  }

  // ── data views ──────────────────────────────────────────────────
  const bookSet = () => new Set(appState.get().ledger.data?.book?.symbols ?? FALLBACK_BOOK);
  const recOf = (sym) => scanner.get(sym, st.tf);
  const fresh = (sym) => scanner.isFresh(recOf(sym));
  const hasPip = (rec, pred) => !!rec && rec.pips.some(pred);
  const failureOf = (sym) => failures.get(`${sym}|${st.tf}`) ?? null;
  const barText = () => utc(lastClosedOpen(st.tf)).slice(5);

  function scopeRows() {
    if (st.scope === 'book') { const b = bookSet(); return universe.filter(u => b.has(u.symbol)); }
    if (st.scope === 'top50') return universe.slice(0, 50);
    if (st.scope === 'top100') return universe.slice(0, 100);
    return universe;
  }

  function searchedRows() {
    const q = st.search.trim().toUpperCase();
    return q ? scopeRows().filter(u => u.symbol.includes(q)) : scopeRows();
  }

  function visibleRows() {
    let rows = searchedRows();
    const f = st.filter;
    if (f !== 'all') {
      rows = rows.filter(u => {
        const rec = recOf(u.symbol);
        if (f === 'unscanned') return !fresh(u.symbol);
        if (!rec) return false;
        if (f === 'signal') return hasPip(rec, isSetup);
        if (f === 'eligible') return hasPip(rec, p => p.pip === PIP.SIGNAL || p.pip === PIP.RESEARCH || p.pip === PIP.LOWRISK);
        if (f === 'vetoed') return hasPip(rec, p => p.pip === PIP.VETOED);
        return hasPip(rec, p => p.code === f && (p.pip === PIP.SIGNAL || p.pip === PIP.RESEARCH || p.pip === PIP.SUBR || p.pip === PIP.LOWRISK));
      });
    }
    const key = {
      rank: u => u.rank, symbol: u => u.symbol, price: u => u.price, chg: u => u.chgPct, vol: u => u.quoteVol, funding: u => u.funding ?? -Infinity,
      signal: u => { const r = recOf(u.symbol); return r ? r.pips.reduce((n, p) => n + (isSetup(p) ? 100 : isRefused(p) ? 10 : p.pip === PIP.RESEARCH ? 1 : 0), 0) : -1; },
      bar: u => recOf(u.symbol)?.scannedAt ?? 0,
    }[st.sortCol] ?? (u => u.rank);
    return [...rows].sort((a, b) => {
      const av = key(a), bv = key(b);
      return st.sortDir * (typeof av === 'string' ? av.localeCompare(bv) : av - bv);
    });
  }

  // ── rendering ───────────────────────────────────────────────────
  let raf = 0;
  const renderSoon = () => { if (!raf && !held && !closed) raf = requestAnimationFrame(() => { raf = 0; renderAll(); }); };

  function renderAll() {
    renderToolbar();
    renderResult();
    renderMeters();
    renderHead();
    renderTable();
  }

  function setBlocked(btn, blocked) { btn.setAttribute('aria-disabled', String(!!blocked)); }

  function renderToolbar() {
    root.querySelectorAll('.tf-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tf === st.tf);
      b.setAttribute('aria-pressed', String(b.dataset.tf === st.tf));
    });
    $('[data-scope]').value = st.scope;
    $('[data-filter]').value = st.filter;
    const auto = $('[data-act="auto"]');
    auto.textContent = `AUTO: ${st.auto ? 'ON' : 'OFF'}`;
    auto.classList.toggle('on', st.auto);
    auto.setAttribute('aria-pressed', String(st.auto));
    auto.title = 'Rescan already-scanned pairs in scope when a new bar closes on this timeframe';
    const n = searchedRows().length;
    const scanBtn = $('[data-act="scan"]');
    scanBtn.textContent = st.run ? `SCANNING ${st.run.done}/${st.run.total}` : `SCAN ${universe.length ? `${n} ` : ''}${n === 1 ? 'PAIR' : 'PAIRS'}`;
    scanBtn.title = 'Read every pair of the scope and search on the newest closed bar. Pairs already read on it cost no request.';
    setBlocked(scanBtn, st.run || !n);
    setBlocked($('[data-act="batch"]'), st.run || !universe.length);
    setBlocked($('[data-act="stop"]'), !st.run);
    setBlocked($('[data-act="universe"]'), loading);
  }

  // The answer: is there a paper signal on this bar, and what does it rest on?
  function renderResult() {
    const book = bookSet();
    const res = scanResult({
      loaded: universe.length > 0, loadError, symbols: scopeRows().map(u => u.symbol), recOf, isFresh: scanner.isFresh,
      inBook: (s) => book.has(s), failedOf: failureOf, run: st.run, tf: st.tf, bookTf: BOOK_TF, bar: barText(),
    });
    // A signal the ledger already settled says so here: SKIPPED means the sleeve held that pair.
    const status = (s) => s.kind === 'signal' ? loggedStatus(s.code, s.symbol, recOf(s.symbol)?.barOpen) : null;
    const word = (s) => ({ refused: s.beyond ? 'entry beyond stop' : BOOK_RUNS ? 'refused' : 'below minimum risk', outside: 'outside the book', untested: 'untested', research: 'research only' })[s.kind] ?? status(s)?.toLowerCase();
    const setups = res.setups.slice(0, 6);
    setAnswer(root, { kind: res.kind, head: res.head, body: html`
      ${setups.map(s => html`<button class="answer-setup is-${NOT_TAKEN.includes(status(s)) ? 'settled' : s.kind}" data-wd="${s.symbol}" data-k="res:${s.symbol}:${s.code}" title="Open ${s.symbol} in Watchdog">${s.symbol} <b>${s.code}</b> <span class="${s.dir === 'LONG' ? 'long' : 'short'}">${s.dir}</span>${word(s) && html` · ${word(s)}`}</button>`)}
      ${res.setups.length > setups.length && html`<span class="answer-detail">and ${res.setups.length - setups.length} more</span>`}
      <span class="answer-detail">${res.detail}</span>
      ${res.action === 'retry' && html`<button class="btn-ghost" data-act="retry" data-k="res:retry">RETRY FAILED</button>`}
      ${res.action === 'reload' && html`<button class="btn-ghost" data-act="universe" data-k="res:reload">RETRY NOW</button>`}` });
  }

  // How the data gets here: the price feed, the request queue, the rate limit.
  function renderMeters() {
    const w = usedWeight();
    const age = Date.now() - lastPriceAt;
    const [dot, text] = st.ws === 'live' ? ['live', 'PRICES LIVE']
      : !lastPriceAt ? [st.ws === 'error' ? 'error' : 'connecting', 'PRICES CONNECTING']
      : age < 45_000 ? ['connecting', 'PRICES EVERY 30 S']
      : ['error', `PRICES OLD · ${ago(lastPriceAt).toUpperCase()}`];
    repaint($('[data-meters]'), html`
      <span class="ws-status-chip"><span class="ws-dot ${dot}"></span><span class="toolbar-note">${text}</span></span>
      <span class="toolbar-note" title="Requests running and waiting">QUEUE <b>${queue.active} · ${queue.pending}</b></span>
      <span class="toolbar-note" title="Request weight used this minute, as Binance reports it">WEIGHT <b>${w ? `${w} / ${WEIGHT_LIMIT_1M}` : 'n/a'}</b></span>`);
  }

  function renderHead() {
    const th = (col, label, extra = '') => {
      const on = st.sortCol === col;
      return html`<th class="sortable ${extra}" aria-sort="${!on ? 'none' : st.sortDir === -1 ? 'descending' : 'ascending'}"><button class="th-sort" data-sort="${col}" data-k="sort:${col}">${label}<span class="tri">${on ? (st.sortDir === -1 ? '↓' : '↑') : ''}</span></button></th>`;
    };
    repaint($('[data-head]'), html`${[
      th('rank', '#', 'num'), th('symbol', 'PAIR', 'pair-th'), th('signal', SETUP),
      SCENARIOS.map(e => html`<th class="pip-th st-${e.status}" title="${e.code} · ${STATUS_TEXT[e.status]} · ${e.note}">${e.code}</th>`),
      html`<th>REGIME</th>`, th('bar', 'BAR'),
      th('price', 'PRICE', 'num'), th('chg', '24H', 'num'), th('vol', 'VOLUME', 'num'), th('funding', 'FUNDING', 'num'), html`<th><span class="sr-only">Actions</span></th>`,
    ]}`);
    const lg = (pip, text, st = '') => html`<span class="lg"><span class="pip pip-${pip} ${st}">${PIP_GLYPH[pip]}</span>${text}</span>`;
    repaint($('[data-legend]'), html`${[
      BOOK_RUNS && lg('signal', 'paper signal'), lg('lowrisk', 'refused: below minimum risk, or entry beyond the stop'), lg('subr', 'below reward floor'),
      lg('research', 'eligible, research only', 'st-parked'), lg('vetoed', 'vetoed'), lg('nodir', 'no direction'), lg('na', 'not on this timeframe'),
    ]}`);
  }

  /** What the ledger did with this exact setup, or null if it is not logged (or not the book's to log). */
  const loggedStatus = (code, sym, barOpen) =>
    (st.tf === BOOK_TF && bookSet().has(sym) && appState.get().ledger.data?.entries?.[`${code}:${sym}:${barOpen}`]?.status) || null;

  function signalCell(u, rec) {
    if (!rec) return html`<span class="dim">not scanned</span>`;
    // A setup the simulator refuses is named here, never as a signal.
    const sigs = rec.pips.filter(p => isSetup(p) || isRefused(p));
    if (!sigs.length) return html`<span class="dim">none</span>`;
    const inBook = bookSet().has(u.symbol);
    return sigs.map(p => {
      const dir = html`<b>${p.code}</b> <span class="${p.dir === 'LONG' ? 'long' : 'short'}">${p.dir === 'LONG' ? '▲' : '▼'} ${p.dir}</span>`;
      const status = loggedStatus(p.code, u.symbol, rec.barOpen);
      const logged = status && html`<span class="tag ${NOT_TAKEN.includes(status) ? '' : 'tag-ok'}" title="This exact signal is in paper/ledger.json">LOGGED · ${status}</span>`;
      // No reward figure here: a tiny risk is what makes it look enormous.
      if (p.pip === PIP.LOWRISK) return html`<span class="sig-chip">${dir} <span class="tag tag-warn" title="${p.summary}">${isBeyondStop(p) ? '⊘ ENTRY BEYOND STOP' : `⊘ BELOW MIN RISK · ${roomText(p.minRisk.roomAtr)} ATR`}</span>${logged}</span>`;
      let tag;
      if (st.tf !== BOOK_TF) tag = html`<span class="tag tag-warn" title="Only ${BOOK_TF} ${BOOK_RUNS ? 'is' : 'was ever'} on the paper book">UNTESTED TF</span>`;
      else if (!BOOK_RUNS) tag = html`<span class="tag" title="No paper book is running">RESEARCH ONLY</span>`;
      else if (!inBook) tag = html`<span class="tag tag-warn" title="The paper book trades the nine majors only">OUTSIDE BOOK</span>`;
      else tag = logged || html`<span class="tag" title="Not in the ledger yet">NOT YET LOGGED</span>`;
      return html`<span class="sig-chip">${dir} ${p.geo.tp2R.toFixed(1)}R ${tag}</span>`;
    });
  }

  function barCell(u, rec, isFresh) {
    if (inflight.has(u.symbol)) return html`<td class="scanning">SCANNING…</td>`;
    const err = !isFresh && failureOf(u.symbol);
    if (err) return html`<td class="failed" title="${err}">FAILED${rec ? ' · OLD BAR' : ''}</td>`;
    if (!rec) return html`<td class="dim">—</td>`;
    return html`<td class="${isFresh ? '' : 'stale'}">${utc(rec.barOpen).slice(5)}${isFresh ? '' : ' · OLD'}</td>`;
  }

  function rowHtml(u, bookSymbols) {
    const rec = recOf(u.symbol);
    const isFresh = fresh(u.symbol);
    const open = st.expanded === u.symbol;
    const pips = rec
      ? rec.pips.map(p => html`<td class="pip-td"><span class="pip pip-${p.pip} st-${p.status} ${isFresh ? '' : 'old'}" title="${pipTitle(p)}">${PIP_GLYPH[p.pip]}</span></td>`)
      : SCENARIOS.map(() => html`<td class="pip-td"><span class="pip pip-none"></span></td>`);
    // In the book scope every row is on the book, so the tag would say nothing.
    const tag = BOOK_RUNS && st.scope !== 'book' && bookSymbols.has(u.symbol) && html`<span class="tag tag-book" title="On the paper book">BOOK</span>`;
    const row = html`
      <tr data-sym="${u.symbol}" class="${open ? 'open' : ''}">
        <td class="num dim">${u.rank}</td>
        <td class="cell-symbol"><button class="row-toggle" data-toggle="${u.symbol}" data-k="row:${u.symbol}" aria-expanded="${open}" title="${open ? 'Close' : 'Open'} the scenario board"><span class="chev" aria-hidden="true">▸</span>${u.symbol}</button>${tag}</td>
        <td class="sig-td">${signalCell(u, rec)}</td>
        ${pips}
        <td>${rec ? `${rec.regime.vol} · ${rec.regime.trend}` : html`<span class="dim">—</span>`}</td>
        ${barCell(u, rec, isFresh)}
        <td class="num" data-f="px">${px(u.price)}</td>
        <td class="num ${cls(u.chgPct)}" data-f="chg">${signedPct(u.chgPct)}</td>
        <td class="num" data-f="vol">${compactVol(u.quoteVol)}</td>
        <td class="num ${cls(u.funding)}">${fundPct(u.funding)}</td>
        <td class="acts"><button class="act-btn act-scan" data-rescan="${u.symbol}" data-k="scan:${u.symbol}" title="Rescan ${u.symbol} now (skips if this bar is already cached)" aria-disabled="${inflight.has(u.symbol)}">SCAN</button><button class="act-btn act-detail" data-wd="${u.symbol}" data-k="wd:${u.symbol}" title="Open ${u.symbol} in Watchdog">WATCHDOG</button></td>
      </tr>`;
    return open ? [row, detailRow(u, rec, isFresh)] : row;
  }

  function detailRow(u, rec, isFresh) {
    if (!rec) {
      const err = failureOf(u.symbol);
      return html`<tr class="detail"><td colspan="${COLS}"><div class="board-head">${u.symbol} · ${st.tf.toUpperCase()} · ${err ? `the scan failed: ${err}` : 'not scanned yet'}</div>
        <button class="btn-ghost" data-rescan="${u.symbol}" data-k="dscan:${u.symbol}">SCAN ${u.symbol}</button></td></tr>`;
    }
    return html`
      <tr class="detail"><td colspan="${COLS}">
        <div class="board-head">SCENARIO BOARD · ${u.symbol} · ${st.tf.toUpperCase()} · bar ${utc(rec.barOpen)} UTC${!isFresh && html` <span class="warn">· OLD BAR</span>`} · close ${px(rec.close)}</div>
        <div class="board">${rec.pips.map(p => html`
          <div class="sc-card st-${p.status} sc-${p.pip}">
            <div class="sc-head"><span class="pip pip-${p.pip} st-${p.status}">${PIP_GLYPH[p.pip]}</span><b>${p.code}</b><span class="sc-status">${STATUS_TEXT[p.status]}</span></div>
            <div class="sc-sum">${p.summary}</div>
            ${p.vetoes.length > 0 && html`<ul class="sc-vetoes">${p.vetoes.map(v => html`<li>✕ ${v}</li>`)}</ul>`}
            ${p.geo && html`<div class="sc-geo">entry ${px(p.geo.entry)} · stop ${px(p.geo.sl)} · target ${px(p.geo.tp2)} · ${p.geo.tp2R.toFixed(2)}R${p.geo.anchor != null ? ` · anchor ${px(p.geo.anchor)}` : ''}</div>`}
          </div>`)}
        </div>
      </td></tr>`;
  }

  function emptyRow() {
    const why = [
      st.search.trim() && `search “${st.search.trim()}”`,
      st.filter !== 'all' && `filter ${FILTERS[st.filter]}`,
    ].filter(Boolean).join(' and ');
    const unread = searchedRows().filter(u => !fresh(u.symbol)).length;
    return html`<tr><td colspan="${COLS}" class="table-empty">
      ${why ? `No pair in this scope matches ${why}.` : 'No pairs in this scope.'}${st.filter !== 'all' && st.filter !== 'unscanned' && unread > 0 ? ` ${unread} not read on this bar yet.` : ''}
      ${why && html`<button class="btn-ghost" data-act="clear" data-k="clear">SHOW ALL ROWS</button>`}</td></tr>`;
  }

  // What a row shows apart from its live prices (patchPrices keeps those). While a
  // scan runs only the rows that changed are replaced: repainting all 517 for each
  // finished pair costs about 200 ms and flickers under the pointer.
  let shown = { table: '', rows: new Map() };
  let ledgerSeen = null, universeSeen = null, dataRev = 0;
  function rowState(sym) {
    const rec = recOf(sym);
    return [rec?.scannedAt, rec?.barOpen, scanner.isFresh(rec), inflight.has(sym), st.expanded === sym, failureOf(sym)].join('|');
  }

  function renderTable() {
    if (!universe.length) {
      shown = { table: '', rows: new Map() };
      render(tbody, html`<tr><td colspan="${COLS}" class="table-empty">${loadError ? 'No pair list, so there is nothing to show yet.' : 'Loading the pair list…'}</td></tr>`);
      return;
    }
    const rows = visibleRows();
    const b = bookSet();
    const ledger = appState.get().ledger.data;
    if (ledger !== ledgerSeen || universe !== universeSeen) { ledgerSeen = ledger; universeSeen = universe; dataRev++; }
    const table = [dataRev, st.tf, st.scope, ...rows.map(u => u.symbol)].join(' ');
    const states = new Map(rows.map(u => [u.symbol, rowState(u.symbol)]));
    if (!rows.length || table !== shown.table) {
      keepFocus(tbody, () => render(tbody, html`${rows.length ? rows.map(u => rowHtml(u, b)) : emptyRow()}`));
    } else {
      const changed = rows.filter(u => states.get(u.symbol) !== shown.rows.get(u.symbol));
      if (changed.length) keepFocus(tbody, () => changed.forEach(u => replaceRow(u, b)));
    }
    shown = { table, rows: states };
  }

  function replaceRow(u, bookSymbols) {
    const tr = tbody.querySelector(`tr[data-sym="${CSS.escape(u.symbol)}"]`);
    if (tr.nextElementSibling?.classList.contains('detail')) tr.nextElementSibling.remove();
    const t = document.createElement('tbody');
    render(t, html`${rowHtml(u, bookSymbols)}`);
    tr.replaceWith(...t.children);
  }

  // Live prices patch cells in place — a full re-render every second would
  // fight hover and scrolling on a 500-row table.
  let pricesDirty = false, lastPoll = 0, warnedWs = false;
  function applyTickers(ts) {
    for (const t of ts) {
      const u = bySym.get(t.symbol);
      if (!u) continue;
      u.price = t.price; u.quoteVol = t.quoteVol;
      u.chgPct = t.open ? ((t.price - t.open) / t.open) * 100 : u.chgPct;
    }
    pricesDirty = true;
    lastPriceAt = Date.now();
  }
  function patchPrices() {
    if (!pricesDirty || held) return;
    pricesDirty = false;
    for (const tr of tbody.querySelectorAll('tr[data-sym]')) {
      const u = bySym.get(tr.dataset.sym);
      if (!u) continue;
      tr.querySelector('[data-f="px"]').textContent = px(u.price);
      const chg = tr.querySelector('[data-f="chg"]');
      chg.textContent = signedPct(u.chgPct);
      chg.className = `num ${cls(u.chgPct)}`;
      tr.querySelector('[data-f="vol"]').textContent = compactVol(u.quoteVol);
    }
  }

  // ── actions ─────────────────────────────────────────────────────
  async function loadUniverse(force = false) {
    if (loading) return;
    loading = true;
    loadTriedAt = Date.now();
    const first = !universe.length;
    if (!loadError) log('Loading the USDT-M perpetual universe…');
    renderSoon();
    try {
      universe = await getUniverse({ force });
      loadError = null;
      bySym.clear();
      for (const u of universe) bySym.set(u.symbol, u);
      log(`Universe: ${universe.length} trading perpetuals`, 'log-ok');
      if (closed) return;
      if (!closeWs) closeWs = openMiniTickerStream({
        onTickers: applyTickers,
        onStatus: (s) => {
          if (closed) return;
          st.ws = s;
          renderMeters();
          if ((s === 'stale' || s === 'error') && !warnedWs) { warnedWs = true; log('Price stream not delivering — prices fall back to REST polling every 30s', 'log-warn'); }
          if (s === 'live' && warnedWs) { warnedWs = false; log('Price stream live', 'log-ok'); }
        },
      });
      if (first && st.scope === 'book') scanList(scopeRows().map(u => u.symbol), BOOK_RUNS ? 'Book scan' : 'Majors scan');
    } catch (e) {
      // A reload that fails leaves the pairs and pips that are already here.
      if (e.message !== loadError) log(`Universe load failed: ${e.message}${universe.length ? ' — keeping the list already loaded' : ''}`, 'log-err');
      loadError = e.message;
    } finally {
      loading = false;
      renderSoon();
    }
  }

  /** One pair: scan, and remember a failure until a later scan of it succeeds. */
  async function scanPair(sym, tf) {
    inflight.add(sym);
    renderSoon();
    try {
      const res = await scanner.scan(sym, tf);
      failures.delete(`${sym}|${tf}`);
      return res.cached ? 'cached' : 'fetched';
    } catch (e) {
      if (e instanceof CancelledError) return 'cancelled';
      failures.set(`${sym}|${tf}`, e.message);
      log(`${sym}: ${e.message}`, 'log-err');
      return 'failed';
    } finally {
      inflight.delete(sym);
      renderSoon();
    }
  }

  /** The row's own button. It never replaces a scan that is running. */
  async function rescanOne(sym) {
    const how = await scanPair(sym, st.tf);
    if (how === 'cached') log(`${sym}: already read on this bar`);
    else if (how === 'fetched') log(`${sym}: read`, 'log-ok');
  }

  async function scanList(symbols, label) {
    if (!symbols.length) { log(`${label}: nothing to scan`, 'log-warn'); return; }
    const token = ++runToken;
    const tf = st.tf;
    st.run = { label, done: 0, total: symbols.length };
    log(`${label}: ${symbols.length} pair(s) on ${tf}`);
    const n = { fetched: 0, cached: 0, failed: 0, cancelled: 0 };
    renderSoon();
    await Promise.all(symbols.map(async (sym) => {
      n[await scanPair(sym, tf)]++;
      if (st.run && token === runToken) st.run.done++;
    }));
    if (token !== runToken) return;
    st.run = null;
    const sig = symbols.filter(s => hasPip(scanner.get(s, tf), isSetup));
    log(`${label} done — ${n.fetched} analysed · ${n.cached} from cache${n.failed ? ` · ${n.failed} failed` : ''} · ${BOOK_RUNS ? 'paper signals' : 'S1 / S2 setups'}: ${sig.length ? sig.join(', ') : 'none'}`, sig.length ? 'log-ok' : 'log-info');
    renderSoon();
  }

  function stop() {
    if (!st.run) return;
    runToken++;
    const dropped = queue.clear();
    st.run = null;
    log(`Stopped — ${dropped} queued request(s) cancelled`, 'log-warn');
    renderSoon();
  }

  const toggleRow = (sym) => { st.expanded = st.expanded === sym ? null : sym; renderSoon(); };

  root.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, tr[data-sym]');
    if (!t || t.getAttribute('aria-disabled') === 'true') return;
    const act = t.dataset.act;
    if (act === 'universe') loadUniverse(true);
    else if (t.dataset.wd) location.hash = `#/watchdog/${t.dataset.wd}/${st.tf}`;
    else if (act === 'scan') { if (st.run) return; scanList(searchedRows().map(u => u.symbol), 'Scope scan'); }
    else if (act === 'batch') {
      if (st.run) return;
      scanList(universe.filter(u => !fresh(u.symbol)).slice(0, BATCH).map(u => u.symbol), `Batch +${BATCH}`);
    }
    else if (act === 'retry') { if (st.run) return; scanList(scopeRows().map(u => u.symbol).filter(s => failureOf(s) && !fresh(s)), 'Retry'); }
    else if (act === 'clear') { st.search = ''; $('[data-search]').value = ''; st.filter = 'all'; persist(); renderSoon(); $('[data-search]').focus(); }
    else if (act === 'stop') stop();
    else if (act === 'auto') { st.auto = !st.auto; persist(); log(`Auto-rescan ${st.auto ? 'ON — scanned pairs refresh when a new bar closes' : 'OFF'}`); renderToolbar(); }
    else if (t.dataset.tf) {
      if (t.dataset.tf === st.tf) return;
      st.tf = t.dataset.tf; lastSeenClose = lastClosedOpen(st.tf); persist();
      log(`Timeframe ${st.tf}${st.tf === BOOK_TF ? '' : ' — untested, research only'}`, st.tf === BOOK_TF ? 'log-info' : 'log-warn');
      renderSoon();
    }
    else if (t.dataset.rescan) rescanOne(t.dataset.rescan);
    else if (t.dataset.sort) {
      const col = t.dataset.sort;
      if (st.sortCol !== col) { st.sortCol = col; st.sortDir = -1; }
      else if (st.sortDir === -1) st.sortDir = 1;
      else { st.sortCol = 'rank'; st.sortDir = 1; }
      renderSoon();
    }
    else if (t.dataset.toggle) toggleRow(t.dataset.toggle);
    else if (t.dataset.sym) toggleRow(t.dataset.sym);
  });

  // ↑ ↓ move along the rows in the column that has focus; Escape closes the open board.
  tbody.addEventListener('keydown', (ev) => {
    const kind = ev.target.dataset?.k?.split(':')[0];
    if (ev.key === 'Escape' && st.expanded) { toggleRow(st.expanded); return; }
    if (!['row', 'scan', 'wd'].includes(kind) || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return;
    ev.preventDefault();
    const col = [...tbody.querySelectorAll(`[data-k^="${kind}:"]`)];
    const next = col[col.indexOf(ev.target) + (ev.key === 'ArrowDown' ? 1 : -1)];
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: 'nearest' });
  });

  // A repaint between press and release would swallow the click, so it waits.
  // Only for the parts that repaint, and never for longer than a second: a native
  // menu or a release outside the window may not report the pointer going up.
  let heldTimer = 0;
  const release = () => { clearTimeout(heldTimer); if (held) heldTimer = setTimeout(() => { held = false; if (!closed) renderSoon(); }, 0); };
  root.addEventListener('pointerdown', (ev) => {
    if (!ev.target.closest('[data-head], [data-body], [data-answer]')) return;
    held = true;
    clearTimeout(heldTimer);
    heldTimer = setTimeout(release, 1000);
  });
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  $('[data-search]').addEventListener('input', (ev) => { st.search = ev.target.value; renderSoon(); });
  $('[data-scope]').addEventListener('change', (ev) => { st.scope = ev.target.value; persist(); renderSoon(); });
  $('[data-filter]').addEventListener('change', (ev) => { st.filter = ev.target.value; persist(); renderSoon(); });

  // Once a second: live-price patch, chip refresh, and the auto-rescan trigger.
  const tick = setInterval(() => {
    // REST price fallback while the stream is not delivering (weight 40 / 30s).
    if (universe.length && st.ws !== 'live' && Date.now() - lastPoll > 30_000) {
      lastPoll = Date.now();
      fetchTickers24h().then(applyTickers).catch(e => log(`Price poll failed: ${e.message}`, 'log-warn'));
    }
    if (!universe.length && loadError && Date.now() - loadTriedAt > RELOAD_MS) loadUniverse(true);
    patchPrices();
    if (!held) { renderResult(); renderMeters(); }
    const lc = lastClosedOpen(st.tf);
    if (lc !== lastSeenClose) {
      lastSeenClose = lc;
      log(`New ${st.tf} bar closed (${utc(lc + 0)} open)`);
      if (st.auto && !st.run) {
        const stale = scopeRows().map(u => u.symbol).filter(s => recOf(s) && !fresh(s));
        if (stale.length) setTimeout(() => scanList(stale, 'Auto-rescan'), 3000);   // let the exchange publish the bar
      }
      renderSoon();
    }
  }, 1000);
  const unsub = appState.subscribe(() => renderSoon());   // ledger arrives → LOGGED tags, book scope

  renderAll();
  loadUniverse();

  return () => {
    closed = true;
    removeEventListener('pointerup', release);
    removeEventListener('pointercancel', release);
    runToken++;
    queue.clear();
    clearInterval(tick);
    cancelAnimationFrame(raf);
    unsub();
    closeWs?.();
  };
}
