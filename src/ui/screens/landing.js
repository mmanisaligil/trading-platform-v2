import { html, render } from '../lib/html.js';
import { utcClock, utc } from '../lib/format.js';
import { HUBS, modulesOf } from '../modules.js';
import { sessionView } from '../stocks/session-view.js';
import { appState } from '../app-state.js';
import { barsBehind } from '../paper/book-model.js';
import { BOOK_RUNS, endOf } from '../../paper/book-end.js';
import { startLandingCanvas } from '../landing-canvas.js';
import { ENGINE_VERSION } from '../version.js';

export function mountLanding(root, { go }) {
  root.className = 'screen screen-landing';
  render(root, html`
    <canvas class="landing-canvas" aria-hidden="true"></canvas>
    <div class="landing-content">
      <div class="landing-eyebrow">TRADING PLATFORM · STRATEGY SELECTOR ENGINE v${ENGINE_VERSION} · V.I.V.I.E.N.N.E.</div>
      <h1 class="landing-title">
        <span class="title-welcome">WELCOME,</span>
        <span class="title-commander">COMMANDER</span>
      </h1>
      <div class="landing-subtitle">Crypto · ${BOOK_RUNS ? 'Forward Paper Test' : 'Research'} &nbsp;|&nbsp; Stocks · Research</div>
      <div class="landing-status-bar" data-status></div>
      <div class="module-grid hub-grid">
        ${HUBS.map(h => html`
          <button class="module-card hub-card is-ready" style="--mc:${h.color}" data-go="${h.id}">
            <div class="module-icon">${h.icon}</div>
            <div class="module-name">${h.name}</div>
            <div class="module-desc">${h.desc}</div>
            <div class="hub-modules">${modulesOf(h.id).map(m => html`<span class="${m.ready ? '' : 'dim'}">${m.icon} ${m.name}</span>`)}</div>
            <div class="module-tag">${h.tag}</div>
            <div class="module-arrow">→</div>
          </button>`)}
      </div>
      <div class="landing-clock" data-clock></div>
      <div class="landing-disclaimer">${BOOK_RUNS ? 'PAPER' : 'RESEARCH'} ONLY · NO ORDER PATH · NOT INVESTMENT ADVICE</div>
    </div>`);

  const stopCanvas = startLandingCanvas(root.querySelector('.landing-canvas'));
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

  const statusEl = root.querySelector('[data-status]');
  const clockEl = root.querySelector('[data-clock]');
  const paint = (s) => render(statusEl, statusBar(s));
  const unsub = appState.subscribe(paint);
  paint(appState.get());
  const tick = () => { clockEl.textContent = `${utcClock()} UTC`; paint(appState.get()); };
  tick();
  const clock = setInterval(tick, 1000);

  return () => { stopCanvas(); unsub(); clearInterval(clock); };
}

const behind = (data) => {
  const ended = endOf(data.book.id);
  if (ended) return `ENDED ${ended}`;
  const n = barsBehind(data, Date.now());
  return n ? `${n} BAR${n === 1 ? '' : 'S'} BEHIND` : `TO ${utc(data.asOf).slice(5)}`;
};

function statusBar({ exchange, ledger, market }) {
  const ex = exchange.status === 'online'
    ? ['dot-green', `ONLINE · ${exchange.rttMs}ms`]
    : exchange.status === 'offline' ? ['dot-red', 'OFFLINE'] : ['dot-yellow', 'CONNECTING'];
  const lg = ledger.status === 'ready' || ledger.status === 'stale'
    ? [ledger.status === 'stale' || barsBehind(ledger.data, Date.now()) ? 'dot-old' : endOf(ledger.data.book.id) ? '' : 'dot-green', `${ledger.data.book.id} · ${behind(ledger.data)}`]
    : ledger.status === 'error' ? ['dot-red', 'NOT FOUND'] : ['dot-yellow', 'LOADING'];
  return html`
    <div class="lsb-item"><div class="lsb-dot ${ex[0]}"></div><span class="lsb-label">BINANCE FAPI</span><span class="lsb-val">${ex[1]}</span></div>
    <div class="lsb-divider"></div>
    <div class="lsb-item"><div class="lsb-dot ${lg[0]}"></div><span class="lsb-label">PAPER LEDGER</span><span class="lsb-val">${lg[1]}</span></div>
    <div class="lsb-divider"></div>
    ${usMarket(market)}`;
}

function usMarket(market) {
  const sv = sessionView(market);
  return html`<div class="lsb-item" title="${sv.error ?? 'Alpaca calendar, through the local proxy'}"><div class="lsb-dot ${sv.cls}"></div><span class="lsb-label">US MARKET</span><span class="lsb-val">${sv.text}</span></div>`;
}
