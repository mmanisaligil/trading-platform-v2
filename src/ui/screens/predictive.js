// ══════════════════════════════════════════════════════════════════
// SCREEN · PREDICTIVE ENGINE — the 24-hour range and the compression watch
//
// v0.8's Predictive Engine scored five "precursor families" into an ignition
// window; the audit found it non-functional (C-03, C-04, C-05). What survived
// the research is one idea: compression is S2's precondition. So this screen
// is a WATCH LIST of pairs in a squeeze — with what S2's own code will demand
// if one releases — plus a live order-flow panel for the selected pair.
// The squeeze predicts no direction, no timing and no outcome, and says so.
//
// One thing here is a tested forecast: how far a coin usually moves in the next
// 24 hours (src/ui/predictive/day-range.js). Size only. It is shown with the
// coin's own record of the last 30 days, and it doesn't depend on the timeframe.
//
// Scans share TradeRecon's bar-keyed cache (src/ui/scan-service.js).
// ══════════════════════════════════════════════════════════════════

import { html, render, repaint } from '../lib/html.js';
import { answerSlot, setAnswer } from '../lib/answer.js';
import { createPrefs } from '../lib/prefs.js';
import { px, utc, utcDate } from '../lib/format.js';
import { appState } from '../app-state.js';
import { openOrderFlowStream, fetchDepth, fetchAggTrades } from '../../adapters/binance.js';
import { CancelledError } from '../../adapters/queue.js';
import { getUniverse } from '../universe.js';
import { scanQueue, scanner, ranges } from '../scan-service.js';
import { lastClosedOpen } from '../recon/scanner.js';
import { watchResult } from '../recon/result.js';
import { PIP_GLYPH, pipTitle } from '../recon/pips.js';
import { createFlowBook } from '../predictive/orderflow.js';
import { coinRanks, MIN_AGE_DAYS, RECORD_DAYS, TESTED } from '../predictive/day-range.js';
import { BOOK, BOOK_RUNS } from '../../paper/book-end.js';

const TFS = ['15m', '1h', '4h'];                  // S2's declared timeframes
const BOOK_TF = BOOK.tf, BOOK_TF_TITLE = BOOK_RUNS ? 'The paper book’s timeframe' : 'The timeframe paper-v1 was tested on, until it ended';
const FALLBACK_BOOK = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'DOGEUSDT'];
const SCOPES = { book: BOOK_RUNS ? 'BOOK · 9 MAJORS' : '9 MAJORS', top50: 'TOP 50 BY VOLUME', top100: 'TOP 100 BY VOLUME' };
const SHOW = { all: 'ALL SCANNED', watch: 'COMPRESSED + RELEASED' };
const store = createPrefs('ss.predictive.prefs.v1');
const SQUEEZE_CAP = 50;                           // detectBBKCSqueeze stops counting at 50 bars
const COLS = 11;
const RELOAD_MS = 20_000;                         // a pair list that failed to load is tried again

const sanitize = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const usd = (v, signed = false) => {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  const s = a >= 1e9 ? `${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(2)}M` : a >= 1e3 ? `${(a / 1e3).toFixed(1)}K` : a.toFixed(0);
  return `${signed ? (v > 0 ? '+' : v < 0 ? '−' : '') : ''}$${s}`;
};
const atrTxt = (v) => (Number.isFinite(v) ? `${v.toFixed(2)} ATR` : '—');
const cls = (v) => (!Number.isFinite(v) || v === 0 ? '' : v > 0 ? 'pos' : 'neg');
const edge = (price) => px(Number(price.toPrecision(4)));   // a forecast, so no more digits than it can carry
const edges = (r) => `+${r.upPct.toFixed(1)} / −${r.downPct.toFixed(1)}%`;
const DAY_MARK = { held: ['', 'held'], above: ['▲', 'went above the range'], below: ['▼', 'went below the range'], both: ['↕', 'went past both edges'], unknown: ['?', 'not known, hours are missing'] };
const LEAN = { up: ['▲', 'long', 'up'], down: ['▼', 'short', 'down'], flat: ['·', 'dim', 'flat'] };

export function mountPredictive(root, { params = [] }) {
  const prefs = store.load();
  const st = {
    tf: TFS.includes(params[1]) ? params[1] : TFS.includes(prefs.tf) ? prefs.tf : BOOK_TF,
    scope: SCOPES[prefs.scope] ? prefs.scope : 'book',
    show: SHOW[prefs.rows] ? prefs.rows : 'all',        // `rows`: the older `show` hid every coin that isn't compressed
    auto: !!prefs.auto,
    selected: sanitize(params[0]) || sanitize(prefs.symbol) || null,
    run: null, flow: 'off',
  };
  const persist = () => store.save({ tf: st.tf, scope: st.scope, rows: st.show, auto: st.auto, symbol: st.selected });

  let universe = [], coins = new Map();           // coins: symbol → place by volume among the coins of the pair list
  const inflight = new Set();
  const failures = new Map();                    // `symbol|tf` → error text, until a scan of it succeeds
  const failureOf = (sym) => failures.get(`${sym}|${st.tf}`) ?? null;
  const rangeBusy = new Set(), rangeFailures = new Map();   // symbol → error text, until its range is read
  let closed = false, loading = false, loadError = null, loadTriedAt = 0;
  let runToken = 0, lastSeenClose = lastClosedOpen(st.tf), lastSeenHour = lastClosedOpen('1h');
  let book = null, closeFlow = null, lastAggId = 0, flowSince = 0, lastDepthPoll = 0, lastTradePoll = 0, warnedFlow = false, restFlow = false;
  // Adds trades once each (by aggregate id), whether they came from the stream or a REST sample.
  const addTrades = (target, ts) => { for (const t of ts) if (t.id > lastAggId) { lastAggId = t.id; target.addTrade(t); } };

  root.className = 'screen';
  render(root, html`
    <div class="module-header answer-header">
      <div class="mh-left" title="24-hour range · compression watch">
        <span class="mh-icon" style="color:var(--green)">◬</span><span class="mh-title">PREDICTIVE ENGINE</span>
      </div>
      ${answerSlot()}
    </div>
    <div class="module-toolbar">
      <div class="toolbar-filters">
        <select class="filter-sel" data-scope aria-label="Scope">${Object.entries(SCOPES).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
        <select class="filter-sel" data-show aria-label="Rows to show">${Object.entries(SHOW).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
      </div>
      <div class="tf-selector" role="group" aria-label="Timeframe"><span class="tf-label">TF</span>
        ${TFS.map(t => html`<button class="tf-btn" data-tf="${t}" title="${t === BOOK_TF ? BOOK_TF_TITLE : 'Untested: no forward evidence on this timeframe'}">${t.toUpperCase()}</button>`)}
      </div>
      <div class="toolbar-group">
        <button class="btn-primary recon-scan" data-act="scan"></button>
        <button class="btn-ghost" data-act="stop" title="Cancel the running scan">STOP</button>
        <button class="btn-ghost" data-act="auto"></button>
      </div>
      <span class="toolbar-note toolbar-spacer" title="Requests running and waiting">QUEUE <b data-queue></b></span>
    </div>
    <div class="pe-banner">
      Next 24 h: how far a coin usually moves, not which way. The squeeze is a watch list, not a forecast: it is S2’s precondition. S2 picks a direction only on the release bar, and signals only if its vetoes pass.
    </div>
    <div class="pe-body">
      <div class="pe-left table-wrap">
        <table class="data-table recon-table pe-table">
          <thead><tr>
            <th class="pair-th">PAIR</th>
            <th class="num" title="The price usually stays between these two edges for 24 hours from the last closed hour">NEXT 24 H</th>
            <th class="num" title="On how many of the last ${RECORD_DAYS} UTC days the price stayed inside the range known at their start">HELD, LAST ${RECORD_DAYS} D</th><th>STATE</th><th class="num">SQUEEZE</th><th>LEAN</th><th class="num" title="Depth of the range S2 measures, in ATR">S2 RANGE</th>
            <th class="num" title="From the close to the edges of S2’s range, in ATR">TO S2 EDGES</th><th class="num">VOL NOW</th><th class="pip-th ${BOOK_RUNS ? 'st-paper' : ''}" title="S2 on this bar">S2</th><th>BAR</th>
          </tr></thead>
          <tbody data-body></tbody>
        </table>
      </div>
      <div class="pe-right">
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span data-rangettl>◬ NEXT 24 HOURS</span><span class="wdv2-ptitle-right" data-rangesub></span></div><div data-p="range"><div class="wdv2-empty">Select a pair in the table.</div></div></div>
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span data-selttl>◬ SELECTED PAIR</span><span class="wdv2-ptitle-right" data-selsub>—</span></div><div data-p="detail"><div class="wdv2-empty">Select a pair in the table.</div></div></div>
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span>◬ LIVE ORDER FLOW</span><span class="wdv2-ptitle-right"><span class="ws-status-chip"><span class="ws-dot" data-wsdot></span><span data-wslabel></span></span></span></div><div data-p="flow"><div class="wdv2-empty">Select a pair in the table.</div></div></div>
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
  const rangeDue = (sym) => coins.has(sym) && !ranges.isFresh(ranges.get(sym));
  const due = (sym) => !fresh(sym) || rangeDue(sym);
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
  const renderSoon = () => { if (!raf && !closed) raf = requestAnimationFrame(() => { raf = 0; renderAll(); }); };
  function renderAll() { renderToolbar(); renderAnswer(); renderTable(); renderRange(); renderDetail(); }

  function renderToolbar() {
    root.querySelectorAll('.tf-btn').forEach(b => { b.classList.toggle('active', b.dataset.tf === st.tf); b.setAttribute('aria-pressed', String(b.dataset.tf === st.tf)); });
    $('[data-scope]').value = st.scope;
    $('[data-show]').value = st.show;
    const auto = $('[data-act="auto"]');
    auto.textContent = `AUTO: ${st.auto ? 'ON' : 'OFF'}`;
    auto.classList.toggle('on', st.auto);
    auto.setAttribute('aria-pressed', String(st.auto));
    auto.title = 'Rescan scanned pairs in scope when a new bar closes, and their 24-hour ranges every hour';
    const n = scopeRows().length;
    const scan = $('[data-act="scan"]');
    scan.textContent = st.run ? `SCANNING ${st.run.done}/${st.run.total}` : `SCAN ${universe.length ? `${n} ` : ''}PAIRS`;
    scan.title = 'Read every pair of the scope on the newest closed bar, with its 24-hour range. Pairs already read on it cost no request.';
    scan.setAttribute('aria-disabled', String(!!st.run || !n));
    $('[data-act="stop"]').setAttribute('aria-disabled', String(!st.run));
    $('[data-queue]').textContent = `${scanQueue.active} · ${scanQueue.pending}`;
    const s = st.flow;
    $('[data-wsdot]').className = `ws-dot ${s === 'live' ? 'live' : s === 'off' ? '' : restFlow ? 'connecting' : s === 'error' || s === 'stale' ? 'error' : 'connecting'}`;
    $('[data-wslabel]').textContent = s === 'live' ? 'live' : s === 'off' ? 'off' : restFlow ? 'sampled over REST' : s === 'error' || s === 'stale' ? 'not delivering' : 'connecting';
  }

  // The answer: is anything squeezed or releasing on this bar, and what does that rest on?
  function renderAnswer() {
    const res = watchResult({
      loaded: universe.length > 0, loadError, symbols: scopeRows().map(u => u.symbol), recOf, isFresh: scanner.isFresh,
      failedOf: failureOf, run: st.run, tf: st.tf, bookTf: BOOK_TF, bar: utc(lastClosedOpen(st.tf)).slice(5),
    });
    const chips = [...res.released.map(s => [s, 'released']), ...res.compressed.map(s => [s, 'compressed'])];
    setAnswer(root, { kind: res.kind, head: res.head, body: html`
      ${chips.slice(0, 6).map(([s, state]) => html`<button class="answer-setup" data-pick="${s}" data-k="res:${s}" title="Show ${s} below">${s} · <span class="pe-word-${state}">${state}</span></button>`)}
      ${chips.length > 6 && html`<span class="answer-detail">and ${chips.length - 6} more</span>`}
      <span class="answer-detail">${res.detail}</span>
      ${res.action === 'retry' && html`<button class="btn-ghost" data-act="retry" data-k="res:retry">RETRY FAILED</button>`}
      ${res.action === 'reload' && html`<button class="btn-ghost" data-act="reload" data-k="res:reload">RETRY NOW</button>`}` });
  }

  /** The two range cells of a row. */
  function rangeCells(sym) {
    const r = ranges.get(sym), failed = rangeFailures.has(sym);
    const say = (text, cls = 'dim') => html`<td class="num pe-range ${cls}">${text}</td><td class="num pe-range dim">—</td>`;
    if (!coins.has(sym)) return say('not a coin');
    if (!r) return rangeBusy.has(sym) ? say('READING…', 'scanning') : failed ? say('FAILED', 'failed') : say('—');
    if (r.state === 'young') return say('too new');
    if (r.state === 'gaps') return say('prices missing');
    const old = !ranges.isFresh(r), untested = coins.get(sym) > TESTED.top;
    return html`<td class="num pe-range ${old ? failed ? 'failed' : 'stale' : ''}">${edges(r)}${old && ` · OLD${failed ? ', FAILED' : ''}`}${untested && html` <span class="pe-untested" title="Outside the ${TESTED.top} busiest coins, which the test covered">UNTESTED</span>`}</td><td class="num pe-range">${r.judged ? `${r.held} of ${r.judged}` : '—'}</td>`;
  }

  function renderTable() {
    const message = (text, act = '') => repaint(tbody, html`<tr><td colspan="${COLS}" class="table-empty">${text}${act}</td></tr>`);
    if (!universe.length) return message(loadError ? 'No pair list, so there is nothing to show yet.' : 'Loading the pair list…');
    const rows = visibleRows();
    const b = bookSet();
    if (!rows.length) {
      const read = scopeRows().filter(u => recOf(u.symbol)).length;
      return message(st.run ? 'Scanning…' : read ? `None of the ${read} pairs read is compressed or releasing.` : 'No pair in this scope has been read yet.',
        read && st.show === 'watch' && html`<button class="btn-ghost" data-act="showall" data-k="showall">SHOW ALL SCANNED</button>`);
    }
    repaint(tbody, html`${rows.map(({ u, rec }) => {
      const c = rec.compression;
      const s2 = rec.pips.find(p => p.code === 'S2');
      const [arrow, lcls, lword] = LEAN[c.lean] ?? LEAN.flat;
      const isFresh = scanner.isFresh(rec);
      return html`
        <tr data-sym="${u.symbol}" class="${st.selected === u.symbol ? 'open' : ''} ${c.state === 'none' ? 'pe-dim' : ''}">
          <td class="cell-symbol"><button class="row-toggle" data-pick="${u.symbol}" data-k="row:${u.symbol}" aria-pressed="${st.selected === u.symbol}" title="Show ${u.symbol} beside the table">${u.symbol}</button>${BOOK_RUNS && st.scope !== 'book' && b.has(u.symbol) && html`<span class="tag tag-book">BOOK</span>`}</td>
          ${rangeCells(u.symbol)}
          <td><span class="pe-state pe-${c.state}">${c.state === 'compressed' ? 'COMPRESSED' : c.state === 'released' ? 'RELEASED' : '—'}</span></td>
          <td class="num">${c.state === 'compressed' ? html`<span class="pe-meter" title="${c.bars}${c.bars >= SQUEEZE_CAP ? '+' : ''} bars in squeeze"><span style="width:${Math.min(100, (c.bars / SQUEEZE_CAP) * 100).toFixed(0)}%"></span></span> ${c.bars}${c.bars >= SQUEEZE_CAP ? '+' : ''}` : '—'}</td>
          <td class="${lcls}" title="Squeeze momentum — a lean, not a direction">${arrow} ${lword}</td>
          <td class="num ${c.depthOk ? '' : 'neg'}" title="S2 V4 needs ≥ ${c.minDepthAtr} ATR">${atrTxt(c.heightAtr)} ${c.depthOk ? '✓' : '✕'}</td>
          <td class="num dim">↑${Number.isFinite(c.toHighAtr) ? c.toHighAtr.toFixed(2) : '—'} · ↓${Number.isFinite(c.toLowAtr) ? c.toLowAtr.toFixed(2) : '—'}</td>
          <td class="num ${c.volRatio >= c.volNeeded ? 'pos' : ''}" title="S2 V2 needs ≥ ${c.volNeeded}× on the release bar">${Number.isFinite(c.volRatio) ? `${c.volRatio.toFixed(2)}×` : '—'}</td>
          <td class="pip-td">${s2 && html`<span class="pip pip-${s2.pip} st-${s2.status} ${isFresh ? '' : 'old'}" title="${pipTitle(s2)}">${PIP_GLYPH[s2.pip]}</span>`}</td>
          <td class="${inflight.has(u.symbol) ? 'scanning' : isFresh ? '' : failureOf(u.symbol) ? 'failed' : 'stale'}">${inflight.has(u.symbol) ? 'SCANNING…' : `${utc(rec.barOpen).slice(5)}${isFresh ? '' : failureOf(u.symbol) ? ' · OLD, FAILED' : ' · OLD'}`}</td>
        </tr>`;
    })}`);
  }

  // The tested part of the screen: how far, how sure, and what it can't say.
  function renderRange() {
    const sym = st.selected, el = $('[data-p="range"]');
    if (!sym) return;
    const r = ranges.get(sym), ready = r?.state === 'ready', failed = rangeFailures.get(sym), busy = rangeBusy.has(sym), old = ready && !ranges.isFresh(r);
    $('[data-rangettl]').textContent = `◬ NEXT 24 HOURS · ${sym}`;
    $('[data-rangesub]').textContent = ready ? `${old ? 'OLD · ' : ''}${utc(r.from).slice(5)} to ${utc(r.until).slice(5)} UTC` : '';
    const again = (word) => html`<button class="btn-ghost" data-range1="${sym}" data-k="range1" aria-disabled="${String(busy)}">${busy ? 'READING…' : word}</button>`;
    const none = (text, act = '') => repaint(el, html`<div class="wdv2-empty">${text} ${act}</div>`);
    if (!universe.length) return none(loadError ? 'No pair list, so there is no range yet.' : 'Loading the pair list…');
    if (!coins.has(sym)) return none(`No range: ${sym} isn’t a coin contract of the pair list, and the range was tested on coins only.`);
    if (!r) return none(busy ? 'Reading a month and a half of hourly prices…' : failed ? `The range of ${sym} could not be read: ${failed}` : `The range of ${sym} is not read yet.`, !busy && again(failed ? 'TRY AGAIN' : 'READ IT'));
    if (r.state === 'young') return none(`No range yet: ${sym} has ${r.age} days of history and the range needs ${MIN_AGE_DAYS}.`);
    if (r.state === 'gaps') return none(`No range: too many hourly prices of ${sym} are missing in the last month.`);

    const live = book?.metrics().last?.price ?? null, past = live > r.high ? 'upper' : live != null && live < r.low ? 'lower' : null;
    const list = (state) => r.days.filter(d => d.state === state).map(d => utcDate(d.at).slice(5)).join(', ');
    const breaks = [['above', 'Above'], ['below', 'Below'], ['both', 'Past both edges'], ['unknown', 'Not known, hours missing']].filter(([s]) => list(s));
    const rank = coins.get(sym), own = TESTED.own[sym];
    const row = (label, price, meta, cls = '') => html`<div class="wdl-item ${cls}"><span class="wdl-label">${label}</span><span class="wdl-price">${price}</span><span class="wdl-meta">${meta}</span></div>`;
    repaint(el, html`
      <div class="wd-price-ladder">
        ${row('UPPER EDGE', edge(r.high), `+${r.upPct.toFixed(1)}%`, 'pe-edge')}
        ${row('START', px(r.start), `close at ${utc(r.from).slice(11)} UTC`)}
        ${row('LOWER EDGE', edge(r.low), `−${r.downPct.toFixed(1)}%`, 'pe-edge')}
      </div>
      ${past && html`<div class="pe-past">The live price ${px(live)} is already past the ${past} edge.</div>`}
      ${old && html`<div class="pe-old">A newer hour has closed since.${failed && ` Reading it failed: ${failed}.`} ${again(failed ? 'TRY AGAIN' : 'UPDATE')}</div>`}
      <div class="pe-sec">LAST ${RECORD_DAYS} UTC DAYS · each against the range known at its start</div>
      <div class="pe-held"><b>Held on ${r.held} of ${r.judged} days</b></div>
      <div class="pe-days" aria-hidden="true">${r.days.map(d => html`<span class="is-${d.state}" title="${utcDate(d.at)}: ${DAY_MARK[d.state][1]}">${DAY_MARK[d.state][0]}</span>`)}</div>
      <div class="pe-days-ends" aria-hidden="true"><span>${utcDate(r.days[0].at).slice(5)}</span><span>${utcDate(r.days.at(-1).at).slice(5)}</span></div>
      ${breaks.map(([s, word]) => html`<div class="pe-broke"><span>${DAY_MARK[s][0]} ${word}</span> ${list(s)}</div>`)}
      <div class="pe-cond">Size only, no direction. In the test (the ${TESTED.top} busiest coins, September to December 2026) the range held on ${(100 * TESTED.held).toFixed(0)}% of all coin days${own ? `, for ${sym} on ${own} of ${TESTED.days}` : ''}. When it breaks, the price often goes well past it, and many coins break on the same day.${rank > TESTED.top && html` <b>${sym} is number ${rank} by volume today, outside the ${TESTED.top} the test covered.</b>`}</div>`);
  }

  function renderDetail() {
    const sym = st.selected;
    $('[data-selttl]').textContent = sym ? `◬ ${sym} · ${st.tf.toUpperCase()}` : '◬ SELECTED PAIR';
    if (!sym) return;
    const rec = recOf(sym);
    $('[data-selsub]').textContent = rec ? `${fresh(sym) ? '' : 'OLD BAR · '}bar ${utc(rec.barOpen)} UTC` : '';
    const detail = $('[data-p="detail"]');
    if (!rec) {
      const err = failureOf(sym);
      repaint(detail, inflight.has(sym) ? html`<div class="wdv2-empty">Scanning…</div>`
        : html`<div class="wdv2-empty">${err ? `The scan of ${sym} failed: ${err}` : `${sym} is not read on ${st.tf} yet.`} <button class="btn-ghost" data-scan1="${sym}" data-k="scan1">SCAN ${sym}</button></div>`);
      return;
    }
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

    repaint(detail, html`
      <div class="pe-detail-head">
        <span class="pe-state pe-${c.state} lg">${c.state === 'compressed' ? `COMPRESSED · ${c.bars}${c.bars >= SQUEEZE_CAP ? '+' : ''} BARS` : c.state === 'released' ? 'RELEASED THIS BAR' : 'NOT IN COMPRESSION'}</span>
        <span class="${lcls}" title="Squeeze momentum — a lean, not a direction">lean ${arrow} ${lword}</span>
        <button class="act-btn act-detail" data-wd="${sym}" data-k="wd" title="Open ${sym} in Watchdog">WATCHDOG</button>
      </div>
      ${c.state === 'released' && s2 && html`<div class="pe-s2note"><span class="pip pip-${s2.pip} st-${s2.status}">${PIP_GLYPH[s2.pip]}</span> S2 on this bar: ${s2.summary}${s2.vetoes.length ? ` — ${s2.vetoes.join('; ')}` : ''}</div>`}
      <div class="pe-needs">
        <div class="pe-need ${c.depthOk ? 'ok' : 'bad'}"><span>${c.depthOk ? '✓' : '✕'}</span>V4 range depth ${atrTxt(c.heightAtr)} · needs ≥ ${c.minDepthAtr} ATR (as of this bar)</div>
        <div class="pe-need"><span>·</span>V2 the release bar’s volume must be ≥ ${c.volNeeded}× average · this bar ${Number.isFinite(c.volRatio) ? c.volRatio.toFixed(2) : '—'}×</div>
        <div class="pe-need"><span>·</span>V3 the release close must stay within ${c.maxBeyondAtr} ATR past the edge (zones below)</div>
        <div class="pe-need"><span>·</span>Minimum risk: a release close less than ${c.minBeyondAtr.toFixed(2)} ATR past the edge leaves under ${c.minRiskAtr.toFixed(2)} ATR to the stop, and the simulator refuses a fill that close</div>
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
                : html`<div class="wdv2-empty">No book snapshot yet.</div>`}
      <div class="pe-sec">LIQUIDATIONS · last 15 min · this pair</div>
      <div class="pe-flow-row"><span class="pe-fl">LONGS</span><span class="pe-fv neg">${usd(m.liqLongUsd)}</span><span class="pe-fl">SHORTS</span><span class="pe-fv pos">${usd(m.liqShortUsd)}</span></div>
      ${m.liqs.length ? html`<ul class="pe-liqs">${m.liqs.slice(0, 5).map(l => html`<li><span class="dim">${new Date(l.time).toISOString().slice(11, 19)}</span> ${l.liquidated} liquidated · ${usd(l.usd)} @ ${px(l.price)}</li>`)}</ul>`
                  : html`<div class="pe-none dim">none in the last 15 minutes</div>`}
      <div class="pe-foot">No scenario reads order flow. S5 would, and it is untestable in backtest (docs/S5-FINDINGS.md). Display only, not validated.</div>`);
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
        if (closed) return;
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
    if (!recOf(sym) && universe.length) scanPair(sym, st.tf);
    if (!ranges.get(sym)) loadRange(sym);
    renderSoon();
    renderFlow();
  }

  // ── scans ───────────────────────────────────────────────────────
  /** One pair: scan, and remember a failure until a later scan of it succeeds. */
  async function scanPair(sym, tf) {
    inflight.add(sym);
    renderSoon();
    try { await scanner.scan(sym, tf); failures.delete(`${sym}|${tf}`); return true; }
    catch (e) {
      if (e instanceof CancelledError) return true;
      failures.set(`${sym}|${tf}`, e.message);
      log(`${sym}: ${e.message}`, 'log-err');
      return false;
    } finally { inflight.delete(sym); renderSoon(); }
  }

  /** One coin's range, kept apart from its scan: either can fail alone. */
  async function loadRange(sym) {
    if (!rangeDue(sym)) return true;
    rangeBusy.add(sym);
    renderSoon();
    try { await ranges.load(sym); rangeFailures.delete(sym); return true; }
    catch (e) {
      if (e instanceof CancelledError) return true;
      rangeFailures.set(sym, e.message);
      log(`${sym}, 24-hour range: ${e.message}`, 'log-err');
      return false;
    } finally { rangeBusy.delete(sym); renderSoon(); }
  }

  async function scanList(symbols, label) {
    if (!symbols.length) return;
    const token = ++runToken, tf = st.tf;
    st.run = { done: 0, total: symbols.length };
    renderSoon();
    let failed = 0, noRange = 0;
    await Promise.all(symbols.map(async (sym) => {
      const [scanned, ranged] = await Promise.all([scanPair(sym, tf), loadRange(sym)]);
      if (!scanned) failed++;
      if (!ranged) noRange++;
      if (st.run && token === runToken) { st.run.done++; renderSoon(); }
    }));
    if (token !== runToken) return;
    st.run = null;
    const recs = symbols.map(s => scanner.get(s, tf)).filter(Boolean);
    const comp = recs.filter(r => r.compression.state === 'compressed').map(r => r.symbol);
    const rel = recs.filter(r => r.compression.state === 'released').map(r => r.symbol);
    log(`${label} on ${tf}: ${recs.length} scanned${failed ? ` · ${failed} failed` : ''}${noRange ? ` · ${noRange} without a 24-hour range` : ''} · compressed: ${comp.join(', ') || 'none'} · released: ${rel.join(', ') || 'none'}`, comp.length || rel.length ? 'log-ok' : 'log-info');
    if (!st.selected) select(rel[0] ?? comp[0] ?? symbols[0]);
    renderSoon();
  }

  // ── events ──────────────────────────────────────────────────────
  root.addEventListener('click', (ev) => {
    const t = ev.target.closest('button, tr[data-sym]');
    if (!t || t.getAttribute('aria-disabled') === 'true') return;
    if (t.dataset.pick) select(t.dataset.pick);
    else if (t.dataset.scan1) scanPair(t.dataset.scan1, st.tf);
    else if (t.dataset.range1) loadRange(t.dataset.range1);
    else if (t.dataset.act === 'reload') loadUniverse();
    else if (t.dataset.act === 'retry') scanList(scopeRows().map(u => u.symbol).filter(s => failureOf(s) && !fresh(s)), 'Retry');
    else if (t.dataset.act === 'showall') { st.show = 'all'; persist(); renderSoon(); $('[data-show]').focus(); }
    else if (t.dataset.act === 'scan') { if (!st.run) scanList(scopeRows().map(u => u.symbol), 'Scope scan'); }
    else if (t.dataset.act === 'stop') { runToken++; const n = scanQueue.clear(); st.run = null; log(`Stopped — ${n} queued request(s) cancelled`, 'log-warn'); renderSoon(); }
    else if (t.dataset.act === 'auto') { st.auto = !st.auto; persist(); renderToolbar(); log(`Auto-rescan ${st.auto ? 'ON' : 'OFF'}`); }
    else if (t.dataset.tf) { if (t.dataset.tf !== st.tf) { st.tf = t.dataset.tf; lastSeenClose = lastClosedOpen(st.tf); persist(); renderSoon(); scanList(scopeRows().map(u => u.symbol).filter(due), `Scope scan`); } }
    else if (t.dataset.wd) location.hash = `#/watchdog/${t.dataset.wd}/${st.tf}`;
    else if (t.dataset.sym) select(t.dataset.sym);
  });
  $('[data-scope]').addEventListener('change', (ev) => { st.scope = ev.target.value; persist(); renderSoon(); });
  $('[data-show]').addEventListener('change', (ev) => { st.show = ev.target.value; persist(); renderSoon(); });

  const tick = setInterval(() => {
    pollFlowRest();
    renderFlow();
    if (!universe.length && loadError && Date.now() - loadTriedAt > RELOAD_MS) loadUniverse();
    renderToolbar();
    renderAnswer();
    renderRange();
    const lc = lastClosedOpen(st.tf), lh = lastClosedOpen('1h');
    if (lc !== lastSeenClose || lh !== lastSeenHour) {
      if (lc !== lastSeenClose) log(`New ${st.tf} bar closed`);
      lastSeenClose = lc; lastSeenHour = lh;
      if (st.auto && !st.run) {
        const stale = scopeRows().map(u => u.symbol).filter(s => recOf(s) && due(s));
        if (stale.length) setTimeout(() => scanList(stale, 'Auto-rescan'), 3000);
      }
      renderSoon();
    }
  }, 1000);
  const unsub = appState.subscribe(() => renderSoon());

  renderAll();
  // ↑ ↓ move along the pairs.
  tbody.addEventListener('keydown', (ev) => {
    if (!ev.target.dataset?.pick || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return;
    ev.preventDefault();
    const col = [...tbody.querySelectorAll('[data-pick]')];
    const next = col[col.indexOf(ev.target) + (ev.key === 'ArrowDown' ? 1 : -1)];
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: 'nearest' });
  });

  async function loadUniverse() {
    if (loading) return;
    loading = true;
    loadTriedAt = Date.now();
    try {
      universe = await getUniverse();
      coins = coinRanks(universe);
      if (closed) return;
      loadError = null;
      log(`Universe: ${universe.length} trading perpetuals`);
      if (st.selected) select(st.selected);
      scanList(scopeRows().map(x => x.symbol).filter(due), st.scope === 'book' ? (BOOK_RUNS ? 'Book scan' : 'Majors scan') : 'Scope scan')
        .then(() => { if (!closed && !scopeRows().some(x => !fresh(x.symbol))) log('Scope is fresh for this bar (shared cache with TradeRecon)'); });
    } catch (e) {
      if (e.message !== loadError) log(`Universe load failed: ${e.message}`, 'log-err');
      loadError = e.message;
    } finally {
      loading = false;
      renderSoon();
    }
  }
  loadUniverse();

  return () => {
    closed = true;
    runToken++;
    scanQueue.clear();
    clearInterval(tick);
    cancelAnimationFrame(raf);
    unsub();
    closeFlow?.();
  };
}
