// ══════════════════════════════════════════════════════════════════
// SCREEN · PAPER BOOK — the forward test, read from paper/ledger.json
//
// Read-only. Every number here is computed by the SAME code the CLI uses
// (tools/paper/ledger.js → bookState), from the ledger `npm run paper` wrote —
// the panel never recomputes trades, so it cannot disagree with the record.
//
// What this screen will not do: rank, recommend, or size. The sleeve STATE is
// the protocol's pre-registered verdict; before the horizon it is COLLECTING,
// and the screen says so louder than it shows any E[R].
// ══════════════════════════════════════════════════════════════════

import { html, render } from '../lib/html.js';
import { utc, utcDate, r, signCls, px, pct, ago } from '../lib/format.js';
import { appState, refreshLedger } from '../app-state.js';
import { bookState, STATUS } from '../../../tools/paper/ledger.js';
import { mountCumulativeChart } from '../charts/cumulative-r.js';

const DAY = 86_400_000;
// Colour follows the sleeve (the entity), never its position in a list.
const SERIES_COLOR = { S2: 'var(--series-1)', S1: 'var(--series-2)' };
const STATE_CLS = { COLLECTING: 'st-collect', INSUFFICIENT: 'st-collect', GO: 'st-go', WATCH: 'st-watch', KILL: 'st-kill', RETIRE: 'st-kill' };
const TRADE = new Set([STATUS.PENDING, STATUS.OPEN, STATUS.CLOSED]);
const netR = (e) => e.trade?.netR ?? e.trade?.R;

export function mountPaperBook(root) {
  root.className = 'screen';
  render(root, html`
    <div class="module-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:var(--yellow)">◎</span>
        <span class="mh-title">PAPER BOOK</span>
        <span class="mh-sub" data-sub>Forward test · reading the ledger…</span>
      </div>
      <div class="mh-right"><div class="ctx-chips" data-chips></div></div>
    </div>
    <div class="module-toolbar">
      <button class="btn-ghost" data-reload>↺ RELOAD LEDGER</button>
      <span class="toolbar-note" data-loaded></span>
      <span class="toolbar-note toolbar-spacer">Written only by <code>npm run paper</code>. This screen reads it. Simulated fills, no orders.</span>
    </div>
    <div class="module-body" data-body></div>
    <div class="module-log" data-log></div>`);

  const $ = (s) => root.querySelector(s);
  const body = $('[data-body]'), chipsEl = $('[data-chips]'), subEl = $('[data-sub]'), logEl = $('[data-log]'), loadedEl = $('[data-loaded]');
  $('[data-reload]').addEventListener('click', () => refreshLedger());

  let lastKey = null, chartTeardown = null;

  function paintLoaded({ ledger }) {
    const warn = ledger.status === 'stale' ? ` · ⚠ ${ledger.error}` : '';
    loadedEl.textContent = ledger.loadedAt ? `checked ${ago(ledger.loadedAt)}${warn}` : '';
  }

  function paint(state) {
    paintLoaded(state);
    const { ledger } = state;
    const key = ledger.data ? ledger.data.updatedAt : `${ledger.status}:${ledger.error}`;
    if (key === lastKey) return;                  // refetch of an unchanged ledger keeps the frame
    lastKey = key;
    chartTeardown?.(); chartTeardown = null;

    if (!ledger.data) {
      render(chipsEl, '');
      render(body, emptyView(ledger));
      render(logEl, '');
      return;
    }
    const vm = model(ledger.data);
    subEl.textContent = `Forward test ${vm.book.id} · ${vm.book.sleeves.map(s => `${s.code} ${s.role}`).join(' + ')} · ${vm.book.symbols.length} majors`;
    render(chipsEl, chips(vm));
    render(body, view(vm));
    chartTeardown = mountCumulativeChart(body.querySelector('[data-chart]'), chartInput(vm));
    render(logEl, logView(vm));
    logEl.scrollTop = logEl.scrollHeight;
  }

  const unsub = appState.subscribe(paint);
  paint(appState.get());
  const tick = setInterval(() => paintLoaded(appState.get()), 5000);

  return () => { unsub(); clearInterval(tick); chartTeardown?.(); };
}

// ── model ─────────────────────────────────────────────────────────
function model(data) {
  const book = data.book;
  const asOf = data.asOf;
  const entries = Object.values(data.entries);
  const startMs = Date.parse(`${book.start}T00:00:00Z`);
  const sleeves = book.sleeves.map(s => {
    const es = entries.filter(e => e.sleeve === s.code);
    const st = bookState(es, { start: book.start, asOf, reference: s.reference, rule: book.rule, windowDays: book.windowDays });
    const count = (k) => es.filter(e => e.status === k).length;
    const accounting = {};
    for (const e of es) accounting[e.status] = (accounting[e.status] ?? 0) + 1;
    return { ...s, es, st, accounting, closed: count(STATUS.CLOSED), open: count(STATUS.OPEN), pending: count(STATUS.PENDING) };
  });
  const byExitDesc = (a, b) => b.trade.exitTime - a.trade.exitTime;
  return {
    data, book, asOf, entries, startMs, sleeves,
    day: Math.max(0, Math.floor((asOf - startMs) / DAY)),
    decisionAt: startMs + book.windowDays * DAY,
    closed: entries.filter(e => e.status === STATUS.CLOSED).sort(byExitDesc),
    open: entries.filter(e => e.status === STATUS.OPEN).sort((a, b) => a.trade.entryTime - b.trade.entryTime),
    pending: entries.filter(e => e.status === STATUS.PENDING).sort((a, b) => a.signalTime - b.signalTime),
  };
}

function chartInput(vm) {
  const series = vm.sleeves.map(s => {
    let cum = 0;
    const points = s.es.filter(e => e.status === STATUS.CLOSED)
      .sort((a, b) => a.trade.exitTime - b.trade.exitTime)
      .map(e => { cum += netR(e); return { t: e.trade.exitTime, cum: +cum.toFixed(4), note: `${e.symbol} ${e.dir} ${e.trade.reason} ${r(netR(e))}R` }; });
    return { key: s.code, label: `${s.code} ${s.role}`, color: SERIES_COLOR[s.code] ?? 'var(--series-3)', points };
  });
  const lastExit = Math.max(0, ...vm.closed.map(e => e.trade.exitTime));
  return { series, from: vm.startMs, to: Math.max(vm.asOf, lastExit) };
}

// ── views ─────────────────────────────────────────────────────────
function chips(vm) {
  const chip = (l, v) => html`<div class="ctx-chip"><span class="cc-lbl">${l}</span><span class="cc-val">${v}</span></div>`;
  return [
    chip('START', vm.book.start),
    chip('DAY', `${vm.day} / ${vm.book.windowDays}`),
    chip('AS OF', `${utc(vm.asOf)} UTC`),
    chip('HASH', vm.book.hash.slice(0, 12)),
  ];
}

function emptyView(ledger) {
  return html`
    <div class="placeholder wdv2-panel">
      <div class="phase">${ledger.status === 'loading' ? 'LOADING' : 'NO LEDGER'}</div>
      <h2>${ledger.status === 'loading' ? 'Reading paper/ledger.json…' : 'The paper ledger could not be read'}</h2>
      ${ledger.error && html`<p>${ledger.error}</p>`}
      <p class="dim">The ledger is created and updated by running <code>npm run paper</code> in the v0.9 folder after a 4h close.</p>
    </div>`;
}

function view(vm) {
  return html`
    <div class="paper-banner">
      <span class="pb-tag">PRE-REGISTERED</span>
      Rules fixed ${vm.book.start}, before any forward bar printed (<code>${vm.book.protocol}</code>).
      A sleeve is <b>COLLECTING</b> until ≥ ${vm.book.windowDays} days <i>and</i> ≥ ${vm.book.rule.minTrades} closed trades.
      First possible verdict: <b>${utcDate(vm.decisionAt)}</b>. Early numbers are noise.
    </div>

    <div class="sleeve-grid">${vm.sleeves.map(s => sleeveCard(s, vm))}</div>

    <div class="wdv2-panel">
      <div class="wdv2-ptitle"><span>Cumulative net R · closed trades</span><span class="wdv2-ptitle-right">by exit bar · ${utcDate(vm.startMs)} → ${utc(vm.asOf)} UTC · fees + funding</span></div>
      <div data-chart></div>
    </div>

    <div class="paper-grid-2">
      ${openPanel(vm)}
      ${pendingPanel(vm)}
    </div>

    ${closedPanel(vm)}

    <div class="paper-grid-2">
      ${regimePanel(vm)}
      ${integrityPanel(vm)}
    </div>
    ${windowsPanel(vm)}`;
}

function stat(label, value, sub, cls = '') {
  return html`<div class="stat"><div class="stat-lbl">${label}</div><div class="stat-val ${cls}">${value}</div>${sub && html`<div class="stat-sub">${sub}</div>`}</div>`;
}
function meter(label, have, need) {
  const frac = Math.min(1, need > 0 ? have / need : 0);
  return html`
    <div class="meter">
      <div class="meter-lbl"><span>${label}</span><b>${have} / ${need}</b></div>
      <div class="meter-track"><div class="meter-fill ${frac >= 1 ? 'done' : ''}" style="width:${(frac * 100).toFixed(1)}%"></div></div>
    </div>`;
}

function sleeveCard(s, vm) {
  const a = s.st.all;
  const rule = vm.book.rule;
  return html`
    <div class="wdv2-panel sleeve-card" style="--sc:${SERIES_COLOR[s.code] ?? 'var(--series-3)'}">
      <div class="wdv2-ptitle">
        <span class="sleeve-name"><span class="sleeve-key"></span>${s.code} · ${s.role} · ${s.scenario}</span>
        <span class="wdv2-ptitle-right">${s.tf} · ${s.entry} entry · ${s.exit} exit</span>
      </div>
      <div class="sleeve-top">
        <div class="state-badge ${STATE_CLS[s.st.state] ?? ''}">${s.st.state}</div>
        <div class="sleeve-reading">
          Trailing reading <b>${s.st.reading}</b> · reference ${r(s.reference)} ·
          WATCH below ${r(s.reference * rule.watchBelowFrac, 3)} · KILL below 0
          <div class="dim">${s.referenceSource}</div>
        </div>
      </div>
      <div class="stat-row">
        ${stat('E[R] net', a.n ? r(a.expectancyR, 3) : '—', a.ci95 ? `95% CI [${r(a.ci95.lo, 2)}, ${r(a.ci95.hi, 2)}]` : 'CI needs ≥ 2 trades', a.n ? signCls(a.expectancyR) : '')}
        ${stat('Closed', a.n ?? 0, a.n ? `WR ${pct(a.winRate)}` : null)}
        ${stat('Total R', a.n ? r(a.totalR, 1) : '—', null, a.n ? signCls(a.totalR) : '')}
        ${stat('Open · pending', `${s.open} · ${s.pending}`)}
      </div>
      <div class="meters">
        ${meter('Days elapsed', Math.min(s.st.daysElapsed, vm.book.windowDays), vm.book.windowDays)}
        ${meter('Closed trades', Math.min(s.closed, rule.minTrades), rule.minTrades)}
      </div>
    </div>`;
}

function openPanel(vm) {
  return html`
    <div class="wdv2-panel">
      <div class="wdv2-ptitle"><span>Open positions · ${vm.open.length}</span><span class="wdv2-ptitle-right">marked at last close · after exit costs + funding to date</span></div>
      ${vm.open.length ? html`
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>SLEEVE</th><th>SYMBOL</th><th>DIR</th><th>ENTERED</th><th class="num">ENTRY</th><th class="num">STOP</th><th class="num">TARGET</th><th class="num">BARS</th><th class="num">MTM R</th><th>TREND</th></tr></thead>
          <tbody>${vm.open.map(e => html`<tr>
            <td>${e.sleeve}</td><td>${e.symbol}</td><td class="${e.dir === 'LONG' ? 'long' : 'short'}">${e.dir}</td>
            <td>${utc(e.trade.entryTime)}</td><td class="num">${px(e.trade.entry)}</td><td class="num">${px(e.plan.sl)}</td><td class="num">${px(e.plan.tp2)}</td>
            <td class="num">${e.trade.bars}</td><td class="num ${signCls(netR(e))}">${r(netR(e))}</td><td>${e.regime?.trend ?? '—'}</td></tr>`)}</tbody>
        </table></div>` : html`<div class="wdv2-empty">NO OPEN POSITIONS</div>`}
    </div>`;
}

function pendingPanel(vm) {
  return html`
    <div class="wdv2-panel">
      <div class="wdv2-ptitle"><span>Pending entries · ${vm.pending.length}</span><span class="wdv2-ptitle-right">signal printed · entry not yet resolved</span></div>
      ${vm.pending.length ? html`
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>SLEEVE</th><th>SYMBOL</th><th>DIR</th><th>SIGNAL BAR</th><th>ENTRY</th><th class="num">STOP</th><th class="num">TARGET</th><th>STATE</th></tr></thead>
          <tbody>${vm.pending.map(e => html`<tr>
            <td>${e.sleeve}</td><td>${e.symbol}</td><td class="${e.dir === 'LONG' ? 'long' : 'short'}">${e.dir}</td><td>${utc(e.signalTime)}</td>
            <td>${e.plan.entryMode === 'limit' ? `limit ${px(e.plan.anchor)}` : 'market @ next open'}</td>
            <td class="num">${px(e.plan.sl)}</td><td class="num">${px(e.plan.tp2)}</td><td class="dim">${e.note}</td></tr>`)}</tbody>
        </table></div>` : html`<div class="wdv2-empty">NOTHING PENDING</div>`}
    </div>`;
}

function closedPanel(vm) {
  return html`
    <div class="wdv2-panel">
      <div class="wdv2-ptitle"><span>Closed trades · ${vm.closed.length}</span><span class="wdv2-ptitle-right">newest first · the chart's table view</span></div>
      ${vm.closed.length ? html`
        <div class="table-wrap closed-wrap"><table class="data-table">
          <thead><tr><th>EXIT BAR</th><th>SLEEVE</th><th>SYMBOL</th><th>DIR</th><th>EXIT</th><th class="num">BARS</th><th class="num">R FEES</th><th class="num">FUNDING R</th><th class="num">NET R</th><th>VOL</th><th>TREND</th><th>SIGNAL BAR</th></tr></thead>
          <tbody>${vm.closed.map(e => html`<tr>
            <td>${utc(e.trade.exitTime)}</td><td>${e.sleeve}</td><td>${e.symbol}</td><td class="${e.dir === 'LONG' ? 'long' : 'short'}">${e.dir}</td>
            <td>${e.trade.reason}</td><td class="num">${e.trade.bars}</td><td class="num">${r(e.trade.R)}</td>
            <td class="num dim">${e.trade.fundingR == null ? 'n/a' : r(e.trade.fundingR, 3)}</td>
            <td class="num ${signCls(netR(e))}"><b>${r(netR(e))}</b></td>
            <td>${e.regime?.vol ?? '—'}</td><td>${e.regime?.trend ?? '—'}</td><td class="dim">${utc(e.signalTime)}</td></tr>`)}</tbody>
        </table></div>` : html`<div class="wdv2-empty">NO CLOSED TRADES YET</div>`}
    </div>`;
}

function regimePanel(vm) {
  const cell = (s, tr) => {
    const xs = vm.closed.filter(e => e.sleeve === s.code && e.regime?.trend === tr).map(netR);
    if (!xs.length) return html`<td class="num dim">—</td>`;
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    return html`<td class="num"><span class="dim">n ${xs.length} · </span><span class="${signCls(m)}">${r(m, 3)}</span></td>`;
  };
  return html`
    <div class="wdv2-panel">
      <div class="wdv2-ptitle"><span>By trend regime · closed, mean net R</span><span class="wdv2-ptitle-right">a lens, never a gate (protocol A1.2)</span></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>SLEEVE</th><th class="num">BULL</th><th class="num">BEAR</th><th class="num">CHOP</th></tr></thead>
        <tbody>${vm.sleeves.map(s => html`<tr><td>${s.code}</td>${cell(s, 'BULL')}${cell(s, 'BEAR')}${cell(s, 'CHOP')}</tr>`)}</tbody>
      </table></div>
    </div>`;
}

function integrityPanel(vm) {
  const d = vm.data;
  const noFunding = vm.closed.filter(e => e.trade.fundingR == null).length;
  const drift = d.drift ?? [];
  return html`
    <div class="wdv2-panel">
      <div class="wdv2-ptitle"><span>Integrity</span><span class="wdv2-ptitle-right">append-only ledger · fingerprinted rules</span></div>
      <ul class="integrity">
        <li class="${drift.length ? 'bad' : 'ok'}">${drift.length ? `✗ ${drift.length} drift record(s) on file. Logged records were kept; investigate before trusting the book.` : '✓ No drift on record: every logged signal, plan and outcome has reproduced on every run.'}</li>
        ${drift.slice(-5).map(x => html`<li class="bad sub"><code>${x.id}</code> ${x.kind} · ${x.at}</li>`)}
        <li>Frozen-source hash <code>${vm.book.hash.slice(0, 16)}</code> · accepted changes: ${vm.book.acceptedChanges.length}</li>
        <li>Runs recorded: ${d.runs.length} · last ${utc(Date.parse(d.updatedAt))} UTC</li>
        ${vm.sleeves.map(s => html`<li>${s.code} signal accounting: ${Object.entries(s.accounting).map(([k, v]) => `${k} ${v}`).join(' · ') || 'no signals yet'}</li>`)}
        ${noFunding > 0 && html`<li class="warn">⚠ ${noFunding} closed trade(s) without a funding charge (read as fees-only)</li>`}
      </ul>
    </div>`;
}

function windowsPanel(vm) {
  const rows = vm.sleeves.flatMap(s => s.st.windows.map(w => ({ s, w })));
  if (!rows.length) return '';
  return html`
    <div class="wdv2-panel">
      <div class="wdv2-ptitle"><span>Completed ${vm.book.windowDays}-day windows</span><span class="wdv2-ptitle-right">RETIRE = two consecutive KILLs, or CI upper bound &lt; 0</span></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>SLEEVE</th><th>WINDOW</th><th class="num">N</th><th class="num">E[R]</th><th>95% CI</th><th>VERDICT</th></tr></thead>
        <tbody>${rows.map(({ s, w }) => html`<tr><td>${s.code}</td><td>${utcDate(w.from)} → ${utcDate(w.to)}</td><td class="num">${w.stats.n}</td>
          <td class="num ${signCls(w.stats.expectancyR)}">${w.stats.n ? r(w.stats.expectancyR, 3) : '—'}</td>
          <td>${w.stats.ci95 ? `[${w.stats.ci95.lo}, ${w.stats.ci95.hi}]` : '—'}</td><td><span class="state-badge sm ${STATE_CLS[w.state] ?? ''}">${w.state}</span></td></tr>`)}</tbody>
      </table></div>
    </div>`;
}

function logView(vm) {
  const events = (vm.data.events ?? []).filter(ev => TRADE.has(ev.to) || TRADE.has(ev.from)).slice(-40);
  if (!events.length) return html`<div class="log-line"><span class="log-ts">—</span><span>No trade events yet.</span></div>`;
  return events.map(ev => {
    const e = vm.data.entries[ev.id];
    const cls = ev.to === STATUS.CLOSED ? (netR(e) > 0 ? 'log-ok' : 'log-warn') : 'log-info';
    const tail = ev.to === STATUS.CLOSED && e?.trade ? ` · ${e.trade.reason} ${r(netR(e))}R net` : '';
    return html`<div class="log-line"><span class="log-ts">${ev.at.slice(0, 16).replace('T', ' ')}</span><span class="${cls}">${e?.sleeve ?? ''} ${e?.symbol ?? ev.id} ${e?.dir ?? ''} · signal ${utc(e?.signalTime)} · ${ev.from ?? 'new'} → ${ev.to}${tail}</span></div>`;
  });
}
