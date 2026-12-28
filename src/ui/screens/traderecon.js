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

import { html, render } from '../lib/html.js';
import { px, utc, ago } from '../lib/format.js';
import { appState } from '../app-state.js';
import { openMiniTickerStream, fetchTickers24h, usedWeight, WEIGHT_LIMIT_1M } from '../../adapters/binance.js';
import { getUniverse } from '../universe.js';
import { CancelledError } from '../../adapters/queue.js';
import { lastClosedOpen } from '../recon/scanner.js';
import { scanQueue, scanner as sharedScanner } from '../scan-service.js';
import { PIP, PIP_GLYPH, STATUS_TEXT, pipTitle } from '../recon/pips.js';
import { roomText } from '../recon/min-risk.js';
import { SCENARIOS, STATUS } from '../../scenarios/registry.js';

const TFS = ['15m', '1h', '4h', '1d'];
const BOOK_TF = '4h';
const FALLBACK_BOOK = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'DOGEUSDT'];
const SCOPES = { book: 'BOOK · 9 MAJORS', top50: 'TOP 50 BY VOL', top100: 'TOP 100 BY VOL', all: 'ALL USDT-M' };
const FILTERS = { all: 'ALL ROWS', signal: 'PAPER SIGNAL', S2: 'S2 ELIGIBLE', S1: 'S1 ELIGIBLE', eligible: 'ANY ELIGIBLE', vetoed: 'VETOED ONLY', unscanned: 'NOT SCANNED' };
const BATCH = 25;
const COLS = 10 + SCENARIOS.length;
const PREFS_KEY = 'ss.recon.prefs.v1';

function loadPrefs() { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) ?? {}; } catch { return {}; } }
function savePrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* storage blocked */ } }

const compactVol = (v) => !Number.isFinite(v) ? '—' : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`;
const fundPct = (f) => (Number.isFinite(f) ? `${(f * 100).toFixed(4)}%` : '—');
const signedPct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%` : '—');
const cls = (v) => (!Number.isFinite(v) || v === 0 ? 'dim' : v > 0 ? 'pos' : 'neg');

export function mountTradeRecon(root) {
  const prefs = loadPrefs();
  const st = {
    tf: TFS.includes(prefs.tf) ? prefs.tf : BOOK_TF,
    scope: SCOPES[prefs.scope] ? prefs.scope : 'book',
    filter: FILTERS[prefs.filter] ? prefs.filter : 'all',
    search: '', sortCol: 'rank', sortDir: 1, expanded: null,
    auto: !!prefs.auto, ws: 'off', run: null,
  };
  const persist = () => savePrefs({ tf: st.tf, scope: st.scope, filter: st.filter, auto: st.auto });

  let universe = [];
  const bySym = new Map();
  const queue = scanQueue;                 // shared with the Predictive Engine (src/ui/scan-service.js)
  const scanner = sharedScanner;
  const inflight = new Set();
  let runToken = 0, closeWs = null, lastSeenClose = lastClosedOpen(st.tf);

  root.className = 'screen';
  render(root, html`
    <div class="module-header">
      <div class="mh-left">
        <span class="mh-icon">◈</span><span class="mh-title">TRADERECON</span>
        <span class="mh-sub">Scenario scanner · Binance USDT-M · one closed bar per pair</span>
      </div>
      <div class="mh-right"><div class="ctx-chips" data-chips></div></div>
    </div>
    <div class="module-toolbar">
      <button class="btn-ghost" data-act="universe">↺ UNIVERSE</button>
      <button class="btn-primary" data-act="scan">◈ SCAN SCOPE</button>
      <button class="btn-ghost" data-act="batch">⚡ SCAN +${BATCH}</button>
      <button class="btn-ghost" data-act="stop">■ STOP</button>
      <button class="btn-ghost" data-act="auto"></button>
      <div class="tf-selector"><span class="tf-label">TF</span>
        ${TFS.map(tf => html`<button class="tf-btn" data-tf="${tf}" title="${tf === BOOK_TF ? 'The paper book’s timeframe' : 'Untested: no forward evidence on this timeframe'}">${tf.toUpperCase()}</button>`)}
      </div>
      <div class="toolbar-filters">
        <input class="search-box" data-search placeholder="Search pair…" spellcheck="false" autocomplete="off"/>
        <select class="filter-sel" data-scope>${Object.entries(SCOPES).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
        <select class="filter-sel" data-filter>${Object.entries(FILTERS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
      </div>
      <span class="ws-status-chip"><span class="ws-dot" data-wsdot></span><span class="toolbar-note" data-wslabel>WS OFF</span></span>
    </div>
    <div class="recon-legend" data-legend></div>
    <div class="recon-banner" data-banner hidden></div>
    <div class="table-wrap recon-wrap">
      <table class="data-table recon-table">
        <thead><tr data-head></tr></thead>
        <tbody data-body><tr><td colspan="${COLS}" class="table-empty">Loading the universe…</td></tr></tbody>
      </table>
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

  function scopeRows() {
    if (st.scope === 'book') { const b = bookSet(); return universe.filter(u => b.has(u.symbol)); }
    if (st.scope === 'top50') return universe.slice(0, 50);
    if (st.scope === 'top100') return universe.slice(0, 100);
    return universe;
  }

  function visibleRows() {
    let rows = scopeRows();
    const q = st.search.trim().toUpperCase();
    if (q) rows = rows.filter(u => u.symbol.includes(q));
    const f = st.filter;
    if (f !== 'all') {
      rows = rows.filter(u => {
        const rec = recOf(u.symbol);
        if (f === 'unscanned') return !fresh(u.symbol);
        if (!rec) return false;
        if (f === 'signal') return hasPip(rec, p => p.pip === PIP.SIGNAL);
        if (f === 'eligible') return hasPip(rec, p => p.pip === PIP.SIGNAL || p.pip === PIP.RESEARCH || p.pip === PIP.LOWRISK);
        if (f === 'vetoed') return hasPip(rec, p => p.pip === PIP.VETOED);
        return hasPip(rec, p => p.code === f && (p.pip === PIP.SIGNAL || p.pip === PIP.RESEARCH || p.pip === PIP.SUBR || p.pip === PIP.LOWRISK));
      });
    }
    const key = {
      rank: u => u.rank, symbol: u => u.symbol, price: u => u.price, chg: u => u.chgPct, vol: u => u.quoteVol, funding: u => u.funding ?? -Infinity,
      signal: u => { const r = recOf(u.symbol); return r ? r.pips.filter(p => p.pip === PIP.SIGNAL).length * 10 + r.pips.filter(p => p.pip === PIP.RESEARCH).length : -1; },
      bar: u => recOf(u.symbol)?.scannedAt ?? 0,
    }[st.sortCol] ?? (u => u.rank);
    return [...rows].sort((a, b) => {
      const av = key(a), bv = key(b);
      return st.sortDir * (typeof av === 'string' ? av.localeCompare(bv) : av - bv);
    });
  }

  // ── rendering ───────────────────────────────────────────────────
  let raf = 0;
  const renderSoon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderAll(); }); };

  function renderAll() {
    renderToolbar();
    renderChips();
    renderHead();
    renderTable();
  }

  function renderToolbar() {
    root.querySelectorAll('.tf-btn').forEach(b => b.classList.toggle('active', b.dataset.tf === st.tf));
    $('[data-scope]').value = st.scope;
    $('[data-filter]').value = st.filter;
    const auto = $('[data-act="auto"]');
    auto.textContent = `AUTO: ${st.auto ? 'ON' : 'OFF'}`;
    auto.classList.toggle('on', st.auto);
    auto.title = 'Rescan already-scanned pairs in scope when a new bar closes on this timeframe';
    const scanBtn = $('[data-act="scan"]');
    scanBtn.textContent = st.run ? `◈ ${st.run.done}/${st.run.total}` : '◈ SCAN SCOPE';
    const banner = $('[data-banner]');
    banner.hidden = st.tf === BOOK_TF;
    if (!banner.hidden) banner.textContent = `UNTESTED TIMEFRAME · ${st.tf.toUpperCase()} — the paper book and all forward evidence are 4h on the nine majors. Pips here are research, not signals.`;
    const dot = $('[data-wsdot]');
    dot.className = `ws-dot ${st.ws === 'live' ? 'live' : st.ws === 'error' || st.ws === 'stale' ? 'error' : st.ws === 'off' ? '' : 'connecting'}`;
    $('[data-wslabel]').textContent = `WS ${st.ws.toUpperCase()}${st.ws !== 'live' && universe.length ? ' · REST 30s' : ''}`;
  }

  function renderChips() {
    const rows = scopeRows();
    const scanned = rows.filter(u => fresh(u.symbol)).length;
    const signals = rows.filter(u => hasPip(recOf(u.symbol), p => p.pip === PIP.SIGNAL)).length;
    const w = usedWeight();
    const chip = (l, v, c = '') => html`<div class="ctx-chip"><span class="cc-lbl">${l}</span><span class="cc-val ${c}">${v}</span></div>`;
    render($('[data-chips]'), [
      chip('SCOPE', `${rows.length} / ${universe.length || '—'}`),
      chip('SCANNED', `${scanned} @ ${st.tf.toUpperCase()}`),
      chip('PAPER SIGNALS', signals, signals ? 'pos' : ''),
      chip('BAR', utc(lastClosedOpen(st.tf)).slice(5)),
      chip('QUEUE', `${queue.active} · ${queue.pending}`),
      chip('WEIGHT', w ? `${w} / ${WEIGHT_LIMIT_1M}` : 'n/a'),
    ]);
  }

  function renderHead() {
    const th = (col, label, extra = '') => html`<th class="sortable ${extra}" data-sort="${col}">${label}<span class="tri">${st.sortCol === col ? (st.sortDir === -1 ? ' ↓' : ' ↑') : ''}</span></th>`;
    render($('[data-head]'), [
      th('rank', '#', 'num'), th('symbol', 'PAIR'), th('price', 'PRICE', 'num'), th('chg', '24H', 'num'),
      th('vol', 'VOLUME', 'num'), th('funding', 'FUNDING', 'num'),
      SCENARIOS.map(e => html`<th class="pip-th st-${e.status}" title="${e.code} · ${STATUS_TEXT[e.status]} · ${e.note}">${e.code}</th>`),
      th('signal', 'PAPER SIGNAL'), html`<th>REGIME</th>`, th('bar', 'BAR'), html`<th></th>`,
    ]);
    render($('[data-legend]'), html`
      <span class="lg"><span class="pip pip-signal">${PIP_GLYPH.signal}</span>paper signal</span>
      <span class="lg"><span class="pip pip-research st-parked">${PIP_GLYPH.research}</span>eligible · research only</span>
      <span class="lg"><span class="pip pip-subr">${PIP_GLYPH.subr}</span>eligible · below reward floor</span>
      <span class="lg"><span class="pip pip-lowrisk">${PIP_GLYPH.lowrisk}</span>below minimum risk · paper book refuses it</span>
      <span class="lg"><span class="pip pip-vetoed">${PIP_GLYPH.vetoed}</span>vetoed</span>
      <span class="lg"><span class="pip pip-nodir">${PIP_GLYPH.nodir}</span>no direction</span>
      <span class="lg"><span class="pip pip-na">${PIP_GLYPH.na}</span>tf n/a</span>
      <span class="lg dim">Hover a pip for its vetoes · click a row for the scenario board · no score column by design</span>`);
  }

  function signalCell(u, rec) {
    if (!rec) return html`<span class="dim">—</span>`;
    // A paper setup below the minimum risk is named here, never as a signal.
    const sigs = rec.pips.filter(p => p.pip === PIP.SIGNAL || (p.pip === PIP.LOWRISK && p.status === STATUS.PAPER));
    if (!sigs.length) return html`<span class="dim">none</span>`;
    const ledger = appState.get().ledger.data;
    const inBook = bookSet().has(u.symbol);
    return sigs.map(p => {
      const dir = html`<b>${p.code}</b> <span class="${p.dir === 'LONG' ? 'long' : 'short'}">${p.dir === 'LONG' ? '▲' : '▼'} ${p.dir}</span>`;
      const e = st.tf === BOOK_TF && inBook ? ledger?.entries?.[`${p.code}:${u.symbol}:${rec.barOpen}`] : null;
      const logged = e && html`<span class="tag tag-ok" title="This exact signal is in paper/ledger.json">LOGGED · ${e.status}</span>`;
      // No reward figure here: a tiny risk is what makes it look enormous.
      if (p.pip === PIP.LOWRISK) return html`<span class="sig-chip">${dir} <span class="tag tag-warn" title="${p.summary}">⊘ BELOW MIN RISK · ${roomText(p.minRisk.roomAtr)} ATR</span>${logged}</span>`;
      let tag;
      if (st.tf !== BOOK_TF) tag = html`<span class="tag tag-warn" title="Only 4h is on the paper book">UNTESTED TF</span>`;
      else if (!inBook) tag = html`<span class="tag tag-warn" title="The paper book trades the nine majors only">OUTSIDE BOOK</span>`;
      else tag = logged || html`<span class="tag" title="Not in the ledger yet — run npm run paper after the bar closes">NOT YET LOGGED</span>`;
      return html`<span class="sig-chip">${dir} ${p.geo.tp2R.toFixed(1)}R ${tag}</span>`;
    });
  }

  function rowHtml(u, bookSymbols) {
    const rec = recOf(u.symbol);
    const isFresh = fresh(u.symbol);
    const busy = inflight.has(u.symbol);
    const open = st.expanded === u.symbol;
    const pips = rec
      ? rec.pips.map(p => html`<td class="pip-td"><span class="pip pip-${p.pip} st-${p.status} ${isFresh ? '' : 'old'}" title="${pipTitle(p)}">${PIP_GLYPH[p.pip]}</span></td>`)
      : SCENARIOS.map(() => html`<td class="pip-td"><span class="pip pip-none"></span></td>`);
    const row = html`
      <tr data-sym="${u.symbol}" class="${open ? 'open' : ''} ${rec ? 'has-rec' : ''}">
        <td class="num dim">${u.rank}</td>
        <td class="cell-symbol">${u.symbol}${bookSymbols.has(u.symbol) && html`<span class="tag tag-book" title="On the paper book">BOOK</span>`}</td>
        <td class="num" data-f="px">${px(u.price)}</td>
        <td class="num ${cls(u.chgPct)}" data-f="chg">${signedPct(u.chgPct)}</td>
        <td class="num" data-f="vol">${compactVol(u.quoteVol)}</td>
        <td class="num ${cls(u.funding)}">${fundPct(u.funding)}</td>
        ${pips}
        <td class="sig-td">${signalCell(u, rec)}</td>
        <td class="dim">${rec ? `${rec.regime.vol} · ${rec.regime.trend}` : '—'}</td>
        <td class="${busy ? 'scanning' : isFresh ? '' : 'stale'}">${busy ? 'SCANNING…' : rec ? `${utc(rec.barOpen).slice(5)}${isFresh ? '' : ' · OLD'}` : '—'}</td>
        <td class="acts"><button class="act-btn act-scan" data-rescan="${u.symbol}" title="Rescan now (skips if this bar is already cached)" ${busy ? 'disabled' : ''}>⟳</button><button class="act-btn act-detail" data-wd="${u.symbol}" title="Open ${u.symbol} in Watchdog">◉</button></td>
      </tr>`;
    return open && rec ? [row, detailRow(u, rec)] : row;
  }

  function detailRow(u, rec) {
    return html`
      <tr class="detail"><td colspan="${COLS}">
        <div class="board-head">SCENARIO BOARD · ${u.symbol} · ${st.tf.toUpperCase()} · bar ${utc(rec.barOpen)} UTC · close ${px(rec.close)} · scanned ${ago(rec.scannedAt)}</div>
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

  function renderTable() {
    if (!universe.length) return;
    const rows = visibleRows();
    const b = bookSet();
    render(tbody, rows.length ? rows.map(u => rowHtml(u, b))
      : html`<tr><td colspan="${COLS}" class="table-empty">No pairs match — change the scope or filter${st.filter !== 'all' ? ', or scan first' : ''}</td></tr>`);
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
  }
  function patchPrices() {
    if (!pricesDirty) return;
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
    log('Loading the USDT-M perpetual universe…');
    try {
      universe = await getUniverse({ force });
      bySym.clear();
      for (const u of universe) bySym.set(u.symbol, u);
      log(`Universe: ${universe.length} trading perpetuals`, 'log-ok');
      if (!closeWs) closeWs = openMiniTickerStream({
        onTickers: applyTickers,
        onStatus: (s) => {
          st.ws = s;
          renderToolbar();
          if ((s === 'stale' || s === 'error') && !warnedWs) { warnedWs = true; log('Price stream not delivering — prices fall back to REST polling every 30s', 'log-warn'); }
          if (s === 'live' && warnedWs) { warnedWs = false; log('Price stream live', 'log-ok'); }
        },
      });
      renderSoon();
      return true;
    } catch (e) {
      log(`Universe load failed: ${e.message}`, 'log-err');
      render(tbody, html`<tr><td colspan="${COLS}" class="table-empty">Universe load failed — ${e.message}</td></tr>`);
      return false;
    }
  }

  async function scanList(symbols, label) {
    if (!symbols.length) { log(`${label}: nothing to scan`, 'log-warn'); return; }
    const token = ++runToken;
    const tf = st.tf;
    st.run = { label, done: 0, total: symbols.length };
    log(`${label}: ${symbols.length} pair(s) @ ${tf}`);
    let fetched = 0, cached = 0, failed = 0;
    renderSoon();
    await Promise.all(symbols.map(async (sym) => {
      if (token !== runToken) return;
      inflight.add(sym);
      renderSoon();
      try {
        const res = await scanner.scan(sym, tf);
        res.cached ? cached++ : fetched++;
      } catch (e) {
        if (!(e instanceof CancelledError)) { failed++; log(`${sym}: ${e.message}`, 'log-err'); }
      } finally {
        inflight.delete(sym);
        if (st.run && token === runToken) st.run.done++;
        renderSoon();
      }
    }));
    if (token !== runToken) return;
    st.run = null;
    const sig = symbols.filter(s => hasPip(scanner.get(s, tf), p => p.pip === PIP.SIGNAL));
    log(`${label} done — ${fetched} analysed · ${cached} from cache${failed ? ` · ${failed} failed` : ''} · paper signals: ${sig.length ? sig.join(', ') : 'none'}`, sig.length ? 'log-ok' : 'log-info');
    renderSoon();
  }

  function stop() {
    runToken++;
    const dropped = queue.clear();
    st.run = null;
    log(`Stopped — ${dropped} queued request(s) cancelled`, 'log-warn');
    renderSoon();
  }

  root.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, th[data-sort], tr[data-sym]');
    if (!t) return;
    if (t.dataset.act === 'universe') loadUniverse(true);
    else if (t.dataset.wd) location.hash = `#/watchdog/${t.dataset.wd}/${st.tf}`;
    else if (t.dataset.act === 'scan') { if (st.run) return; scanList(visibleRows().map(u => u.symbol), 'Scope scan'); }
    else if (t.dataset.act === 'batch') {
      if (st.run) return;
      scanList(universe.filter(u => !fresh(u.symbol)).slice(0, BATCH).map(u => u.symbol), `Batch +${BATCH}`);
    }
    else if (t.dataset.act === 'stop') stop();
    else if (t.dataset.act === 'auto') { st.auto = !st.auto; persist(); log(`Auto-rescan ${st.auto ? 'ON — scanned pairs refresh when a new bar closes' : 'OFF'}`); renderToolbar(); }
    else if (t.dataset.tf) {
      if (t.dataset.tf === st.tf) return;
      st.tf = t.dataset.tf; lastSeenClose = lastClosedOpen(st.tf); persist();
      log(`Timeframe ${st.tf}${st.tf === BOOK_TF ? '' : ' — untested, research only'}`, st.tf === BOOK_TF ? 'log-info' : 'log-warn');
      renderSoon();
    }
    else if (t.dataset.rescan) { ev.stopPropagation(); scanList([t.dataset.rescan], `Rescan ${t.dataset.rescan}`); }
    else if (t.dataset.sort) {
      const col = t.dataset.sort;
      if (st.sortCol !== col) { st.sortCol = col; st.sortDir = -1; }
      else if (st.sortDir === -1) st.sortDir = 1;
      else { st.sortCol = 'rank'; st.sortDir = 1; }
      renderSoon();
    }
    else if (t.dataset.sym) { st.expanded = st.expanded === t.dataset.sym ? null : t.dataset.sym; renderSoon(); }
  });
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
    patchPrices();
    renderChips();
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
  loadUniverse().then(ok => {
    if (ok && st.scope === 'book') scanList(scopeRows().map(u => u.symbol), 'Book scan');
  });

  return () => {
    runToken++;
    queue.clear();
    clearInterval(tick);
    cancelAnimationFrame(raf);
    unsub();
    closeWs?.();
  };
}
