// ══════════════════════════════════════════════════════════════════
// SCREEN · STOCK WATCHDOG — one ticker, one session
//
// Answers one question first: does a registered setup exist on this ticker
// today, and what is that worth? Then the session's candles with the levels
// the setups use, and every rule passed or failed with its number.
//
// Bars are 5-minute IEX bars through the local proxy (the free tier refuses
// live SIP). Only closed bars are read. A setup is never called a signal
// unless its candidate has earned a paper book (src/stocks/verdicts.js).
// ══════════════════════════════════════════════════════════════════

import { html, render } from '../lib/html.js';
import { px, ago } from '../lib/format.js';
import { fetchCalendar, fetchIntradayBars } from '../../adapters/alpaca.js';
import { normalizeCalendar } from '../../markets/us-session.js';
import { buildDays, dayUntil } from '../../stocks/days.js';
import { UNIVERSE } from '../../stocks/universe.js';
import { VERDICTS } from '../../stocks/verdicts.js';
import { candidateViews, coverage, dayLevels, lastPrice, watchAnswer } from '../stocks/watch-view.js';
import { candlesSvg, slotAt } from '../charts/session-candles.js';

const DAY = 86_400_000, REFRESH_MS = 60_000, HISTORY_DAYS = 32;   // 15 sessions, with room for holidays
const hhmm = (ms) => new Date(ms).toISOString().slice(11, 16);
const STATE_TEXT = { setup: 'SETUP', vetoed: 'REFUSED', waiting: 'WAITING', over: 'NONE', thin: 'NOT READ' };
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

export function mountStockWatchdog(root, { go, params = [] }) {
  let u = UNIVERSE.find(x => x.perp === params[0] || x.ticker === params[0]) ?? UNIVERSE.find(x => x.ticker === 'NVDA');
  let view = null, err = null, loadedAt = null, loadId = 0, hover = -1;

  root.className = 'screen';
  render(root, html`
    <div class="module-header">
      <div class="mh-left"><span class="mh-icon" style="color:var(--purple)">◉</span><span class="mh-title">STOCK WATCHDOG</span></div>
      <div class="sw-answer" data-answer><b data-head role="status"></b> <span data-detail></span></div>
    </div>
    <div class="module-toolbar">
      <div class="toolbar-filters"><select class="filter-sel" data-ticker aria-label="Ticker">${UNIVERSE.map(x => html`<option value="${x.ticker}">${x.ticker}</option>`)}</select></div>
      <button class="btn-primary" data-act="ticket">OPEN ORDER TICKET</button>
      <button class="btn-ghost" data-act="refresh">REFRESH</button>
      <span class="sw-age" data-age></span>
    </div>
    <div class="module-body sw-body">
      <section class="wdv2-panel sw-chart">
        <div class="wdv2-ptitle"><span data-session>5-minute bars</span><span class="wdv2-ptitle-right" data-readout></span></div>
        <div class="sw-plot" data-plot></div>
      </section>
      <section class="wdv2-panel" data-setups aria-label="Setups"></section>
      <section class="wdv2-panel" data-levels aria-label="Levels"></section>
    </div>`);
  const $ = (s) => root.querySelector(s), plot = $('[data-plot]');
  $('[data-ticker]').value = u.ticker;

  function paintAnswer() {
    const a = err && !view ? { kind: 'error', head: `${u.ticker}: no data`, detail: err }
      : !view ? { kind: 'plain', head: `${u.ticker}: reading the session`, detail: '' }
      : !view.day ? { kind: 'refused', head: `${u.ticker}: can't be read`, detail: 'It needs 15 sessions of bars on IEX, and has fewer.' }
      : watchAnswer(u.ticker, view.setups, VERDICTS, view.running, coverage(view.day));
    $('[data-answer]').dataset.kind = a.kind;
    if ($('[data-head]').textContent !== a.head) $('[data-head]').textContent = a.head;
    $('[data-detail]').textContent = [a.detail, err && view ? `Refresh failed, so this is from ${ago(loadedAt)}: ${err}` : ''].filter(Boolean).join(' ');
    $('[data-age]').textContent = loadedAt ? `updated ${ago(loadedAt)}` : '';
  }

  function paintChart() {
    const day = view?.day;
    $('[data-session]').textContent = day ? `${u.ticker} · ${day.date}${view.running ? '' : ' · last session'} · times in UTC` : '5-minute bars';
    if (!day?.c.length) { render(plot, html`<div class="wdv2-empty">${err && !view ? 'The bars could not be loaded.' : !view ? 'Loading the bars…' : !day ? 'Not enough history to draw.' : 'The first bar closes five minutes after the open.'}</div>`); return; }
    const setup = view.setups.find(v => v.state === 'setup');
    render(plot, candlesSvg(day, { width: Math.max(320, plot.clientWidth), height: 360, levels: view.levels, plan: setup ? { stop: setup.sig.stop, ...setup.levels } : null, label: `${u.ticker} 5-minute candles on ${day.date}, last ${px(lastPrice(day))}` }));
    paintReadout();
  }
  function paintReadout() {
    const day = view?.day; if (!day?.c.length) { $('[data-readout]').textContent = ''; return; }
    let i = hover >= 0 && hover < day.c.length ? hover : day.c.length - 1;
    while (i > 0 && !Number.isFinite(day.c[i])) i--;
    $('[data-readout]').textContent = `${hhmm(day.open + i * 300_000)}  O ${px(day.o[i])}  H ${px(day.h[i])}  L ${px(day.l[i])}  C ${px(day.c[i])}`;
  }

  function paintSetups() {
    if (!view?.day) { render($('[data-setups]'), html`<div class="wdv2-ptitle">SETUPS</div><div class="wdv2-empty">${view ? 'No setups can be read.' : err ? 'Nothing was read.' : 'Loading…'}</div>`); return; }
    render($('[data-setups]'), html`<div class="wdv2-ptitle">SETUPS</div>
      ${view.setups.map(v => html`
        <div class="sw-setup" data-state="${v.state}">
          <div class="sw-setup-head"><b>${v.code} ${v.label}</b><span class="sw-state">${v.sig ? `${v.sig.dir} ` : ''}${STATE_TEXT[v.state]}</span></div>
          <div class="sw-verdict" data-status="${VERDICTS[v.code].status}">${VERDICTS[v.code].text}</div>
          ${v.sig ? html`
            <ul class="sw-rules">${v.rules.map(r => html`<li class="${r.ok ? 'ok' : 'no'}"><span aria-hidden="true">${r.ok ? '✓' : '✕'}</span><span>${r.label}<span class="sr-only">${r.ok ? ' passed' : ' failed'}</span></span><span class="sw-val">${r.value}</span></li>`)}</ul>
            <div class="sw-plan">Read at ${hhmm(v.at)} · close ${px(v.sig.close)} · stop ${px(v.sig.stop)} · TP1 ${px(v.levels.tp1)} · TP2 ${px(v.levels.tp2)}</div>`
          : html`<div class="sw-plan">${v.state === 'thin' ? 'Too many bars are missing to say.' : v.state === 'waiting' ? `No trigger yet. Possible until ${hhmm(v.until)}.` : `No trigger by ${hhmm(v.until)}.`}</div>`}
        </div>`)}`);
  }
  function paintLevels() {
    const day = view?.day; if (!day) { render($('[data-levels]'), html`<div class="wdv2-ptitle">LEVELS</div><div class="wdv2-empty">—</div>`); return; }
    const last = lastPrice(day);
    render($('[data-levels]'), html`<div class="wdv2-ptitle">LEVELS<span class="wdv2-ptitle-right">ATR ${px(day.atr)}</span></div>
      <table class="data-table"><thead><tr><th>level</th><th class="num">price</th><th class="num">from last</th></tr></thead><tbody>
      ${view.levels.map(l => html`<tr><td><span class="sw-key lv-${l.id}" aria-hidden="true"></span>${l.label}</td><td class="num">${px(l.price)}</td><td class="num">${Number.isFinite(last) ? `${l.price >= last ? '+' : '−'}${Math.abs((l.price / last - 1) * 100).toFixed(2)}%` : '—'}</td></tr>`)}</tbody></table>`);
  }
  const paint = () => { paintAnswer(); paintChart(); paintSetups(); paintLevels(); };

  async function load({ fresh = false } = {}) {
    const id = ++loadId, now = Date.now();
    if (fresh) { view = null; err = null; loadedAt = null; hover = -1; paint(); }
    try {
      const calendar = normalizeCalendar(await fetchCalendar(isoDay(now - HISTORY_DAYS * DAY), isoDay(now)));
      const today = calendar.findLastIndex(d => d.open <= now);
      const days = calendar.slice(0, today + 1), bars = await fetchIntradayBars([...new Set([u.ticker, 'SPY'])], days[0].open, now);
      if (id !== loadId) return;
      const read = (t) => { const d = buildDays(bars.get(t), days).at(-1); return d ? dayUntil(d, now) : null; };
      const day = read(u.ticker), session = days.at(-1);
      view = { day, running: now < session.close, setups: day ? candidateViews(day, read('SPY')) : [], levels: day ? dayLevels(day) : [] };
      err = null; loadedAt = now;
    } catch (e) { if (id !== loadId) return; err = e.message; }
    paint();
  }

  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'refresh') load();
    if (a === 'ticket') go(`ticket/${u.perp}`);
  });
  $('[data-ticker]').addEventListener('change', (e) => {
    u = UNIVERSE.find(x => x.ticker === e.target.value);
    history.replaceState(null, '', `#/stockwatch/${u.perp}`);
    load({ fresh: true });
  });
  plot.addEventListener('pointermove', (e) => { if (view?.day) { hover = slotAt(e.clientX - plot.getBoundingClientRect().left, Math.max(320, plot.clientWidth), view.day.n); paintReadout(); } });
  plot.addEventListener('pointerleave', () => { hover = -1; paintReadout(); });
  const sized = new ResizeObserver(() => paintChart());
  sized.observe(plot);
  load({ fresh: true });
  const timer = setInterval(() => { if (!view || view.running || err) load(); else paintAnswer(); }, REFRESH_MS);
  return () => { loadId++; clearInterval(timer); sized.disconnect(); };
}
