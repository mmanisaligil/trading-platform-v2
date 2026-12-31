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
import { UNIVERSE } from '../../stocks/universe.js';
import { ACCOUNT } from '../../stocks/sizing.js';
import { ticketContract, lastPrice, ticketLevels, ticketPlan } from '../stocks/answers.js';
import { phaseAt, sessionView, tickCounts } from '../stocks/session-view.js';
import { decimals, hhmm, signedNum, usd } from '../stocks/ticket-format.js';
import { sessionAnswer } from '../stocks/session-answer.js';

const store = createPrefs('ss.ticket.prefs.v1');
// How long an old plan may stay while a new one is worked out: hardly at all once the inputs have changed, and a few
// seconds while only the clock moves on. A plan that no longer belongs to the fields must never be read as one.
const CHANGED_MS = 150, SAME_MS = 3000;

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
  let priceAsked = 0, priceShown = 0;   // questions that bring a price, in order: a slow one never replaces a newer price
  let lost = false;      // the last load lost its connection: the price poll tries again
  let refused = false;   // Binance answered with a refusal: asking again by itself can turn a rate limit into a ban
  let contract = null, last = null, err = null, copied = '', copiedTimer = null, closed = false;
  let touched = false;   // the user has edited the levels: a load never fills over them
  let edits = 0;         // counts every change of a field: levels worked out for older fields are dropped
  let planned = null;    // { id, key, plan }: the plan on the screen, and the question it answers
  let asked = { id: 0, key: '' }, planError = null;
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

  async function fill() {
    if (!contract || !Number.isFinite(st.entry)) return;   // no tick size yet: the load fills the levels
    const at = edits;
    try {
      const levels = await ticketLevels({ side: st.side, entry: st.entry, slPct: st.slPct, tp1R: st.tp1R, tp2R: st.tp2R, tick: contract.tickSize });
      if (closed || at !== edits) return;
      Object.assign(st, levels);
      syncInputs();
    } catch { if (closed || at !== edits) return; }        // the plan says what is wrong
    paint();
  }

  const price = (v) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: decimals(contract?.tickSize ?? 0.01), maximumFractionDigits: decimals(contract?.tickSize ?? 0.01) }) : '—');
  const amount = (v) => (Number.isFinite(v) ? v.toFixed(decimals(contract?.stepSize ?? 0.01)) : '—');

  /** Everything a plan depends on, except the time. */
  const question = () => ({ side: st.side, entry: st.entry, sl: st.sl, tp1: st.tp1, tp2: st.tp2, open: st.open, last, contract, session: phaseAt(appState.get().market.phases, Date.now()) });

  /** Asks for the plan of the fields as they are now. The answer is shown only while they are still the same. */
  async function paint() {
    if (!contract) { planned = null; asked = { id: asked.id + 1, key: '' }; draw(); return; }
    const q = question(), key = JSON.stringify(q), id = asked.id + 1;
    asked = { id, key };
    setTimeout(() => { if (!closed && planned && planned.id < id) { planned = null; draw(); } }, planned?.key === key ? SAME_MS : CHANGED_MS);
    let plan = null, failed = null;
    try { plan = await ticketPlan({ ...q, now: Date.now() }); } catch (e) { failed = e.message; }
    if (closed || id !== asked.id || JSON.stringify(question()) !== key) return;
    planned = plan && { id, key, plan }; planError = failed;
    draw();
  }

  /** The plan, the session and what the screen adds to them. Without a plan `size` is missing. */
  function view() {
    const sv = sessionView(appState.get().market);
    if (!contract || !planned) return { sv };
    const notes = err ? [...planned.plan.notes, `Contract data not refreshed (${err}): price, funding and limits may be old.`] : planned.plan.notes;
    return { sv, ...planned.plan, notes };
  }

  function paintAnswer(p) {
    const a = sessionAnswer(p.sv);
    const slotsText = `${p.free ?? 0} of ${ACCOUNT.maxPositions} slots free.`;
    const say = (kind, head, detail, retry = false) => setAnswer(root, {
      kind, head,
      body: html`<span class="answer-detail">${detail}</span>${retry && html`<button class="btn-ghost" data-act="retry" data-k="retry">RETRY</button>`}`,
    });
    const name = st.symbol.replace(/USDT$/, '');
    if (!contract) {
      if (err) say('error', 'CONTRACT NOT READ', 'Its price, step and limits set the size.', true);
      else say('loading', `LOADING ${name}`, '');
    } else if (!p.size) {
      if (planError) say('error', 'CANNOT BE SIZED', `${planError}.`, true);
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
    if (!size) { repaint(out, html`<div class="wdv2-panel"><div class="wdv2-empty">${planError ?? 'Loading the contract…'}</div></div>`); return; }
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

  function draw() {
    const p = view();
    paintAnswer(p); paintOut(p);
    $('[data-last]').textContent = last ? `last ${price(last)}` : '';
  }

  // Price, funding and limits all come from here. A plan is never filled from an
  // older read, and an answer for a ticker that is no longer selected is dropped.
  async function loadContract() {
    const sym = st.symbol, id = ++loadId, priceId = ++priceAsked;
    lost = false;
    try {
      const answer = await ticketContract({ symbol: sym });
      if (closed || id !== loadId) return;
      refused = false;
      ({ contract } = answer);
      err = contract ? null : `${sym} is not a trading US-equity perp`;
      if (!contract) last = null;
      else if (priceId > priceShown) { last = contract.price; priceShown = priceId; }
      if (!Number.isFinite(st.entry) && last && !touched) { st.entry = last; syncInputs(); await fill(); }
    } catch (e) {
      if (closed || id !== loadId) return;
      lost = e.lost === true || e instanceof TypeError;   // Rust says so; fetch rejects with TypeError
      refused = !lost;
      err = e.message;
    }
    paint();
  }

  async function pollLast() {
    if (refused) return;
    if (lost) { loadContract(); return; }
    const sym = st.symbol, id = ++priceAsked;
    try {
      const { price: now } = await lastPrice({ symbol: sym });
      if (closed || sym !== st.symbol || !contract || id < priceShown) return;
      last = now; priceShown = id;
    } catch { /* keep the previous print */ }
  }

  async function copyTicket() {
    // What is copied is what is shown, and it has to belong to the fields.
    const p = planned?.key === asked.key ? planned.plan : null;
    if (!p?.t?.ok) return;
    try { await navigator.clipboard.writeText(ticketText(p.t, contract, p.closeLabel)); copied = 'COPIED'; } catch { copied = 'COPY BLOCKED'; }
    if (closed) return;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => { copied = ''; paint(); }, 2000);
    paint();
  }

  root.addEventListener('click', (e) => {
    const s = e.target.closest('[data-side]');
    if (s) { st.side = s.dataset.side; edits++; persist(); syncInputs(); fill(); return; }
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'last' && last) { st.entry = last; edits++; syncInputs(); fill(); }
    if (a === 'fill') fill();
    if (a === 'copy') copyTicket();
    if (a === 'retry') { err = null; planError = null; refused = false; paint(); loadContract(); }
  });
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.f;
    if (!k || k === 'symbol') return;
    st[k] = k === 'open' ? Math.max(0, Math.min(ACCOUNT.maxPositions, parseInt(e.target.value, 10) || 0)) : num(k);
    if (['entry', 'sl', 'tp1', 'tp2'].includes(k)) touched = true;
    edits++;
    persist(); paint();
  });
  field('symbol').addEventListener('change', (e) => {
    st.symbol = e.target.value; st.entry = st.sl = st.tp1 = st.tp2 = null;
    contract = null; last = null; err = null; planError = null; touched = false; edits++;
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
