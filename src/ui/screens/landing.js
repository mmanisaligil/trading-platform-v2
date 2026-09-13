import { html, render } from '../lib/html.js';
import { utcClock, utc } from '../lib/format.js';
import { MODULES } from '../modules.js';
import { appState } from '../app-state.js';
import { startLandingCanvas } from '../landing-canvas.js';
import { ENGINE_VERSION } from '../version.js';

export function mountLanding(root, { go }) {
  root.className = 'screen screen-landing';
  render(root, html`
    <canvas class="landing-canvas" aria-hidden="true"></canvas>
    <div class="landing-content">
      <div class="landing-eyebrow">STRATEGY SELECTOR · ENGINE v${ENGINE_VERSION} · V.I.V.I.E.N.N.E.</div>
      <h1 class="landing-title">
        <span class="title-welcome">WELCOME,</span>
        <span class="title-commander">COMMANDER</span>
      </h1>
      <div class="landing-subtitle">Scenario Engine · Forward Paper Test in Progress</div>
      <div class="landing-status-bar" data-status></div>
      <div class="module-grid">
        ${MODULES.map(m => html`
          <button class="module-card ${m.ready ? 'is-ready' : 'is-pending'}" style="--mc:${m.color}" data-go="${m.id}">
            <div class="module-icon">${m.icon}</div>
            <div class="module-name">${m.name}</div>
            <div class="module-desc">${m.desc}</div>
            <div class="module-tag">${m.tag}</div>
            <div class="module-arrow">→</div>
          </button>`)}
      </div>
      <div class="landing-clock" data-clock></div>
      <div class="landing-disclaimer">PAPER ONLY · NO ORDER PATH · NOT INVESTMENT ADVICE</div>
    </div>`);

  const stopCanvas = startLandingCanvas(root.querySelector('.landing-canvas'));
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

  const statusEl = root.querySelector('[data-status]');
  const clockEl = root.querySelector('[data-clock]');
  const paint = (s) => render(statusEl, statusBar(s));
  const unsub = appState.subscribe(paint);
  paint(appState.get());
  const tick = () => { clockEl.textContent = `${utcClock()} UTC`; };
  tick();
  const clock = setInterval(tick, 1000);

  return () => { stopCanvas(); unsub(); clearInterval(clock); };
}

function statusBar({ exchange, ledger }) {
  const ex = exchange.status === 'online'
    ? ['dot-green', `ONLINE · ${exchange.rttMs}ms`]
    : exchange.status === 'offline' ? ['dot-red', 'OFFLINE'] : ['dot-yellow', 'CONNECTING'];
  const lg = ledger.status === 'ready' || ledger.status === 'stale'
    ? [ledger.status === 'ready' ? 'dot-green' : 'dot-yellow', `${ledger.data.book.id} · AS OF ${utc(ledger.data.asOf)}`]
    : ledger.status === 'error' ? ['dot-red', 'NOT FOUND'] : ['dot-yellow', 'LOADING'];
  return html`
    <div class="lsb-item"><div class="lsb-dot ${ex[0]}"></div><span class="lsb-label">BINANCE FAPI</span><span class="lsb-val">${ex[1]}</span></div>
    <div class="lsb-divider"></div>
    <div class="lsb-item"><div class="lsb-dot ${lg[0]}"></div><span class="lsb-label">PAPER LEDGER</span><span class="lsb-val">${lg[1]}</span></div>
    <div class="lsb-divider"></div>
    <div class="lsb-item"><div class="lsb-dot dot-green"></div><span class="lsb-label">ENGINE</span><span class="lsb-val">v${ENGINE_VERSION} · GOLDEN</span></div>`;
}
