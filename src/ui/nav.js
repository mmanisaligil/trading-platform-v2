import { html, render } from './lib/html.js';
import { utcClock, countdown, msToNextClose } from './lib/format.js';
import { HUBS, modulesOf } from './modules.js';
import { appState } from './app-state.js';
import { intervalMs } from '../config/intervals.js';
import { sessionView, longCountdown } from './stocks/session-view.js';
import { BOOK_RUNS } from '../paper/book-end.js';

const FOUR_H = intervalMs('4h');
const PILL = {
  crypto: BOOK_RUNS
    ? ['paper', 'PAPER · NO LIVE ORDERS', 'Simulated fills only. The panel has no order path.']
    : ['paper', 'RESEARCH · NO ORDER PATH', 'No paper book is running. The panel has no order path.'],
  stocks: ['paper', 'MANUAL ENTRY · NO ORDER PATH', 'The panel plans orders; you place them on Binance yourself.'],
};

/** Persistent nav bar, hub-aware. Returns { setActive({ hub, module }), destroy() }. */
export function mountNav(el, { go }) {
  let hub = 'crypto', active = null;

  render(el, html`
    <div class="nav-left">
      <button class="nav-home" data-go="">⬡ TRADING PLATFORM</button>
      <span class="nav-hubs">${HUBS.map(h => html`<button class="nav-hub" data-go="${h.id}" style="--hc:${h.color}">${h.icon} ${h.id === 'crypto' ? 'CRYPTO' : 'STOCKS'}</button>`)}</span>
    </div>
    <div class="nav-center" data-center></div>
    <div class="nav-right">
      <span class="nav-pill" data-pill></span>
      <span class="nav-status" data-ex></span>
      <span class="nav-clock" data-clock></span>
    </div>`);

  const center = el.querySelector('[data-center]');
  const pill = el.querySelector('[data-pill]');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) go(b.dataset.go);
  });

  const paintCenter = () => {
    render(center, html`${modulesOf(hub).map(m => html`<button class="nav-btn ${m.ready ? '' : 'is-pending'} ${m.id === active ? 'active' : ''}" data-go="${m.id}" title="${m.ready ? m.name : `${m.name} · ${m.tag}`}">${m.icon} ${m.name}</button>`)}`);
    el.querySelectorAll('.nav-hub').forEach(b => b.classList.toggle('active', b.dataset.go === hub));
    const [cls, text, title] = PILL[hub];
    pill.className = `nav-pill ${cls}`; pill.textContent = text; pill.title = title;
  };

  const exEl = el.querySelector('[data-ex]');
  const clockEl = el.querySelector('[data-clock]');
  const paintEx = ({ exchange }) => {
    const cls = exchange.status === 'online' ? 'dot-green' : exchange.status === 'offline' ? 'dot-red' : 'dot-yellow';
    render(exEl, html`<span class="status-dot ${cls}"></span>${exchange.status === 'online' ? `FAPI ${exchange.rttMs}ms` : exchange.status.toUpperCase()}`);
  };
  const unsub = appState.subscribe(paintEx);
  paintEx(appState.get());

  const tick = () => {
    if (hub === 'stocks') {
      // The stock hub runs on the US session: intraday positions close before the bell.
      const sv = sessionView(appState.get().market);
      render(clockEl, sv.ready
        ? html`<span class="status-dot ${sv.cls}"></span> <b>${sv.text}</b>${sv.earlyClose ? ' · EARLY CLOSE' : ''} · ${sv.boundary} <span class="next-close">${longCountdown(sv.inMs)}</span>`
        : html`<span class="status-dot ${sv.cls}"></span> ${sv.text}`);
    } else {
      // The scenarios are read on closed 4h bars: the next close is when a scan has news.
      render(clockEl, html`<b>${utcClock()}</b> UTC · 4H CLOSE <span class="next-close">${countdown(msToNextClose(FOUR_H))}</span>`);
    }
  };
  tick();
  const clock = setInterval(tick, 1000);

  return {
    setActive({ hub: h = null, module = null } = {}) {
      el.hidden = !h;
      if (h) { hub = h; active = module; paintCenter(); tick(); }
    },
    destroy() { unsub(); clearInterval(clock); },
  };
}
