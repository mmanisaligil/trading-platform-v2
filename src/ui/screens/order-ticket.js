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

import { html, render, repaint } from '../lib/html.js';
import { answerSlot, setAnswer } from '../lib/answer.js';
import { createPrefs } from '../lib/prefs.js';
import { appState } from '../app-state.js';
import { getJSON, fetchEquityPerps } from '../../adapters/binance.js';
import { UNIVERSE } from '../../stocks/universe.js';
import { ACCOUNT, planSize, ticket as makeTicket, slots } from '../../stocks/sizing.js';
import { sessionView, tickCounts } from '../stocks/session-view.js';
import { sessionAnswer } from '../stocks/session-answer.js';

const store = createPrefs('ss.ticket.prefs.v1');
const usd = (v) => (Number.isFinite(v) ? `${v < 0 ? '−' : v > 0 ? '+' : ''}$${Math.abs(v).toFixed(2)}` : '—');
const signedNum = (v, d = 2) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v).toFixed(d)}`;
const hhmm = (ms) => new Date(ms).toISOString().slice(11, 16);
// Decimals the step really has: 0.01 → 2, 0.25 → 2.
const decimals = (step) => { let d = 0; while (d < 10 && Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-9) d++; return d; };
const toTick = (v, tick) => (Number.isFinite(v) ? Number((Math.round(v / tick) * tick).toFixed(decimals(tick))) : NaN);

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
  const prefs = store.load();
  const st = {
    symbol: UNIVERSE.some(u => u.perp === params[0]) ? params[0] : (prefs.symbol ?? 'NVDAUSDT'),
    side: prefs.side === 'SHORT' ? 'SHORT' : 'LONG',
    entry: null, sl: null, tp1: null, tp2: null,
    slPct: prefs.slPct ?? 1.0, tp1R: prefs.tp1R ?? 1.0, tp2R: prefs.tp2R ?? 2.0,
    open: Number.isInteger(prefs.open) ? prefs.open : 0,
  };
  let loadId = 0;        // the newest load: older answers are dropped
  let lost = false;      // the last load lost its connection: the price poll tries again
  let refused = false;   // Binance answered with a refusal: asking again by itself can turn a rate limit into a ban
  let contract = null, last = null, err = null, copied = '', copiedTimer = null, closed = false;
  let touched = false;   // the user has edited the levels: a load never fills over them
  const persist = () => store.save({ symbol: st.symbol, side: st.side, slPct: st.slPct, tp1R: st.tp1R, tp2R: st.tp2R, open: st.open });

  root.className = 'screen';
  render(root, html`
    <div class="module-header answer-header">
      <div class="mh-left"><span class="mh-icon" style="color:var(--yellow)">✎</span><span class="mh-title">ORDER TICKET</span></div>
      ${answerSlot()}
    </div>
    <div class="module-body ticket-body">
      <section class="wdv2-panel ticket-form" aria-label="Plan">
        <div class="wdv2-ptitle"><span>PLAN</span><span class="wdv2-ptitle-right">$${ACCOUNT.marginPerPositionUsd} × ${ACCOUNT.leverage}x per position</span></div>
        <label><span>Ticker</span>
          <select data-f="symbol">${UNIVERSE.map(u => html`<option value="${u.perp}">${u.ticker} · ${u.perp}</option>`)}</select>
        </label>
        <div class="side-toggle" role="group" aria-label="Side">
          <button class="btn-ghost" data-side="LONG">▲ LONG</button>
          <button class="btn-ghost" data-side="SHORT">▼ SHORT</button>
        </div>
        <div class="f-row">
          <label><span>Entry <span class="dim" data-last></span></span><input type="number" step="any" min="0" data-f="entry"/></label>
          <button class="btn-ghost" data-act="last">USE LAST</button>
        </div>
        <fieldset class="r-fill">
          <legend>Fill the levels from risk</legend>
          <label><span>Stop %</span><input type="number" step="0.05" min="0.05" data-f="slPct"/></label>
          <label><span>TP1 in R</span><input type="number" step="0.25" min="0.25" data-f="tp1R"/></label>
          <label><span>TP2 in R</span><input type="number" step="0.25" min="0.25" data-f="tp2R"/></label>
          <button class="btn-ghost" data-act="fill">FILL LEVELS</button>
        </fieldset>
        <label><span>Stop loss</span><input type="number" step="any" min="0" data-f="sl"/></label>
        <label><span>TP1 <span class="dim">closes ${Math.round(ACCOUNT.tp1Fraction * 100)}%</span></span><input type="number" step="any" min="0" data-f="tp1"/></label>
        <label><span>TP2 <span class="dim">closes the rest</span></span><input type="number" step="any" min="0" data-f="tp2"/></label>
        <label><span>Positions already open <span class="dim">of ${ACCOUNT.maxPositions}</span></span><input type="number" min="0" max="${ACCOUNT.maxPositions}" step="1" data-f="open"/></label>
      </section>
      <section class="ticket-out" data-out aria-label="Ticket"></section>
    </div>`);

  const $ = (s) => root.querySelector(s);
  const field = (k) => root.querySelector(`[data-f="${k}"]`);
  const num = (k) => { const v = parseFloat(field(k).value); return Number.isFinite(v) ? v : null; };
  const setField = (k, v) => { field(k).value = Number.isFinite(v) ? String(v) : ''; };

  function syncInputs() {
    field('symbol').value = st.symbol;
    ['entry', 'sl', 'tp1', 'tp2', 'slPct', 'tp1R', 'tp2R', 'open'].forEach(k => setField(k, st[k]));
    root.querySelectorAll('[data-side]').forEach(b => { const on = b.dataset.side === st.side; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }

  function fill() {
    if (!contract || !Number.isFinite(st.entry)) return;   // no tick size yet: the load fills the levels
    Object.assign(st, levelsFromR({ side: st.side, entry: st.entry, slPct: st.slPct, tp1R: st.tp1R, tp2R: st.tp2R, tick: contract?.tickSize ?? 0.01 }));
    syncInputs(); paint();
  }

  const price = (v) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: decimals(contract?.tickSize ?? 0.01), maximumFractionDigits: decimals(contract?.tickSize ?? 0.01) }) : '—');
  const amount = (v) => (Number.isFinite(v) ? v.toFixed(decimals(contract?.stepSize ?? 0.01)) : '—');

  /** Everything the screen says, from the plan, the contract and the session. */
  function plan() {
    const sv = sessionView(appState.get().market);
    const free = slots(st.open).free;
    if (!contract) return { sv, free };
    const size = planSize({ price: st.entry ?? last, stepSize: contract.stepSize, minNotional: contract.minNotional });
    const missing = [['entry', 'entry'], ['sl', 'stop loss'], ['tp1', 'TP1'], ['tp2', 'TP2']].filter(([k]) => !(st[k] > 0)).map(([, n]) => n);
    const t = missing.length ? null : makeTicket({ side: st.side, entry: st.entry, sl: st.sl, tp1: st.tp1, tp2: st.tp2, size, maintPct: contract.maintPct });
    const open = sv.ready && sv.state === 'RTH';
    const closeAt = sv.ready ? (open ? Date.now() + sv.inMs : sv.day?.close ?? null) : null;
    const fx = t?.ok ? fundingExposure({ side: st.side, qty: t.qty, entry: t.entry, rate: contract.funding, nextAt: contract.nextFundingAt, closeAt }) : null;

    // Reasons not to enter come first; the rest is worth knowing.
    const stops = [], notes = [];
    if (t?.ok && !t.stopInsideLiquidation) stops.push(['STOP BEYOND LIQUIDATION', 'The stop is beyond the liquidation price, so it would never trigger.']);
    if (!free) stops.push(['NO FREE SLOT', `All ${ACCOUNT.maxPositions} slots are in use.`]);
    if (sv.ready && !open) stops.push([sv.text, 'The intraday plan opens positions in regular hours only.']);
    if (!sv.ready) notes.push('The US calendar is not loaded, so the panel cannot say whether the market is open.');
    if (open && sv.inMs < 30 * 60_000) notes.push(`The market closes in ${Math.max(1, Math.ceil(sv.inMs / 60_000))} min: too little time for an intraday plan to play out.`);
    if (t?.ok && last && Math.abs(st.entry / last - 1) > 0.03) notes.push(`Entry is ${signedNum((st.entry / last - 1) * 100, 1)}% from the last price.`);
    if (fx?.crosses && Math.abs(contract.funding) >= 0.0005) notes.push(`Funding ${signedNum(contract.funding * 100, 3)}% settles at ${hhmm(contract.nextFundingAt)} UTC, inside the hold: ${usd(fx.usd)} (${signedNum(fx.usd / -t.usd.stop)}R).`);
    if (err) notes.push(`Contract data not refreshed (${err}): price, funding and limits may be old.`);
    return { sv, free, size, missing, t, stops, notes, fx, closeLabel: closeAt && open ? `${hhmm(closeAt)} UTC` : null };
  }

  function paintAnswer(p) {
    const a = sessionAnswer(p.sv);
    const slotsText = `${p.free} of ${ACCOUNT.maxPositions} slots free.`;
    const say = (kind, head, detail, retry = false) => setAnswer(root, {
      kind, head,
      body: html`<span class="answer-detail">${detail}</span>${retry && html`<button class="btn-ghost" data-act="retry" data-k="retry">RETRY</button>`}`,
    });
    const name = st.symbol.replace(/USDT$/, '');
    if (!contract) {
      if (err) say('error', 'CONTRACT NOT READ', 'Its price, step and limits set the size.', true);
      else say('loading', `LOADING ${name}`, '');
    } else if (!p.size.feasible) say('error', 'CANNOT BE SIZED', `${p.size.reasons.join('. ')}.`);
    else if (p.missing.length) say('plain', 'PLAN NOT COMPLETE', `Missing: ${p.missing.join(', ')}.`);
    else if (!p.t.ok) say('error', 'LEVELS IN THE WRONG ORDER', `${p.t.errors.join('. ')}.`);
    else {
      const line = `${st.side} ${amount(p.t.qty)} ${name} · RISK $${Math.abs(p.t.usd.stop).toFixed(2)}`;
      if (p.stops.length) say('refused', `DO NOT ENTER YET · ${p.stops[0][0]}`, html`${line}. ${a.detail} ${slotsText}`);
      else say('plain', line, html`${a.head}. ${a.detail} ${slotsText}`);
    }
    tickCounts(root, p.sv);
  }

  function paintOut(p) {
    const out = $('[data-out]');
    if (!contract) { repaint(out, html`<div class="wdv2-panel"><div class="wdv2-empty">${err ? `${err}${lost ? ' — retrying' : ''}` : 'Loading the contract…'}</div></div>`); return; }
    const { size, t, fx } = p;
    const buy = st.side === 'LONG' ? 'BUY' : 'SELL', sell = st.side === 'LONG' ? 'SELL' : 'BUY';
    const ofAccount = (v) => `${signedNum(v / ACCOUNT.equityUsd * 100)}%`;
    const warnings = t?.ok ? [...p.stops.map(s => s[1]), ...p.notes] : p.notes;
    repaint(out, html`
      ${warnings.length > 0 && html`<div class="wdv2-panel ticket-warn">${warnings.map(w => html`<div>⚠ ${w}</div>`)}</div>`}
      <div class="ticket-pair">
        ${t?.ok && html`<div class="wdv2-panel">
          <div class="wdv2-ptitle"><span>OUTCOMES</span><span class="wdv2-ptitle-right">fees included · taker ${ACCOUNT.takerFee * 100}%, maker ${ACCOUNT.makerFee * 100}%</span></div>
          <table class="data-table outcome-table">
            <thead><tr><th>PATH</th><th class="num">USD</th><th class="num">R</th><th class="num">% OF $${ACCOUNT.equityUsd}</th></tr></thead>
            <tbody>
              <tr><td>Stopped out</td><td class="num neg">${usd(t.usd.stop)}</td><td class="num">−1.00</td><td class="num">${ofAccount(t.usd.stop)}</td></tr>
              <tr><td>TP1, then break-even</td><td class="num ${t.usd.tp1ThenBE >= 0 ? 'pos' : 'neg'}">${usd(t.usd.tp1ThenBE)}</td><td class="num">${signedNum(t.r.tp1ThenBE)}</td><td class="num">${ofAccount(t.usd.tp1ThenBE)}</td></tr>
              <tr><td>TP1 and TP2</td><td class="num ${t.usd.tp1ThenTp2 >= 0 ? 'pos' : 'neg'}">${usd(t.usd.tp1ThenTp2)}</td><td class="num">${signedNum(t.r.tp1ThenTp2)}</td><td class="num">${ofAccount(t.usd.tp1ThenTp2)}</td></tr>
            </tbody>
          </table>
        </div>`}
        <div class="wdv2-panel">
          <div class="wdv2-ptitle"><span>SIZE AND LIMITS · ${contract.symbol}</span></div>
          <div class="kv-grid">
            <span>Quantity</span><b>${size.qty ? amount(size.qty) : '—'}${size.feasible ? ` (TP1 ${amount(size.tp1Qty)}, TP2 ${amount(size.tp2Qty)}${size.splitExact ? '' : ': the odd step goes to TP1'})` : ''}</b>
            <span>Notional</span><b>$${size.notional.toFixed(2)}, margin $${size.margin.toFixed(2)}</b>
            ${t?.ok && html`<span>Stop distance</span><b>${t.stopDistPct.toFixed(2)}%</b>
            <span>Liquidation, about</span><b class="${t.stopInsideLiquidation ? '' : 'neg'}">${price(t.liquidation)}</b>`}
            <span>Next funding</span><b>${Number.isFinite(contract.nextFundingAt) ? `${hhmm(contract.nextFundingAt)} UTC, ${(contract.funding * 100).toFixed(4)}%${!fx ? '' : fx.crosses ? `, ${usd(fx.usd)}` : ', after the close'}` : '—'}</b>
            <span>Contract</span><b class="dim">step ${contract.stepSize}, tick ${contract.tickSize}, minimum $${contract.minNotional}</b>
          </div>
        </div>
      </div>
      ${t?.ok && html`
        <div class="wdv2-panel">
          <div class="wdv2-ptitle"><span>TYPE INTO BINANCE</span><button class="btn-primary" data-act="copy" data-k="copy">${copied || 'COPY TICKET'}</button></div>
          <ol class="ticket-steps">
            <li>${contract.symbol}: margin mode <b>Isolated</b>, leverage <b>${ACCOUNT.leverage}x</b>.</li>
            <li>Entry: <b class="${st.side === 'LONG' ? 'long' : 'short'}">${buy} ${amount(t.qty)}</b> at <b>${price(t.entry)}</b>.</li>
            <li>Stop: STOP_MARKET <b>${sell} ${amount(t.qty)}</b>, trigger <b>${price(t.sl)}</b>, reduce-only.</li>
            <li>TP1: LIMIT <b>${sell} ${amount(t.tp1Qty)}</b> at <b>${price(t.tp1)}</b>, reduce-only.</li>
            <li>TP2: LIMIT <b>${sell} ${amount(t.tp2Qty)}</b> at <b>${price(t.tp2)}</b>, reduce-only.</li>
            <li>When TP1 fills: move the stop to <b>${price(t.entry)}</b> for the remaining ${amount(t.tp2Qty)}.</li>
            <li>Flat before the close${p.closeLabel && html` at <b>${p.closeLabel}</b>`}: market-close whatever is left.</li>
          </ol>
        </div>`}
      <div class="ticket-foot">Planning aid only. The panel places no orders: you type these numbers into Binance.</div>`);
  }

  function paint() {
    const p = plan();
    paintAnswer(p); paintOut(p);
    $('[data-last]').textContent = last ? `last ${price(last)}` : '';
  }

  // Price, funding and limits all come from here. A plan is never filled from an
  // older read, and an answer for a ticker that is no longer selected is dropped.
  async function loadContract() {
    const sym = st.symbol, id = ++loadId;
    lost = false;
    try {
      const perps = await fetchEquityPerps();
      if (closed || id !== loadId) return;
      refused = false;
      contract = perps.get(sym) ?? null;
      err = contract ? null : `${sym} is not a trading US-equity perp`;
      last = contract?.price ?? null;
      if (!Number.isFinite(st.entry) && last && !touched) { st.entry = last; fill(); syncInputs(); }
    } catch (e) {
      if (closed || id !== loadId) return;
      lost = e instanceof TypeError;
      refused = !lost;   // fetch rejects with TypeError when the connection is lost
      err = e.message;
    }
    paint();
  }

  async function pollLast() {
    if (refused) return;
    if (lost) { loadContract(); return; }
    const sym = st.symbol;
    try {
      const j = await getJSON('/fapi/v1/ticker/price', { symbol: sym });
      if (closed || sym !== st.symbol || !contract) return;
      last = parseFloat(j.price);
    } catch { /* keep the previous print */ }
  }

  async function copyTicket() {
    const p = plan();
    if (!p.t?.ok) return;
    try { await navigator.clipboard.writeText(ticketText(p.t, contract, p.closeLabel)); copied = 'COPIED'; } catch { copied = 'COPY BLOCKED'; }
    if (closed) return;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => { copied = ''; paint(); }, 2000);
    paint();
  }

  root.addEventListener('click', (e) => {
    const s = e.target.closest('[data-side]');
    if (s) { st.side = s.dataset.side; persist(); syncInputs(); fill(); return; }
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'last' && last) { st.entry = last; syncInputs(); fill(); }
    if (a === 'fill') fill();
    if (a === 'copy') copyTicket();
    if (a === 'retry') { err = null; refused = false; paint(); loadContract(); }
  });
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.f;
    if (!k || k === 'symbol') return;
    st[k] = k === 'open' ? Math.max(0, Math.min(ACCOUNT.maxPositions, parseInt(e.target.value, 10) || 0)) : num(k);
    if (['entry', 'sl', 'tp1', 'tp2'].includes(k)) touched = true;
    persist(); paint();
  });
  field('symbol').addEventListener('change', (e) => {
    st.symbol = e.target.value; st.entry = st.sl = st.tp1 = st.tp2 = null;
    contract = null; last = null; err = null; touched = false;
    persist(); syncInputs(); paint(); loadContract();
  });
  // Enter in the risk fields fills the levels; leaving the slot field shows the number in force.
  root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ['slPct', 'tp1R', 'tp2R'].includes(e.target.dataset.f)) fill(); });
  field('open').addEventListener('change', () => setField('open', st.open));

  syncInputs();
  paint();
  loadContract();
  const timer = setInterval(paint, 1000);
  const poll = setInterval(pollLast, 5000);
  const refresh = setInterval(() => { if (!refused) loadContract(); }, 60_000);
  return () => { closed = true; clearInterval(timer); clearInterval(poll); clearInterval(refresh); clearTimeout(copiedTimer); };
}
