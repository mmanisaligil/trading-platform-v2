import { html, render } from './lib/html.js';
import { utcClock, countdown, msToNextClose } from './lib/format.js';
import { MODULES } from './modules.js';
import { appState } from './app-state.js';
import { intervalMs } from '../config/intervals.js';

const FOUR_H = intervalMs('4h');

/** Persistent nav bar. Returns { setActive(id|null), destroy() }. */
export function mountNav(el, { go }) {
  render(el, html`
    <div class="nav-left">
      <button class="nav-home" data-go="">⬡ STRATEGY SELECTOR</button>
      <span class="nav-sep">·</span>
      <span class="nav-breadcrumb" data-crumb>—</span>
    </div>
    <div class="nav-center">
      ${MODULES.map(m => html`<button class="nav-btn ${m.ready ? '' : 'is-pending'}" data-go="${m.id}" title="${m.ready ? m.name : `${m.name} · ${m.tag}`}">${m.icon} ${m.name}</button>`)}
    </div>
    <div class="nav-right">
      <span class="nav-pill paper" title="Simulated fills only. The panel has no order path.">PAPER · NO LIVE ORDERS</span>
      <span class="nav-status" data-ex></span>
      <span class="nav-clock" data-clock></span>
    </div>`);

  el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

  const exEl = el.querySelector('[data-ex]');
  const clockEl = el.querySelector('[data-clock]');
  const paintEx = ({ exchange }) => {
    const cls = exchange.status === 'online' ? 'dot-green' : exchange.status === 'offline' ? 'dot-red' : 'dot-yellow';
    render(exEl, html`<span class="status-dot ${cls}"></span>${exchange.status === 'online' ? `FAPI ${exchange.rttMs}ms` : exchange.status.toUpperCase()}`);
  };
  const unsub = appState.subscribe(paintEx);
  paintEx(appState.get());

  const tick = () => {
    // The paper book runs on the 4h grid — the next close is when `npm run paper` has news.
    render(clockEl, html`<b>${utcClock()}</b> UTC · 4H CLOSE <span class="next-close">${countdown(msToNextClose(FOUR_H))}</span>`);
  };
  tick();
  const clock = setInterval(tick, 1000);

  return {
    setActive(id) {
      el.hidden = !id;
      el.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.go === id));
      el.querySelector('[data-crumb]').textContent = MODULES.find(m => m.id === id)?.name ?? '—';
    },
    destroy() { unsub(); clearInterval(clock); },
  };
}
