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
// There is no SIGNAL column: no stock strategy has passed a backtest (P2), and
// the answer line says so once instead of sixty empty cells.
// ══════════════════════════════════════════════════════════════════

import { html, render, repaint } from '../lib/html.js';
import { answerSlot, setAnswer } from '../lib/answer.js';
import { createPrefs } from '../lib/prefs.js';
import { ago } from '../lib/format.js';
import { appState } from '../app-state.js';
import { fetchEquityPerps } from '../../adapters/binance.js';
import { fetchSnapshots } from '../../adapters/alpaca.js';
import { UNIVERSE, UNIVERSE_ID, UNIVERSE_FROZEN } from '../../stocks/universe.js';
import { planSize, ACCOUNT } from '../../stocks/sizing.js';
import { sessionView, tickCounts } from '../stocks/session-view.js';
import { sessionAnswer } from '../stocks/session-answer.js';
import { sessionAt } from '../../markets/us-session.js';

const store = createPrefs('ss.stockrecon.prefs.v1');
const WIDE_BP = 25, SPREAD_BP = 10;
const FILTERS = { all: 'ALL TICKERS', split: 'SPLITS 50/50', wide: `BASIS > ${WIDE_BP} bp`, movers: 'MOVERS ±3%' };

const compactVol = (v) => !Number.isFinite(v) ? '—' : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`;
const signed = (v, d = 2, unit = '%') => (Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}${unit}` : '—');
const fixed = (v, d = 2) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
// Quantities to the contract step's decimals, so a column of them lines up.
const qty = (v) => (Number.isFinite(v) ? (Number.isInteger(+(v * 100).toFixed(6)) ? v.toFixed(2) : String(v)) : '—');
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
  const prefs = store.load();
  const st = { filter: FILTERS[prefs.filter] ? prefs.filter : 'all', search: '', sortCol: 'rank', sortDir: 1, auto: prefs.auto !== false };
  const persist = () => store.save({ filter: st.filter, auto: st.auto });
  let rows = [], perpsAt = null, tape = new Map(), tapeAt = null, busy = false, err = { perp: null, tape: null };

  root.className = 'screen';
  render(root, html`
    <div class="module-header answer-header">
      <div class="mh-left"><span class="mh-icon" style="color:var(--green)">▣</span><span class="mh-title">STOCK RECON</span></div>
      ${answerSlot()}
    </div>
    <div class="module-toolbar">
      <button class="btn-primary" data-act="refresh">REFRESH</button>
      <button class="btn-ghost" data-act="auto"></button>
      <div class="toolbar-filters">
        <input class="search-box" data-search placeholder="Search ticker…" aria-label="Search ticker" spellcheck="false" autocomplete="off"/>
        <select class="filter-sel" data-filter aria-label="Filter the tickers">${Object.entries(FILTERS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select>
      </div>
      <span class="toolbar-note" data-age></span>
      <span class="toolbar-note toolbar-spacer" data-totals></span>
    </div>
    <div class="table-wrap stock-wrap">
      <table class="data-table stock-table">
        <thead><tr data-head></tr></thead>
        <tbody data-body><tr><td colspan="13" class="table-empty">Loading the perps and the tape…</td></tr></tbody>
      </table>
    </div>
    <div class="stock-foot">
      <span>Last close: the last completed session's. Print: age of the tape's last trade on IEX.</span>
      <span>Basis: the perp's last price against the tape's last print. Yellow above ${WIDE_BP} bp while the market is open; when it is shut the tape is old and the basis means little.</span>
      <span>Spread: ask minus bid. Yellow above ${SPREAD_BP} bp.</span>
      <span>Funding settles at 00, 08 and 16 UTC.</span>
      <span>Quantity: what $${ACCOUNT.marginPerPositionUsd} margin × ${ACCOUNT.leverage}x buys, rounded down to the contract step. An odd step goes to TP1.</span>
      <span>Universe ${UNIVERSE_ID}, frozen ${UNIVERSE_FROZEN}.</span>
    </div>`);

  const $ = (s) => root.querySelector(s);
  const tbody = $('[data-body]'), headEl = $('[data-head]');
  $('[data-filter]').value = st.filter;

  const COLS = [
    ['rank', '#', ''], ['ticker', 'TICKER', 'tick-th'], ['price', 'PERP LAST', 'num'], ['dayPct', 'VS LAST CLOSE', 'num'],
    ['stockLast', 'TAPE LAST (IEX)', 'num'], ['stockAt', 'PRINT', 'num'], ['basisBp', 'BASIS', 'num'], ['spreadBp', 'SPREAD', 'num'],
    ['funding', 'FUNDING', 'num'], ['quoteVol', 'PERP 24H VOL', 'num'], ['qty', 'QUANTITY', 'num'],
    ['legs', 'TP1 / TP2', 'num'], ['act', '', ''],
  ];
  function paintHead() {
    repaint(headEl, html`${COLS.map(([k, label, c]) => {
      if (!sortKey[k]) return html`<th class="${c}">${label || html`<span class="sr-only">Order ticket</span>`}</th>`;
      const on = st.sortCol === k;
      return html`<th class="sortable ${c}" aria-sort="${!on ? 'none' : st.sortDir === -1 ? 'descending' : 'ascending'}"><button class="th-sort" data-sort="${k}" data-k="sort:${k}">${label}<span class="tri">${on ? (st.sortDir === -1 ? '↓' : '↑') : ''}</span></button></th>`;
    })}`);
  }

  // A missing value is null and always sorts last.
  const sortKey = {
    rank: r => r.rank, ticker: r => r.ticker, price: r => r.price, dayPct: r => r.dayPct, stockLast: r => r.stockLast,
    stockAt: r => r.stockAt, basisBp: r => (r.basisBp == null ? null : Math.abs(r.basisBp)), spreadBp: r => r.spreadBp,
    funding: r => r.funding, quoteVol: r => r.quoteVol, qty: r => r.size?.qty ?? null,
  };

  function visible() {
    let v = rows;
    const q = st.search.trim().toUpperCase();
    if (q) v = v.filter(r => r.ticker.includes(q) || r.perp.includes(q));
    if (st.filter === 'split') v = v.filter(r => r.size?.feasible);
    if (st.filter === 'wide') v = v.filter(r => Math.abs(r.basisBp ?? 0) > WIDE_BP);
    if (st.filter === 'movers') v = v.filter(r => Math.abs(r.dayPct ?? 0) >= 3);
    const k = sortKey[st.sortCol] ?? sortKey.rank;
    return [...v].sort((a, b) => {
      const x = k(a), y = k(b);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return (x > y ? 1 : x < y ? -1 : 0) * st.sortDir;
    });
  }

  function paintTable() {
    const sv = sessionView(appState.get().market);
    const live = sv.state === 'RTH' && !err.tape;   // an old tape makes the basis meaningless too
    const v = visible();
    if (!v.length) {
      repaint(tbody, html`<tr><td colspan="${COLS.length}" class="table-empty">${rows.length
        ? html`No ticker matches. <button class="btn-ghost" data-act="showall" data-k="showall">SHOW ALL ${rows.length}</button>`
        : err.perp ? 'No prices yet: Binance could not be read.' : 'Loading the perps and the tape…'}</td></tr>`);
      return;
    }
    repaint(tbody, html`${v.map(r => html`
      <tr>
        <td class="dim">${r.rank}</td>
        <td class="cell-tick"><b>${r.ticker}</b> <span class="dim">${r.perp}</span></td>
        <td class="num">${fixed(r.price)}</td>
        <td class="num ${cls(r.dayPct)}">${signed(r.dayPct)}</td>
        <td class="num">${fixed(r.stockLast)}</td>
        <td class="num dim">${r.stockAt ? ago(r.stockAt) : '—'}</td>
        <td class="num ${live ? (Math.abs(r.basisBp ?? 0) > WIDE_BP ? 'warn' : '') : 'dim'}">${signed(r.basisBp, 1, ' bp')}</td>
        <td class="num ${(r.spreadBp ?? 0) > SPREAD_BP ? 'warn' : ''}">${Number.isFinite(r.spreadBp) ? `${r.spreadBp.toFixed(1)} bp` : '—'}</td>
        <td class="num ${r.funding ? '' : 'dim'}">${Number.isFinite(r.funding) ? signed(r.funding * 100, 4) : '—'}</td>
        <td class="num">${compactVol(r.quoteVol)}</td>
        <td class="num">${r.size ? html`${qty(r.size.qty)} <span class="dim">$${r.size.notional.toFixed(2)}</span>` : '—'}</td>
        <td class="num ${r.size?.feasible === false ? 'neg' : ''}" title="${r.size?.reasons?.join('; ') ?? ''}">${!r.size ? '—' : r.size.feasible ? `${qty(r.size.tp1Qty)} / ${qty(r.size.tp2Qty)}` : 'cannot split'}</td>
        <td><button class="btn-ghost btn-xs" data-ticket="${r.perp}" data-k="ticket:${r.perp}" aria-label="Order ticket for ${r.ticker}">TICKET</button></td>
      </tr>`)}`);
  }

  function paintChrome() {
    const sv = sessionView(appState.get().market);
    const a = sessionAnswer(sv);
    const faults = [];
    if (err.perp) faults.push(perpsAt ? `Binance not read: the perp prices are from ${ago(perpsAt)}.` : `Binance not read (${err.perp}).`);
    if (err.tape) faults.push(tapeAt ? `US tape not read: its prices are from ${ago(tapeAt)}.` : `US tape not read (${err.tape}), so there is no basis.`);
    const nothing = err.perp && !rows.length;
    setAnswer(root, {
      kind: nothing ? 'error' : faults.length || a.kind === 'stale' ? 'stale' : 'plain',
      head: nothing ? 'NO PRICES' : a.head,
      body: html`${!nothing && html`<span class="answer-detail">${a.detail}</span>`}
        ${faults.length > 0 && html`<span class="answer-detail warn">${faults.join(' ')}</span><button class="btn-ghost" data-act="refresh" data-k="retry">RETRY</button>`}
        <span class="answer-detail dim">No stock strategy has passed its backtest yet, so nothing here is a signal.</span>`,
    });
    tickCounts(root, sv);

    const basis = rows.map(r => r.basisBp).filter(Number.isFinite).map(Math.abs).sort((x, y) => x - y);
    $('[data-totals]').textContent = rows.length
      ? `${rows.length} tickers · ${rows.filter(r => r.size?.feasible).length} split into two exits${basis.length ? ` · median basis ${basis[basis.length >> 1].toFixed(1)} bp` : ''}` : '';
    const auto = $('[data-act="auto"]');
    auto.textContent = st.auto ? 'AUTO: ON' : 'AUTO: OFF';
    auto.setAttribute('aria-pressed', String(st.auto));
    auto.classList.toggle('on', st.auto);
    $('[data-age]').textContent = perpsAt ? `updated ${ago(perpsAt)}${busy ? ' · refreshing…' : ''}` : busy ? 'loading…' : '';
  }

  let closed = false;
  async function refresh() {
    if (busy) return;
    busy = true; paintChrome();
    const [perps, snaps] = await Promise.allSettled([fetchEquityPerps(), fetchSnapshots(UNIVERSE.map(u => u.ticker))]);
    if (closed) return;
    err.perp = perps.status === 'rejected' ? perps.reason.message : null;
    err.tape = snaps.status === 'rejected' ? snaps.reason.message : null;
    if (snaps.status === 'fulfilled') { tape = snaps.value; tapeAt = Date.now(); }
    if (perps.status === 'fulfilled') {
      const m = appState.get().market;
      const session = m.days ? sessionAt(Date.now(), m.days) : null;
      rows = UNIVERSE.map((u, i) => reconRow({ ...u, rank: i + 1 }, perps.value.get(u.perp), tape.get(u.ticker), session));
      perpsAt = Date.now();
    }
    busy = false;
    paintChrome(); paintTable();
  }

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-ticket]');
    if (t) return go(`ticket/${t.dataset.ticket}`);
    const s = e.target.closest('[data-sort]');
    if (s) {
      const k = s.dataset.sort;
      if (st.sortCol !== k) { st.sortCol = k; st.sortDir = k === 'rank' || k === 'ticker' ? 1 : -1; }
      else if (st.sortDir === -1 && k !== 'rank') st.sortDir = 1;
      else { st.sortCol = 'rank'; st.sortDir = 1; }
      paintHead(); paintTable(); return;
    }
    const a = e.target.closest('[data-act]');
    if (a?.dataset.act === 'refresh') refresh();
    if (a?.dataset.act === 'showall') { st.filter = 'all'; st.search = ''; $('[data-filter]').value = 'all'; $('[data-search]').value = ''; persist(); paintTable(); $('[data-search]').focus(); }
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
  paintHead();
  refresh();
  return () => { closed = true; clearInterval(timer); unsub(); };
}
