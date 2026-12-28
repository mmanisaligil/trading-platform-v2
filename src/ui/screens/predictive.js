// ══════════════════════════════════════════════════════════════════
// SCREEN · PREDICTIVE ENGINE — the compression watch
//
// v0.8's Predictive Engine scored five "precursor families" into an ignition
// window; the audit found it non-functional (C-03, C-04, C-05). What survived
// the research is one idea: compression is S2's precondition. So this screen
// is a WATCH LIST of pairs in a squeeze — with what S2's own code will demand
// if one releases — plus a live order-flow panel for the selected pair.
// It predicts no direction, no timing and no outcome, and says so.
//
// Scans share TradeRecon's bar-keyed cache (src/ui/scan-service.js).
// ══════════════════════════════════════════════════════════════════

import { html, render } from '../lib/html.js';
import { px, utc, ago } from '../lib/format.js';
import { appState } from '../app-state.js';
import { openOrderFlowStream, fetchDepth, fetchAggTrades } from '../../adapters/binance.js';
import { CancelledError } from '../../adapters/queue.js';
import { getUniverse } from '../universe.js';
import { scanQueue, scanner } from '../scan-service.js';
import { lastClosedOpen } from '../recon/scanner.js';
import { PIP_GLYPH, pipTitle } from '../recon/pips.js';
import { createFlowBook } from '../predictive/orderflow.js';

const TFS = ['15m', '1h', '4h'];                  // S2's declared timeframes
const BOOK_TF = '4h';
const FALLBACK_BOOK = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'DOGEUSDT'];
const SCOPES = { book: 'BOOK · 9 MAJORS', top50: 'TOP 50 BY VOL', top100: 'TOP 100 BY VOL' };
const SHOW = { watch: 'COMPRESSED + RELEASED', all: 'ALL SCANNED' };
const PREFS_KEY = 'ss.predictive.prefs.v1';
const SQUEEZE_CAP = 50;                           // detectBBKCSqueeze stops counting at 50 bars
const COLS = 9;

const sanitize = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function loadPrefs() { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) ?? {}; } catch { return {}; } }
function savePrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* storage blocked */ } }

const usd = (v, signed = false) => {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  const s = a >= 1e9 ? `${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(2)}M` : a >= 1e3 ? `${(a / 1e3).toFixed(1)}K` : a.toFixed(0);
  return `${signed ? (v > 0 ? '+' : v < 0 ? '−' : '') : ''}$${s}`;
};
const atrTxt = (v) => (Number.isFinite(v) ? `${v.toFixed(2)} ATR` : '—');
const cls = (v) => (!Number.isFinite(v) || v === 0 ? '' : v > 0 ? 'pos' : 'neg');
const LEAN = { up: ['▲', 'long', 'up'], down: ['▼', 'short', 'down'], flat: ['·', 'dim', 'flat'] };

export function mountPredictive(root, { params = [] }) {
  const prefs = loadPrefs();
  const st = {
    tf: TFS.includes(params[1]) ? params[1] : TFS.includes(prefs.tf) ? prefs.tf : BOOK_TF,
    scope: SCOPES[prefs.scope] ? prefs.scope : 'book',
    show: SHOW[prefs.show] ? prefs.show : 'watch',
    auto: !!prefs.auto,
    selected: sanitize(params[0]) || sanitize(prefs.symbol) || null,
    run: null, flow: 'off',
  };
  const persist = () => savePrefs({ tf: st.tf, scope: st.scope, show: st.show, auto: st.auto, symbol: st.selected });

  let universe = [];
  const inflight = new Set();
  let runToken = 0, lastSeenClose = lastClosedOpen(st.tf);
  let book = null, closeFlow = null, lastAggId = 0, flowSince = 0, lastDepthPoll = 0, lastTradePoll = 0, warnedFlow = false, restFlow = false;
  // Adds trades once each (by aggregate id), whether they came from the stream or a REST sample.
  const addTrades = (target, ts) => { for (const t of ts) if (t.id > lastAggId) { lastAggId = t.id; target.addTrade(t); } };

  root.className = 'screen';
  render(root, html`
    <div class="module-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:var(--green)">◬</span><span class="mh-title">PREDICTIVE ENGINE</span>
        <span class="mh-sub">Compression watch · S2’s precondition · a watch list, never a signal</span>
      </div>
      <div class="mh-right"><div class="ctx-chips" data-chips></div></div>
    </div>
    <div class="module-toolbar">
      <button class="btn-primary" data-act="scan">◬ SCAN SCOPE</button>
      <button class="btn-ghost" data-act="stop">■ STOP</button>
      <button class="btn-ghost" data-act="auto"></button>
      <div class="tf-selector"><span class="tf-label">TF</span>
        ${TFS.map(t => html`<button class="tf-btn" data-tf="${t}" title="${t === BOOK_TF ? 'The paper book’s timeframe' : 'Untested: no forward evidence on this timeframe'}">${t.toUpperCase()}</button>`)}
      </div>
      <div class="toolbar-filters">
        <select class="filter-sel" data-scope>${Object.entries(SCOPES).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
        <select class="filter-sel" data-show>${Object.entries(SHOW).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
      </div>
      <span class="ws-status-chip"><span class="ws-dot" data-wsdot></span><span class="toolbar-note" data-wslabel>FLOW OFF</span></span>
    </div>
    <div class="pe-banner">
      <b>WATCH LIST.</b> A squeeze is S2’s precondition, not a signal. S2 resolves a direction only on the release bar, and signals only if its vetoes pass.
      Nothing here predicts direction, timing or outcome.<span data-tfwarn></span>
    </div>
    <div class="pe-body">
      <div class="pe-left table-wrap">
        <table class="data-table recon-table pe-table">
          <thead><tr>
            <th>PAIR</th><th>STATE</th><th class="num">SQUEEZE</th><th>LEAN</th><th class="num">RANGE DEPTH</th>
            <th class="num">TO EDGES</th><th class="num">VOL NOW</th><th class="pip-th st-paper" title="S2 on this bar">S2</th><th>BAR</th>
          </tr></thead>
          <tbody data-body><tr><td colspan="${COLS}" class="table-empty">Loading the universe…</td></tr></tbody>
        </table>
      </div>
      <div class="pe-right">
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span data-selttl>◬ SELECTED PAIR</span><span class="wdv2-ptitle-right" data-selsub>—</span></div><div data-p="detail"><div class="wdv2-empty">SELECT A ROW</div></div></div>
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span>◬ LIVE ORDER FLOW</span><span class="wdv2-ptitle-right">display only · unvalidated</span></div><div data-p="flow"><div class="wdv2-empty">SELECT A ROW</div></div></div>
      </div>
    </div>
    <div class="module-log" data-log></div>`);

  const $ = (s) => root.querySelector(s);
  const tbody = $('[data-body]'), logEl = $('[data-log]');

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
  function scopeRows() {
    if (st.scope === 'book') { const b = bookSet(); return universe.filter(u => b.has(u.symbol)); }
    return universe.slice(0, st.scope === 'top50' ? 50 : 100);
  }
  const ORDER = { released: 0, compressed: 1, none: 2 };
  function visibleRows() {
    return scopeRows()
      .map(u => ({ u, rec: recOf(u.symbol) }))
      .filter(({ rec }) => rec && (st.show === 'all' || rec.compression.state !== 'none'))
      .sort((a, b) => (ORDER[a.rec.compression.state] - ORDER[b.rec.compression.state]) || (b.rec.compression.bars - a.rec.compression.bars) || (a.u.rank - b.u.rank));
  }

  // ── rendering ───────────────────────────────────────────────────
  let raf = 0;
  const renderSoon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderAll(); }); };
  function renderAll() { renderToolbar(); renderChips(); renderTable(); renderDetail(); }

  function renderToolbar() {
    root.querySelectorAll('.tf-btn').forEach(b => b.classList.toggle('active', b.dataset.tf === st.tf));
    $('[data-scope]').value = st.scope;
    $('[data-show]').value = st.show;
    const auto = $('[data-act="auto"]');
    auto.textContent = `AUTO: ${st.auto ? 'ON' : 'OFF'}`;
    auto.classList.toggle('on', st.auto);
    auto.title = 'Rescan scanned pairs in scope when a new bar closes';
    $('[data-act="scan"]').textContent = st.run ? `◬ ${st.run.done}/${st.run.total}` : '◬ SCAN SCOPE';
    $('[data-tfwarn]').textContent = st.tf === BOOK_TF ? '' : ` ${st.tf.toUpperCase()} is untested: the forward evidence is 4h only.`;
    const s = st.flow;
    $('[data-wsdot]').className = `ws-dot ${s === 'live' ? 'live' : s === 'error' || s === 'stale' ? 'error' : s === 'off' ? '' : 'connecting'}`;
    $('[data-wslabel]').textContent = `FLOW ${s.toUpperCase()}${restFlow ? ' · REST SAMPLE' : ''}`;
  }

  function renderChips() {
    const rows = scopeRows();
    const recs = rows.map(u => recOf(u.symbol)).filter(Boolean);
    const count = (s) => recs.filter(r => r.compression.state === s).length;
    const chip = (l, v, c = '') => html`<div class="ctx-chip"><span class="cc-lbl">${l}</span><span class="cc-val ${c}">${v}</span></div>`;
    render($('[data-chips]'), [
      chip('SCOPE', `${rows.length}`), chip('SCANNED', `${rows.filter(u => fresh(u.symbol)).length} @ ${st.tf.toUpperCase()}`),
      chip('COMPRESSED', count('compressed'), count('compressed') ? 'cyan' : ''), chip('RELEASED', count('released'), count('released') ? 'warn' : ''),
      chip('BAR', utc(lastClosedOpen(st.tf)).slice(5)), chip('QUEUE', `${scanQueue.active} · ${scanQueue.pending}`),
    ]);
  }

  function renderTable() {
    if (!universe.length) return;
    const rows = visibleRows();
    const b = bookSet();
    const pending = scopeRows().filter(u => !recOf(u.symbol)).length;
    if (!rows.length) {
      render(tbody, html`<tr><td colspan="${COLS}" class="table-empty">${pending ? `${pending} pair(s) not scanned at ${st.tf} yet — SCAN SCOPE` : `No pair in scope is compressed or releasing on this ${st.tf} bar.`}</td></tr>`);
      return;
    }
    render(tbody, rows.map(({ u, rec }) => {
      const c = rec.compression;
      const s2 = rec.pips.find(p => p.code === 'S2');
      const [arrow, lcls, lword] = LEAN[c.lean] ?? LEAN.flat;
      const isFresh = scanner.isFresh(rec);
      return html`
        <tr data-sym="${u.symbol}" class="has-rec ${st.selected === u.symbol ? 'open' : ''} ${c.state === 'none' ? 'pe-dim' : ''}">
          <td class="cell-symbol">${u.symbol}${b.has(u.symbol) && html`<span class="tag tag-book">BOOK</span>`}</td>
          <td><span class="pe-state pe-${c.state}">${c.state === 'compressed' ? 'COMPRESSED' : c.state === 'released' ? 'RELEASED' : '—'}</span></td>
          <td class="num">${c.state === 'compressed' ? html`<span class="pe-meter" title="${c.bars}${c.bars >= SQUEEZE_CAP ? '+' : ''} bars in squeeze"><span style="width:${Math.min(100, (c.bars / SQUEEZE_CAP) * 100).toFixed(0)}%"></span></span> ${c.bars}${c.bars >= SQUEEZE_CAP ? '+' : ''}` : '—'}</td>
          <td class="${lcls}" title="Squeeze momentum — a lean, not a direction">${arrow} ${lword}</td>
          <td class="num ${c.depthOk ? '' : 'neg'}" title="S2 V4 needs ≥ ${c.minDepthAtr} ATR">${atrTxt(c.heightAtr)} ${c.depthOk ? '✓' : '✕'}</td>
          <td class="num dim">↑${Number.isFinite(c.toHighAtr) ? c.toHighAtr.toFixed(2) : '—'} · ↓${Number.isFinite(c.toLowAtr) ? c.toLowAtr.toFixed(2) : '—'}</td>
          <td class="num ${c.volRatio >= c.volNeeded ? 'pos' : ''}" title="S2 V2 needs ≥ ${c.volNeeded}× on the release bar">${Number.isFinite(c.volRatio) ? `${c.volRatio.toFixed(2)}×` : '—'}</td>
          <td class="pip-td">${s2 && html`<span class="pip pip-${s2.pip} st-${s2.status} ${isFresh ? '' : 'old'}" title="${pipTitle(s2)}">${PIP_GLYPH[s2.pip]}</span>`}</td>
          <td class="${inflight.has(u.symbol) ? 'scanning' : isFresh ? 'dim' : 'stale'}">${inflight.has(u.symbol) ? 'SCANNING…' : `${utc(rec.barOpen).slice(5)}${isFresh ? '' : ' · OLD'}`}</td>
        </tr>`;
    }));
  }

  function renderDetail() {
    const sym = st.selected;
    $('[data-selttl]').textContent = sym ? `◬ ${sym} · ${st.tf.toUpperCase()}` : '◬ SELECTED PAIR';
    if (!sym) return;
    const rec = recOf(sym);
    $('[data-selsub]').textContent = rec ? `bar ${utc(rec.barOpen)} UTC` : 'not scanned';
    if (!rec) { render($('[data-p="detail"]'), html`<div class="wdv2-empty">${inflight.has(sym) ? 'SCANNING…' : `NOT SCANNED AT ${st.tf.toUpperCase()}`}</div>`); return; }
    const c = rec.compression;
    const s2 = rec.pips.find(p => p.code === 'S2');
    const live = book?.metrics().last?.price ?? null;
    const price = live ?? c.close;
    const [arrow, lcls, lword] = LEAN[c.lean] ?? LEAN.flat;

    const ladder = c.rangeHigh == null ? [] : [
      { cls: 'wdl-tp', label: 'LONG TARGET', price: c.longTarget, meta: 'measured move' },
      { cls: 'wdl-entry-pat', label: 'LONG ZONE TOP', price: c.longZone[1], meta: `edge + ${c.maxBeyondAtr} ATR (V3)` },
      { cls: 'wdl-res', label: 'RANGE HIGH', price: c.rangeHigh, meta: 'the edge a long breaks' },
      { cls: 'wdl-sup', label: 'RANGE LOW', price: c.rangeLow, meta: 'the edge a short breaks' },
      { cls: 'wdl-entry-pat', label: 'SHORT ZONE BTM', price: c.shortZone[0], meta: `edge − ${c.maxBeyondAtr} ATR (V3)` },
      { cls: 'wdl-tp', label: 'SHORT TARGET', price: c.shortTarget, meta: 'measured move' },
    ].sort((a, b) => b.price - a.price);
    const rows = [];
    let placed = false;
    for (const r of ladder) {
      if (!placed && r.price <= price) { rows.push(null); placed = true; }
      rows.push(r);
    }
    if (!placed) rows.push(null);

    render($('[data-p="detail"]'), html`
      <div class="pe-detail-head">
        <span class="pe-state pe-${c.state} lg">${c.state === 'compressed' ? `COMPRESSED · ${c.bars}${c.bars >= SQUEEZE_CAP ? '+' : ''} BARS` : c.state === 'released' ? 'RELEASED THIS BAR' : 'NOT IN COMPRESSION'}</span>
        <span class="${lcls}" title="Squeeze momentum — a lean, not a direction">lean ${arrow} ${lword}</span>
        <button class="act-btn act-detail" data-wd="${sym}" title="Open in Watchdog">◉ WATCHDOG</button>
      </div>
      ${c.state === 'released' && s2 && html`<div class="pe-released"><span class="pip pip-${s2.pip} st-${s2.status}">${PIP_GLYPH[s2.pip]}</span> S2 on this bar: ${s2.summary}${s2.vetoes.length ? ` — ${s2.vetoes.join('; ')}` : ''}</div>`}
      <div class="pe-needs">
        <div class="pe-need ${c.depthOk ? 'ok' : 'bad'}"><span>${c.depthOk ? '✓' : '✕'}</span>V4 range depth ${atrTxt(c.heightAtr)} · needs ≥ ${c.minDepthAtr} ATR (as of this bar)</div>
        <div class="pe-need"><span>·</span>V2 the release bar’s volume must be ≥ ${c.volNeeded}× average · this bar ${Number.isFinite(c.volRatio) ? c.volRatio.toFixed(2) : '—'}×</div>
        <div class="pe-need"><span>·</span>V3 the release close must stay within ${c.maxBeyondAtr} ATR past the edge (zones below)</div>
        <div class="pe-need"><span>·</span>Minimum risk: a release close less than ${c.minBeyondAtr.toFixed(2)} ATR past the edge leaves under ${c.minRiskAtr.toFixed(2)} ATR to the stop, and the paper book refuses a fill that close</div>
      </div>
      ${ladder.length ? html`<div class="wd-price-ladder">${rows.map(r => r === null
        ? html`<div class="wdl-item wdl-current"><span class="wdl-label">${live != null ? 'LIVE' : 'CLOSE'}</span><span class="wdl-price">${px(price)}</span><span class="wdl-meta">${live != null ? 'last trade' : 'evaluated close'}</span></div>`
        : html`<div class="wdl-item ${r.cls}"><span class="wdl-label">${r.label}</span><span class="wdl-price">${px(r.price)}</span><span class="wdl-meta">${r.meta}</span></div>`)}</div>` : ''}
      <div class="pe-cond">If it releases and passes S2’s vetoes, S2’s geometry would set: long stop ${px(c.longStop)} · target ${px(c.longTarget)} · short stop ${px(c.shortStop)} · target ${px(c.shortTarget)}. Entry is the release close, unknown until then, so no R is shown.</div>`);
  }

  function renderFlow() {
    const el = $('[data-p="flow"]');
    if (!st.selected || !book) return;
    const m = book.metrics();
    const age = (t) => (Number.isFinite(t) ? `${Math.max(0, Math.round((Date.now() - t) / 1000))}s` : '—');
    const split = (a, b) => {
      const tot = a + b;
      const pa = tot > 0 ? (a / tot) * 100 : 50;
      return html`<span class="pe-split" title="buy ${usd(a)} · sell ${usd(b)}"><span class="buy" style="width:${pa.toFixed(1)}%"></span><span class="sell" style="width:${(100 - pa).toFixed(1)}%"></span></span>`;
    };
    const dur = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`; };
    const cvdRow = (lbl, w, minutes) => html`<div class="pe-flow-row"><span class="pe-fl">${lbl}</span><span class="pe-fv ${cls(w.delta)}">${usd(w.delta, true)}</span>${split(w.buy, w.sell)}<span class="pe-fn dim">${w.n} prints</span>${m.coverageMs < minutes * 60_000 && html`<span class="tag" title="The feed has been collecting for less than this window, so the figure covers only that long">covers ${dur(m.coverageMs)}</span>`}</div>`;
    render(el, html`
      <div class="pe-flow-top"><span>LAST <b>${px(m.last?.price)}</b></span><span class="dim">trade age ${age(m.last?.time)}</span>${restFlow && html`<span class="tag tag-warn" title="The stream is not delivering; CVD is sampled from the last 500 trades every 15s and is incomplete">REST SAMPLE</span>`}</div>
      <div class="pe-sec">CVD · aggressor-side notional · current minute + previous</div>
      ${cvdRow('1m', m.cvd1m, 1)}${cvdRow('5m', m.cvd5m, 5)}${cvdRow('15m', m.cvd15m, 15)}
      <div class="pe-sec">ORDER BOOK · top 10 levels · snapshot</div>
      ${m.depth ? html`<div class="pe-flow-row"><span class="pe-fl">OBI</span><span class="pe-fv ${cls(m.depth.obi)}">${(m.depth.obi * 100).toFixed(1)}%</span>${split(m.depth.bid, m.depth.ask)}<span class="pe-fn dim">bid ${usd(m.depth.bid)} · ask ${usd(m.depth.ask)} · ${age(m.depth.time)}</span></div>`
                : html`<div class="wdv2-empty">NO BOOK SNAPSHOT YET</div>`}
      <div class="pe-sec">LIQUIDATIONS · last 15 min · this pair</div>
      <div class="pe-flow-row"><span class="pe-fl">LONGS</span><span class="pe-fv neg">${usd(m.liqLongUsd)}</span><span class="pe-fl">SHORTS</span><span class="pe-fv pos">${usd(m.liqShortUsd)}</span></div>
      ${m.liqs.length ? html`<ul class="pe-liqs">${m.liqs.slice(0, 5).map(l => html`<li><span class="dim">${new Date(l.time).toISOString().slice(11, 19)}</span> ${l.liquidated} liquidated · ${usd(l.usd)} @ ${px(l.price)}</li>`)}</ul>`
                  : html`<div class="pe-none dim">none in the last 15 minutes</div>`}
      <div class="pe-foot">No scenario reads order flow. S5 would, and it is untestable in backtest (docs/S5-FINDINGS.md). Context only.</div>`);
  }

  // ── order flow ──────────────────────────────────────────────────
  function openFlow(sym) {
    closeFlow?.();
    book = createFlowBook();
    lastAggId = 0; flowSince = Date.now(); lastDepthPoll = 0; lastTradePoll = 0; warnedFlow = false; restFlow = false;
    const target = book;
    closeFlow = openOrderFlowStream(sym, {
      onTrade: (t) => addTrades(target, [t]),
      onDepth: (d) => book.setDepth(d),
      onLiquidation: (l) => book.addLiquidation(l),
      onStatus: (s) => {
        st.flow = s;
        if (s === 'live') { restFlow = false; if (warnedFlow) { warnedFlow = false; log('Order-flow stream live', 'log-ok'); } }
        else if ((s === 'stale' || s === 'error') && !warnedFlow) { warnedFlow = true; log('Order-flow stream not delivering — sampling REST (book 5s, trades 15s)', 'log-warn'); }
        renderToolbar();
      },
    });
  }

  function pollFlowRest() {
    if (!book || st.flow === 'live' || Date.now() - flowSince < 8000) return;
    const sym = st.selected, target = book;
    if (Date.now() - lastDepthPoll > 5000) {
      lastDepthPoll = Date.now();
      fetchDepth(sym).then(d => { if (book === target) { target.setDepth(d); restFlow = true; } }).catch(() => {});
    }
    if (Date.now() - lastTradePoll > 15_000) {
      lastTradePoll = Date.now();
      fetchAggTrades(sym).then(ts => { if (book === target) { addTrades(target, ts.sort((a, b) => a.id - b.id)); restFlow = true; } }).catch(() => {});
    }
  }

  function select(sym) {
    if (!sym) return;
    st.selected = sym; persist();
    openFlow(sym);
    if (!recOf(sym)) scanList([sym], `Scan ${sym}`);
    renderSoon();
    renderFlow();
  }

  // ── scans ───────────────────────────────────────────────────────
  async function scanList(symbols, label) {
    if (!symbols.length) return;
    const token = ++runToken, tf = st.tf;
    st.run = { done: 0, total: symbols.length };
    renderSoon();
    let failed = 0;
    await Promise.all(symbols.map(async (sym) => {
      if (token !== runToken) return;
      inflight.add(sym);
      try { await scanner.scan(sym, tf); }
      catch (e) { if (!(e instanceof CancelledError)) { failed++; log(`${sym}: ${e.message}`, 'log-err'); } }
      finally { inflight.delete(sym); if (st.run && token === runToken) st.run.done++; renderSoon(); }
    }));
    if (token !== runToken) return;
    st.run = null;
    const recs = symbols.map(s => scanner.get(s, tf)).filter(Boolean);
    const comp = recs.filter(r => r.compression.state === 'compressed').map(r => r.symbol);
    const rel = recs.filter(r => r.compression.state === 'released').map(r => r.symbol);
    log(`${label} @ ${tf}: ${recs.length} scanned${failed ? ` · ${failed} failed` : ''} · compressed: ${comp.join(', ') || 'none'} · released: ${rel.join(', ') || 'none'}`, comp.length || rel.length ? 'log-ok' : 'log-info');
    if (!st.selected) select(rel[0] ?? comp[0] ?? symbols[0]);
    renderSoon();
  }

  // ── events ──────────────────────────────────────────────────────
  root.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, tr[data-sym]');
    if (!t) return;
    if (t.dataset.act === 'scan') { if (!st.run) scanList(scopeRows().map(u => u.symbol), 'Scope scan'); }
    else if (t.dataset.act === 'stop') { runToken++; const n = scanQueue.clear(); st.run = null; log(`Stopped — ${n} queued request(s) cancelled`, 'log-warn'); renderSoon(); }
    else if (t.dataset.act === 'auto') { st.auto = !st.auto; persist(); renderToolbar(); log(`Auto-rescan ${st.auto ? 'ON' : 'OFF'}`); }
    else if (t.dataset.tf) { if (t.dataset.tf !== st.tf) { st.tf = t.dataset.tf; lastSeenClose = lastClosedOpen(st.tf); persist(); renderSoon(); scanList(scopeRows().map(u => u.symbol).filter(s => !fresh(s)), `Scope scan`); } }
    else if (t.dataset.wd) location.hash = `#/watchdog/${t.dataset.wd}/${st.tf}`;
    else if (t.dataset.sym) select(t.dataset.sym);
  });
  $('[data-scope]').addEventListener('change', (ev) => { st.scope = ev.target.value; persist(); renderSoon(); });
  $('[data-show]').addEventListener('change', (ev) => { st.show = ev.target.value; persist(); renderSoon(); });

  const tick = setInterval(() => {
    pollFlowRest();
    renderFlow();
    renderChips();
    const lc = lastClosedOpen(st.tf);
    if (lc !== lastSeenClose) {
      lastSeenClose = lc;
      log(`New ${st.tf} bar closed`);
      if (st.auto && !st.run) {
        const stale = scopeRows().map(u => u.symbol).filter(s => recOf(s) && !fresh(s));
        if (stale.length) setTimeout(() => scanList(stale, 'Auto-rescan'), 3000);
      }
      renderSoon();
    }
  }, 1000);
  const unsub = appState.subscribe(() => renderSoon());

  renderAll();
  getUniverse().then(u => {
    universe = u;
    log(`Universe: ${u.length} trading perpetuals`);
    if (st.selected) select(st.selected);
    scanList(scopeRows().map(x => x.symbol).filter(s => !fresh(s)), st.scope === 'book' ? 'Book scan' : 'Scope scan')
      .then(() => { if (!scopeRows().some(x => !fresh(x.symbol))) log('Scope is fresh for this bar (shared cache with TradeRecon)'); });
    renderSoon();
  }).catch(e => { log(`Universe load failed: ${e.message}`, 'log-err'); render(tbody, html`<tr><td colspan="${COLS}" class="table-empty">Universe load failed — ${e.message}</td></tr>`); });

  return () => {
    runToken++;
    scanQueue.clear();
    clearInterval(tick);
    cancelAnimationFrame(raf);
    unsub();
    closeFlow?.();
  };
}
