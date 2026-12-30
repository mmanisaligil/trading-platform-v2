import { html, render } from '../lib/html.js';
import { answerSlot, setAnswer } from '../lib/answer.js';
import { modulesOf } from '../modules.js';
import { appState, refreshLedger } from '../app-state.js';
import { bookAnswer } from '../paper/book-model.js';
import { sessionView, tickCounts } from '../stocks/session-view.js';
import { sessionAnswer } from '../stocks/session-answer.js';

/** A hub's own page: where its track stands, then its modules as cards (the v0.8 module grid). */
export function mountHub(root, { go, hub }) {
  root.className = 'screen screen-hub';
  render(root, html`
    <div class="module-header answer-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:${hub.color}">${hub.icon}</span>
        <span class="mh-title">${hub.name}</span>
      </div>
      ${answerSlot()}
    </div>
    <div class="hub-body">
      <div class="module-grid">
        ${modulesOf(hub.id).map(m => html`
          <button class="module-card ${m.ready ? 'is-ready' : 'is-pending'}" style="--mc:${m.color}" data-go="${m.id}">
            <div class="module-icon">${m.icon}</div>
            <div class="module-name">${m.name}</div>
            <div class="module-desc">${m.desc}</div>
            <div class="module-tag">${m.ready ? m.tag : `NOT BUILT YET · ${m.tag}`}</div>
            <div class="module-arrow" aria-hidden="true">→</div>
          </button>`)}
      </div>
    </div>`);

  function paint() {
    const { ledger, market } = appState.get();
    const sv = sessionView(market);
    const a = hub.id === 'crypto' ? bookAnswer(ledger) : sessionAnswer(sv);
    setAnswer(root, {
      ...a,
      body: html`${a.detail && html`<span class="answer-detail">${a.detail}</span>`}
        ${a.action === 'reload' && html`<button class="btn-ghost" data-act="reload" data-k="reload">RELOAD NOW</button>`}`,
    });
    tickCounts(root, sv);
  }
  root.addEventListener('click', (e) => {
    const card = e.target.closest('[data-go]');
    if (card) go(card.dataset.go);
    else if (e.target.closest('[data-act="reload"]')) refreshLedger();
  });
  const unsub = appState.subscribe(paint);
  const timer = setInterval(paint, 1000);
  paint();
  return () => { unsub(); clearInterval(timer); };
}
