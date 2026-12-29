// ══════════════════════════════════════════════════════════════════
// SCREEN · ORDER TICKET — the manual-entry plan for one stock position
//
// The account rule (src/stocks/sizing.js): $10 margin × 3x per ticker, five
// slots, intraday only, 50% off at TP1, 50% at TP2, stop to break-even after
// TP1. The operator supplies side, entry, SL, TP1, TP2 (by price, or by stop
// distance and R multiples); the ticket returns the exact Binance quantities
// for each leg, the dollars on each path, and the order steps to type in.
//
// The panel has no order path and never will from this screen: the ticket is
// text for a human to enter on Binance.
// ══════════════════════════════════════════════════════════════════

import { html, render } from '../lib/html.js';
import { px } from '../lib/format.js';
import { appState } from '../app-state.js';
import { getJSON, fetchEquityPerps } from '../../adapters/binance.js';
import { UNIVERSE } from '../../stocks/universe.js';
import { ACCOUNT, planSize, roundTo, ticket as makeTicket, slots } from '../../stocks/sizing.js';
import { sessionView, longCountdown } from '../stocks/session-view.js';

const PREFS_KEY = 'ss.ticket.prefs.v1';
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) ?? {}; } catch { return {}; } };
const savePrefs = (p) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* storage blocked */ } };
const usd = (v) => (Number.isFinite(v) ? `${v < 0 ? '−' : v > 0 ? '+' : ''}$${Math.abs(v).toFixed(2)}` : '—');
const toTick = (v, tick) => (Number.isFinite(v) ? roundTo(v, tick) : NaN);

/** Prices from a stop distance and R multiples (pure, exported for tests). */
export function levelsFromR({ side, entry, slPct, tp1R, tp2R, tick = 0.01 }) {
  const d = entry * slPct / 100, s = side === 'LONG' ? 1 : -1;
  return { sl: toTick(entry - s * d, tick), tp1: toTick(entry + s * d * tp1R, tick), tp2: toTick(entry + s * d * tp2R, tick) };
}

/**
 * fundingExposure({ side, qty, entry, rate, nextAt, closeAt }) → { crosses, usd } (pure, exported for tests)
 * Whether the next funding settlement lands before the intraday exit (the bell),
 * and what it would cost: longs pay a positive rate, shorts receive it. P1 found
 * 3% of settlements at |rate| ≥ 0.10%, up to the 2% cap on crypto-linked names
 * (BNC, MSTR, CRCL, COIN) — at a 1% stop that is 2R in one print.
 */
export function fundingExposure({ side, qty, entry, rate, nextAt, closeAt }) {
  if (![qty, entry, rate, nextAt].every(Number.isFinite)) return { crosses: false, usd: 0 };
  const crosses = !Number.isFinite(closeAt) || nextAt <= closeAt;
  return { crosses, usd: crosses ? -(side === 'LONG' ? 1 : -1) * qty * entry * rate : 0 };
}

/** The ticket as plain text, for the clipboard. */
export function ticketText(t, c, closeLabel) {
  const open = t.side === 'LONG' ? 'BUY' : 'SELL', close = t.side === 'LONG' ? 'SELL' : 'BUY';
  return [
    `${c.symbol} ${t.side} · isolated · ${ACCOUNT.leverage}x`,
    `1. Entry   ${open} ${t.qty} @ ${t.entry}`,
    `2. Stop    STOP_MARKET ${close} ${t.qty} trigger ${t.sl} · reduce-only`,
    `3. TP1     LIMIT ${close} ${t.tp1Qty} @ ${t.tp1} · reduce-only`,
    `4. TP2     LIMIT ${close} ${t.tp2Qty} @ ${t.tp2} · reduce-only`,
    `5. TP1 filled → move the stop to ${t.entry} for ${t.tp2Qty}`,
    `6. Flat before the close${closeLabel ? ` (${closeLabel})` : ''}`,
    `Risk ${usd(t.usd.stop)} · TP1→BE ${usd(t.usd.tp1ThenBE)} · TP1+TP2 ${usd(t.usd.tp1ThenTp2)}`,
  ].join('\n');
}

export function mountOrderTicket(root, { params = [] }) {
  const prefs = loadPrefs();
  const st = {
    symbol: UNIVERSE.some(u => u.perp === params[0]) ? params[0] : (prefs.symbol ?? 'NVDAUSDT'),
    side: prefs.side === 'SHORT' ? 'SHORT' : 'LONG',
    entry: null, sl: null, tp1: null, tp2: null,
    slPct: prefs.slPct ?? 1.0, tp1R: prefs.tp1R ?? 1.0, tp2R: prefs.tp2R ?? 2.0,
    open: Number.isInteger(prefs.open) ? prefs.open : 0,
  };
  let contract = null, last = null, err = null;
  let loadId = 0;                                         // the newest load; older answers are dropped
  let retry = false;                                      // the last load lost its connection
  const persist = () => savePrefs({ symbol: st.symbol, side: st.side, slPct: st.slPct, tp1R: st.tp1R, tp2R: st.tp2R, open: st.open });

  root.className = 'screen';
  render(root, html`
    <div class="module-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:var(--yellow)">✎</span><span class="mh-title">ORDER TICKET</span>
        <span class="mh-sub">Manual entry on Binance · $${ACCOUNT.marginPerPositionUsd} × ${ACCOUNT.leverage}x · 50% at TP1, 50% at TP2 · stop to break-even after TP1</span>
      </div>
      <div class="mh-right"><div class="ctx-chips" data-chips></div></div>
    </div>
    <div class="module-body ticket-body">
      <section class="wdv2-panel ticket-form">
        <div class="wdv2-ptitle">PLAN</div>
        <label>Ticker
          <select data-f="symbol">${UNIVERSE.map(u => html`<option value="${u.perp}">${u.ticker} · ${u.perp}</option>`)}</select>
        </label>
        <div class="side-toggle">
          <button class="btn-ghost" data-side="LONG">▲ LONG</button>
          <button class="btn-ghost" data-side="SHORT">▼ SHORT</button>
        </div>
        <label>Entry <span class="dim" data-last></span>
          <span class="row"><input type="number" step="any" data-f="entry"/><button class="btn-ghost btn-xs" data-act="last">USE LAST</button></span>
        </label>
        <fieldset class="r-fill">
          <legend>Fill from stop distance and R</legend>
          <label>SL %<input type="number" step="0.05" min="0.05" data-f="slPct"/></label>
          <label>TP1 R<input type="number" step="0.25" min="0.25" data-f="tp1R"/></label>
          <label>TP2 R<input type="number" step="0.25" min="0.25" data-f="tp2R"/></label>
          <button class="btn-ghost" data-act="fill">⇣ FILL LEVELS</button>
        </fieldset>
        <label>Stop loss<input type="number" step="any" data-f="sl"/></label>
        <label>TP1 <span class="dim">(${Math.round(ACCOUNT.tp1Fraction * 100)}%)</span><input type="number" step="any" data-f="tp1"/></label>
        <label>TP2 <span class="dim">(rest)</span><input type="number" step="any" data-f="tp2"/></label>
        <label>Positions already open <span class="dim">(of ${ACCOUNT.maxPositions})</span><input type="number" min="0" max="${ACCOUNT.maxPositions}" step="1" data-f="open"/></label>
      </section>
      <section class="ticket-out" data-out></section>
    </div>`);

  const $ = (s) => root.querySelector(s);
  const field = (k) => root.querySelector(`[data-f="${k}"]`);
  const num = (k) => { const v = parseFloat(field(k).value); return Number.isFinite(v) ? v : null; };
  const setField = (k, v) => { field(k).value = Number.isFinite(v) ? String(v) : ''; };

  function syncInputs() {
    field('symbol').value = st.symbol;
    ['entry', 'sl', 'tp1', 'tp2', 'slPct', 'tp1R', 'tp2R', 'open'].forEach(k => setField(k, st[k]));
    root.querySelectorAll('[data-side]').forEach(b => b.classList.toggle('on', b.dataset.side === st.side));
  }

  function fill() {
    if (!contract || !Number.isFinite(st.entry)) return;  // no tick size yet; the load fills the levels
    Object.assign(st, levelsFromR({ side: st.side, entry: st.entry, slPct: st.slPct, tp1R: st.tp1R, tp2R: st.tp2R, tick: contract.tickSize }));
    syncInputs(); paintOut();
  }

  function paintChips() {
    const sv = sessionView(appState.get().market);
    const sl = slots(st.open);
    render($('[data-chips]'), html`
      <div class="ctx-chip"><span class="status-dot ${sv.cls}"></span><span class="cc-val">${sv.text ?? '—'}</span></div>
      ${sv.ready && html`<div class="ctx-chip"><span class="cc-lbl">${sv.boundary} IN</span><span class="cc-val">${longCountdown(sv.inMs)}</span></div>`}
      <div class="ctx-chip"><span class="cc-lbl">SLOTS FREE</span><span class="cc-val ${sl.free ? '' : 'neg'}">${sl.free}/${ACCOUNT.maxPositions}</span></div>`);
    $('[data-last]').textContent = last ? `last ${px(last)}` : '';
  }

  function paintOut() {
    const out = $('[data-out]');
    if (!contract) { render(out, html`<div class="wdv2-panel"><div class="wdv2-empty">${err ?? 'Loading the contract…'}</div></div>`); return; }
    const price = st.entry ?? last;
    const size = planSize({ price, stepSize: contract.stepSize, minNotional: contract.minNotional });
    const sv = sessionView(appState.get().market);
    const sl = slots(st.open);
    const ready = [st.entry, st.sl, st.tp1, st.tp2].every(Number.isFinite);
    const t = ready ? makeTicket({ side: st.side, entry: st.entry, sl: st.sl, tp1: st.tp1, tp2: st.tp2, size, maintPct: contract.maintPct }) : null;
    const warnings = [];
    if (sv.ready && sv.state !== 'RTH') warnings.push(`${sv.text} — the intraday plan opens positions in regular hours only.`);
    if (sv.ready && sv.state === 'RTH' && sv.inMs < 30 * 60_000) warnings.push(`The bell is in ${longCountdown(sv.inMs)} — too little time for an intraday plan to play out.`);
    if (!sl.free) warnings.push('All five slots are in use.');
    if (t?.ok && !t.stopInsideLiquidation) warnings.push('The stop is beyond the liquidation price — it would never trigger.');
    if (t?.ok && !size.splitExact) warnings.push(`Odd step count: TP1 takes ${t.tp1Qty}, TP2 ${t.tp2Qty} (not exactly 50/50).`);
    if (last && st.entry && Math.abs(st.entry / last - 1) > 0.03) warnings.push(`Entry is ${((st.entry / last - 1) * 100).toFixed(1)}% from the last price.`);
    const closeLabel = sv.ready && sv.state === 'RTH' ? `in ${longCountdown(sv.inMs)}` : null;
    const closeAt = sv.ready && sv.state === 'RTH' ? Date.now() + sv.inMs : sv.ready ? sv.day?.close ?? null : null;
    const fx = t?.ok ? fundingExposure({ side: st.side, qty: t.qty, entry: t.entry, rate: contract.funding, nextAt: contract.nextFundingAt, closeAt }) : null;
    if (fx?.crosses && Math.abs(contract.funding) >= 0.0005) warnings.push(`Funding ${(contract.funding * 100).toFixed(3)}% settles at ${new Date(contract.nextFundingAt).toISOString().slice(11, 16)} UTC, inside the hold: ${usd(fx.usd)} (${(fx.usd / -t.usd.stop).toFixed(2)}R).`);

    render(out, html`
      <div class="wdv2-panel">
        <div class="wdv2-ptitle">SIZE · ${contract.symbol}</div>
        <div class="kv-grid">
          <span>Quantity</span><b>${size.qty || '—'}</b>
          <span>Notional</span><b>$${size.notional.toFixed(2)}</b>
          <span>Margin (${ACCOUNT.leverage}x)</span><b>$${size.margin.toFixed(2)}</b>
          <span>TP1 / TP2 legs</span><b class="${size.feasible ? '' : 'neg'}">${size.feasible ? `${size.tp1Qty} / ${size.tp2Qty}` : '✕'}</b>
          <span>Step · tick · min</span><b class="dim">${contract.stepSize} · ${contract.tickSize} · $${contract.minNotional}</b>
        </div>
        ${!size.feasible && html`<div class="neg small">${size.reasons.join(' · ')}</div>`}
      </div>
      ${t && !t.ok && html`<div class="wdv2-panel"><div class="neg">${t.errors.join(' · ')}</div></div>`}
      ${t?.ok && html`
        <div class="wdv2-panel">
          <div class="wdv2-ptitle">OUTCOMES <span class="wdv2-ptitle-right dim">fees included · taker ${ACCOUNT.takerFee * 100}% / maker ${ACCOUNT.makerFee * 100}%</span></div>
          <table class="data-table outcome-table">
            <thead><tr><th>path</th><th class="num">USD</th><th class="num">R</th><th class="num">% of $${ACCOUNT.equityUsd}</th></tr></thead>
            <tbody>
              <tr><td>Stopped out</td><td class="num neg">${usd(t.usd.stop)}</td><td class="num">−1.00</td><td class="num">${(t.usd.stop / ACCOUNT.equityUsd * 100).toFixed(2)}%</td></tr>
              <tr><td>TP1, then break-even</td><td class="num ${t.usd.tp1ThenBE >= 0 ? 'pos' : 'neg'}">${usd(t.usd.tp1ThenBE)}</td><td class="num">${t.r.tp1ThenBE.toFixed(2)}</td><td class="num">${(t.usd.tp1ThenBE / ACCOUNT.equityUsd * 100).toFixed(2)}%</td></tr>
              <tr><td>TP1 and TP2</td><td class="num pos">${usd(t.usd.tp1ThenTp2)}</td><td class="num">${t.r.tp1ThenTp2.toFixed(2)}</td><td class="num">${(t.usd.tp1ThenTp2 / ACCOUNT.equityUsd * 100).toFixed(2)}%</td></tr>
            </tbody>
          </table>
          <div class="kv-grid">
            <span>Stop distance</span><b>${t.stopDistPct.toFixed(2)}%</b>
            <span>Liquidation (approx., isolated)</span><b class="${t.stopInsideLiquidation ? '' : 'neg'}">${px(t.liquidation)}</b>
            <span>Next funding</span><b>${Number.isFinite(contract.nextFundingAt) ? html`${new Date(contract.nextFundingAt).toISOString().slice(11, 16)} UTC · ${(contract.funding * 100).toFixed(4)}% · ${fx?.crosses ? usd(fx.usd) : html`<span class="dim">after the close</span>`}` : '—'}</b>
          </div>
        </div>
        <div class="wdv2-panel">
          <div class="wdv2-ptitle">ON BINANCE <button class="btn-ghost btn-xs wdv2-ptitle-right" data-act="copy">⧉ COPY</button></div>
          <ol class="ticket-steps">
            <li>${contract.symbol}: margin mode <b>Isolated</b>, leverage <b>${ACCOUNT.leverage}x</b>.</li>
            <li>Entry: <b class="${st.side === 'LONG' ? 'long' : 'short'}">${st.side === 'LONG' ? 'BUY' : 'SELL'} ${t.qty}</b> at ${px(t.entry)}.</li>
            <li>Stop: STOP_MARKET <b>${st.side === 'LONG' ? 'SELL' : 'BUY'} ${t.qty}</b>, trigger ${px(t.sl)}, reduce-only.</li>
            <li>TP1: LIMIT <b>${st.side === 'LONG' ? 'SELL' : 'BUY'} ${t.tp1Qty}</b> at ${px(t.tp1)}, reduce-only.</li>
            <li>TP2: LIMIT <b>${st.side === 'LONG' ? 'SELL' : 'BUY'} ${t.tp2Qty}</b> at ${px(t.tp2)}, reduce-only.</li>
            <li>When TP1 fills: move the stop to <b>${px(t.entry)}</b> for the remaining ${t.tp2Qty}.</li>
            <li>Flat before the close${closeLabel ? html` (<b>${closeLabel}</b>)` : ''}: market-close whatever is left.</li>
          </ol>
        </div>`}
      ${warnings.length > 0 && html`<div class="wdv2-panel ticket-warn">${warnings.map(w => html`<div>⚠ ${w}</div>`)}</div>`}
      <div class="dim small ticket-foot">Planning aid only. The panel places no orders; the numbers are what you type into Binance.</div>`);
    out.querySelector('[data-act="copy"]')?.addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText(ticketText(t, contract, closeLabel)); e.target.textContent = '✓ COPIED'; } catch { e.target.textContent = 'COPY BLOCKED'; }
    });
  }

  /** Fetched on every ticker change: a kept snapshot would prefill the entry with an old price. */
  async function loadContract() {
    const id = ++loadId;
    retry = false;
    contract = last = err = null;                         // never show one ticker's contract under another
    paintChips(); paintOut();
    try {
      const perps = await fetchEquityPerps();
      if (id !== loadId) return;
      contract = perps.get(st.symbol) ?? null;
      err = contract ? null : `${st.symbol} is not a trading US-equity perp`;
      last = contract?.price ?? null;
      if (!Number.isFinite(st.entry) && last) st.entry = last;
      if (contract && !Number.isFinite(st.sl)) fill(); else syncInputs();
    } catch (e) {
      if (id !== loadId) return;
      // Only a lost connection (fetch rejects with TypeError) retries by itself. Binance refusing
      // (429/418) must not: asking again every 5 s is how a rate limit becomes an IP ban.
      retry = e instanceof TypeError;
      err = retry ? `${e.message} — retrying` : `${e.message} — choose the ticker again to retry`;
    }
    paintChips(); paintOut();
  }

  async function pollLast() {
    if (retry) { loadContract(); return; }
    const id = loadId;
    try {
      const j = await getJSON('/fapi/v1/ticker/price', { symbol: st.symbol });
      if (id !== loadId) return;                          // the ticker changed while this was out
      last = parseFloat(j.price);
      paintChips();
    } catch { /* keep the previous print */ }
  }

  root.addEventListener('click', (e) => {
    const s = e.target.closest('[data-side]');
    if (s) { st.side = s.dataset.side; persist(); syncInputs(); fill(); return; }
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'last' && last) { st.entry = last; syncInputs(); fill(); }
    if (a === 'fill') fill();
  });
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.f;
    if (!k || k === 'symbol') return;
    st[k] = k === 'open' ? Math.max(0, Math.min(ACCOUNT.maxPositions, parseInt(e.target.value, 10) || 0)) : num(k);
    persist(); paintChips(); paintOut();
  });
  field('symbol').addEventListener('change', (e) => {
    st.symbol = e.target.value; st.entry = st.sl = st.tp1 = st.tp2 = null;
    persist(); syncInputs(); loadContract();
  });

  syncInputs();
  loadContract();
  const timer = setInterval(() => { paintChips(); }, 1000);
  const poll = setInterval(pollLast, 5000);
  return () => { loadId++; clearInterval(timer); clearInterval(poll); };
}
