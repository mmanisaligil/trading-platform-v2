// ══════════════════════════════════════════════════════════════════
// SCREEN · STOCK RECON — the stock track's universe, live (P0)
//
// Universe us-eq-v1 (src/stocks/universe.js): every row is a Binance TradFi
// perp (the venue) beside its US tape (Alpaca IEX, through the local proxy).
// What it answers before any strategy exists:
//   - is the US session open, and how long until the bell;
//   - does the perp agree with the tape right now (basis, bp) — it should
//     during regular hours (P1 measured ~5–8 bp median on NVDA/SPY);
//   - what the venue costs to cross (spread) and to hold (funding);
//   - what the $10 × 3x position actually buys, and whether it splits 50/50.
// The SIGNAL column stays empty until P2 decides which strategies survive.
// ══════════════════════════════════════════════════════════════════

import { html, render } from '../lib/html.js';
import { px, ago } from '../lib/format.js';
import { appState } from '../app-state.js';
import { fetchEquityPerps } from '../../adapters/binance.js';
import { fetchSnapshots } from '../../adapters/alpaca.js';
import { UNIVERSE, UNIVERSE_ID, UNIVERSE_FROZEN } from '../../stocks/universe.js';
import { planSize, ACCOUNT } from '../../stocks/sizing.js';
import { sessionView, longCountdown } from '../stocks/session-view.js';
import { sessionAt } from '../../markets/us-session.js';

const PREFS_KEY = 'ss.stockrecon.prefs.v1';
const FILTERS = { all: 'ALL TICKERS', split: 'SPLITS 50/50', wide: 'BASIS > 25 bp', movers: 'MOVERS ±3%' };
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) ?? {}; } catch { return {}; } };
const savePrefs = (p) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* storage blocked */ } };

const compactVol = (v) => !Number.isFinite(v) ? '—' : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`;
const signed = (v, d = 2, unit = '%') => (Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}${unit}` : '—');
const cls = (v) => (!Number.isFinite(v) || v === 0 ? 'dim' : v > 0 ? 'pos' : 'neg');

/**
 * The close a move is measured from: while today's session is running (RTH or
 * after-hours) that is the previous session's close; otherwise — overnight,
 * weekends, pre-market — the most recent COMPLETED session's close. Using the
 * snapshot's prevDailyBar blindly measures a Sunday against Thursday.
 */
export function referenceClose(snap, session) {
  if (!snap) return null;
  const todayRunning = session?.day && (session.state === 'RTH' || session.state === 'POST')
    && snap.dayAt != null && snap.dayAt >= session.day.preOpen - 12 * 3_600_000;
  return todayRunning ? snap.prevClose : (snap.dayClose ?? snap.prevClose);
}

/** One row's derived numbers (pure, exported for tests). */
export function reconRow(u, perp, snap, session = null) {
  const price = perp?.price ?? null;
  const ref = referenceClose(snap, session);
  const mid = perp?.bid && perp?.ask ? (perp.bid + perp.ask) / 2 : null;
  const size = price ? planSize({ price, stepSize: perp.stepSize, minNotional: perp.minNotional }) : null;
  return {
    ...u,
    price,
    refClose: ref,
    dayPct: price && ref ? (price / ref - 1) * 100 : null,
    stockLast: snap?.last ?? null,
    stockAt: snap?.lastAt ?? null,
    basisBp: price && snap?.last ? (price / snap.last - 1) * 1e4 : null,
    spreadBp: mid ? (perp.ask - perp.bid) / mid * 1e4 : null,
    funding: perp?.funding ?? null,
    quoteVol: perp?.quoteVol ?? null,
    size,
  };
}

export function mountStockRecon(root, { go }) {
  const prefs = loadPrefs();
  const st = { filter: FILTERS[prefs.filter] ? prefs.filter : 'all', search: '', sortCol: 'rank', sortDir: 1, auto: prefs.auto !== false };
  const persist = () => savePrefs({ filter: st.filter, auto: st.auto });
  let rows = [], loadedAt = null, busy = false, err = { perp: null, tape: null };

  root.className = 'screen';
  render(root, html`
    <div class="module-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:var(--green)">▣</span><span class="mh-title">STOCK RECON</span>
        <span class="mh-sub">Universe ${UNIVERSE_ID} · ${UNIVERSE.length} tickers (frozen ${UNIVERSE_FROZEN}) · Binance TradFi perp vs the US tape</span>
      </div>
      <div class="mh-right"><div class="ctx-chips" data-chips></div></div>
    </div>
    <div class="module-toolbar">
      <button class="btn-primary" data-act="refresh">↺ REFRESH</button>
      <button class="btn-ghost" data-act="auto"></button>
      <div class="toolbar-filters">
        <input class="search-box" data-search placeholder="Search ticker…" spellcheck="false" autocomplete="off"/>
        <select class="filter-sel" data-filter>${Object.entries(FILTERS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
      </div>
      <span class="toolbar-note" data-age></span>
    </div>
    <div class="recon-banner stock-banner" data-banner></div>
    <div class="table-wrap">
      <table class="data-table stock-table">
        <thead><tr data-head></tr></thead>
        <tbody data-body><tr><td colspan="14" class="table-empty">Loading the perps and the tape…</td></tr></tbody>
      </table>
    </div>`);

  const $ = (s) => root.querySelector(s);
  const tbody = $('[data-body]');
  $('[data-filter]').value = st.filter;

  const COLS = [
    ['rank', '#', ''], ['ticker', 'TICKER', ''], ['price', 'PERP LAST', 'num'], ['dayPct', 'VS LAST CLOSE', 'num'],
    ['stockLast', 'TAPE LAST (IEX)', 'num'], ['stockAt', 'PRINT', 'num'], ['basisBp', 'BASIS', 'num'], ['spreadBp', 'SPREAD', 'num'],
    ['funding', 'FUNDING', 'num'], ['quoteVol', 'PERP 24H VOL', 'num'], ['qty', `QTY @ $${ACCOUNT.marginPerPositionUsd}×${ACCOUNT.leverage}`, 'num'],
    ['legs', 'TP1 / TP2', 'num'], ['signal', 'SIGNAL', ''], ['act', '', ''],
  ];
  const TITLES = {
    basisBp: 'Perp last vs the tape’s last print, in basis points. Meaningful only while the US session is open; off-hours the tape is stale.',
    spreadBp: 'Binance best ask − best bid, in bp of mid: the cost of crossing once.',
    funding: 'Last funding rate (settles 00/08/16 UTC; 16:00 UTC is inside US regular hours).',
    qty: 'Contracts the $10 margin × 3x buys, rounded DOWN to the 0.01 step.',
    legs: 'TP1 / TP2 quantities. An odd step count puts the extra step on TP1. ✕ = cannot split.',
    signal: 'Empty until P2: no stock strategy has passed the backtest yet.',
    stockAt: 'Age of the last IEX print.',
    dayPct: 'Perp last vs the last completed session’s close (the previous close while today’s session runs).',
  };
  render($('[data-head]'), html`${COLS.map(([k, label, c]) => html`<th class="${c} ${['act', 'signal', 'legs'].includes(k) ? '' : 'sortable'}" data-sort="${k}" title="${TITLES[k] ?? ''}">${label}</th>`)}`);

  const sortKey = {
    rank: r => r.rank, ticker: r => r.ticker, price: r => r.price, dayPct: r => r.dayPct ?? -Infinity, stockLast: r => r.stockLast,
    stockAt: r => r.stockAt ?? 0, basisBp: r => Math.abs(r.basisBp ?? 0), spreadBp: r => r.spreadBp ?? Infinity,
    funding: r => r.funding ?? 0, quoteVol: r => r.quoteVol ?? 0, qty: r => r.size?.qty ?? 0,
  };

  function visible() {
    let v = rows;
    const q = st.search.trim().toUpperCase();
    if (q) v = v.filter(r => r.ticker.includes(q) || r.perp.includes(q));
    if (st.filter === 'split') v = v.filter(r => r.size?.feasible);
    if (st.filter === 'wide') v = v.filter(r => Math.abs(r.basisBp ?? 0) > 25);
    if (st.filter === 'movers') v = v.filter(r => Math.abs(r.dayPct ?? 0) >= 3);
    const k = sortKey[st.sortCol] ?? sortKey.rank;
    return [...v].sort((a, b) => { const x = k(a), y = k(b); return (x > y ? 1 : x < y ? -1 : 0) * st.sortDir; });
  }

  function paintTable() {
    const sv = sessionView(appState.get().market);
    const live = sv.state === 'RTH';
    const v = visible();
    if (!v.length) { render(tbody, html`<tr><td colspan="${COLS.length}" class="table-empty">${rows.length ? 'No ticker matches the filter.' : (err.perp ?? 'Loading…')}</td></tr>`); return; }
    render(tbody, html`${v.map(r => html`
      <tr>
        <td class="dim">${r.rank}</td>
        <td><b>${r.ticker}</b> <span class="dim small">${r.perp}</span></td>
        <td class="num">${px(r.price)}</td>
        <td class="num ${cls(r.dayPct)}">${signed(r.dayPct)}</td>
        <td class="num">${px(r.stockLast)}</td>
        <td class="num dim">${r.stockAt ? ago(r.stockAt) : '—'}</td>
        <td class="num ${live ? (Math.abs(r.basisBp ?? 0) > 25 ? 'warn' : '') : 'dim'}" title="${live ? '' : 'Off-hours: the tape is stale, the basis is not a tracking error'}">${signed(r.basisBp, 1, ' bp')}</td>
        <td class="num ${(r.spreadBp ?? 0) > 10 ? 'warn' : ''}">${Number.isFinite(r.spreadBp) ? `${r.spreadBp.toFixed(1)} bp` : '—'}</td>
        <td class="num ${cls(r.funding)}">${Number.isFinite(r.funding) ? `${(r.funding * 100).toFixed(4)}%` : '—'}</td>
        <td class="num">${compactVol(r.quoteVol)}</td>
        <td class="num">${r.size ? html`${r.size.qty} <span class="dim small">$${r.size.notional.toFixed(2)}</span>` : '—'}</td>
        <td class="num ${r.size?.feasible ? '' : 'neg'}" title="${r.size?.reasons?.join('; ') ?? ''}">${r.size?.feasible ? `${r.size.tp1Qty} / ${r.size.tp2Qty}` : '✕'}</td>
        <td class="dim">—</td>
        <td><button class="btn-ghost btn-xs" data-ticket="${r.perp}" title="Open the order ticket">✎</button></td>
      </tr>`)}`);
  }

  function paintChrome() {
    const sv = sessionView(appState.get().market);
    const n = rows.length;
    const split = rows.filter(r => r.size?.feasible).length;
    const basisLive = rows.map(r => r.basisBp).filter(Number.isFinite).map(Math.abs).sort((a, b) => a - b);
    const medBasis = basisLive.length ? basisLive[basisLive.length >> 1] : null;
    render($('[data-chips]'), html`
      <div class="ctx-chip"><span class="status-dot ${sv.cls}"></span><span class="cc-val">${sv.text ?? '—'}</span></div>
      ${sv.ready && html`<div class="ctx-chip"><span class="cc-lbl">${sv.boundary} IN</span><span class="cc-val">${longCountdown(sv.inMs)}</span></div>`}
      <div class="ctx-chip"><span class="cc-lbl">SPLITS</span><span class="cc-val">${split}/${n}</span></div>
      <div class="ctx-chip"><span class="cc-lbl">MED |BASIS|</span><span class="cc-val">${medBasis == null ? '—' : `${medBasis.toFixed(1)} bp`}</span></div>`);
    $('[data-act="auto"]').textContent = st.auto ? '⟳ AUTO ON' : '⟳ AUTO OFF';
    $('[data-act="auto"]').classList.toggle('on', st.auto);
    $('[data-age]').textContent = loadedAt ? `updated ${ago(loadedAt)}${busy ? ' · refreshing…' : ''}` : busy ? 'loading…' : '';
    const banner = !sv.ready
      ? html`<b>US calendar unavailable.</b> ${sv.error ?? ''} The perps still load; session state needs the Alpaca proxy (<code>npm run dev</code>).`
      : sv.state === 'RTH'
        ? html`<b>Regular session.</b> Intraday plan: entries now, every position flat before the close in <b>${longCountdown(sv.inMs)}</b>.${sv.earlyClose ? html` <b class="warn">Early close today.</b>` : ''}`
        : html`<b>${sv.text}.</b> The perps trade around the clock, but the tape is ${sv.state === 'CLOSED' ? 'shut' : 'thin (extended hours)'}: basis is not a tracking error now, and the intraday plan only opens positions in regular hours. Next open in <b>${longCountdown(sv.inMs)}</b>.`;
    render($('[data-banner]'), html`${banner}${err.tape ? html` <span class="warn">· Tape: ${err.tape}</span>` : ''}${err.perp ? html` <span class="neg">· Perps: ${err.perp}</span>` : ''}`);
  }

  async function refresh() {
    if (busy) return;
    busy = true; paintChrome();
    const [perps, snaps] = await Promise.allSettled([fetchEquityPerps(), fetchSnapshots(UNIVERSE.map(u => u.ticker))]);
    err.perp = perps.status === 'rejected' ? perps.reason.message : null;
    err.tape = snaps.status === 'rejected' ? snaps.reason.message : null;
    if (perps.status === 'fulfilled') {
      const snapMap = snaps.status === 'fulfilled' ? snaps.value : new Map();
      const m = appState.get().market;
      const session = m.days ? sessionAt(Date.now(), m.days) : null;
      rows = UNIVERSE.map((u, i) => reconRow({ ...u, rank: i + 1 }, perps.value.get(u.perp), snapMap.get(u.ticker), session));
      loadedAt = Date.now();
    }
    busy = false;
    paintChrome(); paintTable();
  }

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-ticket]');
    if (t) return go(`ticket/${t.dataset.ticket}`);
    const s = e.target.closest('th[data-sort].sortable');
    if (s) { const k = s.dataset.sort; st.sortDir = st.sortCol === k ? -st.sortDir : 1; st.sortCol = k; paintTable(); return; }
    const a = e.target.closest('[data-act]');
    if (a?.dataset.act === 'refresh') refresh();
    if (a?.dataset.act === 'auto') { st.auto = !st.auto; persist(); paintChrome(); }
  });
  $('[data-search]').addEventListener('input', (e) => { st.search = e.target.value; paintTable(); });
  $('[data-filter]').addEventListener('change', (e) => { st.filter = e.target.value; persist(); paintTable(); });

  // AUTO: every 15 s while the US tape is live (pre, regular, after-hours), every 60 s when shut.
  let lastAuto = 0;
  const timer = setInterval(() => {
    paintChrome();
    if (!st.auto) return;
    const s = sessionView(appState.get().market).state;
    const every = s && s !== 'CLOSED' ? 15_000 : 60_000;
    if (Date.now() - lastAuto >= every) { lastAuto = Date.now(); refresh(); }
  }, 1000);
  const unsub = appState.subscribe(() => paintChrome());

  lastAuto = Date.now();
  refresh();
  return () => { clearInterval(timer); unsub(); };
}
