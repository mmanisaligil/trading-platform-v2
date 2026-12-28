import { html, render } from '../lib/html.js';
import { modulesOf } from '../modules.js';

/** A hub's own page: its modules as cards (the v0.8 module grid). */
export function mountHub(root, { go, hub }) {
  root.className = 'screen screen-hub';
  render(root, html`
    <div class="module-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:${hub.color}">${hub.icon}</span>
        <span class="mh-title">${hub.name}</span>
        <span class="mh-sub">${hub.desc}</span>
      </div>
    </div>
    <div class="hub-body">
      <div class="module-grid">
        ${modulesOf(hub.id).map(m => html`
          <button class="module-card ${m.ready ? 'is-ready' : 'is-pending'}" style="--mc:${m.color}" data-go="${m.id}">
            <div class="module-icon">${m.icon}</div>
            <div class="module-name">${m.name}</div>
            <div class="module-desc">${m.desc}</div>
            <div class="module-tag">${m.tag}</div>
            <div class="module-arrow">→</div>
          </button>`)}
      </div>
    </div>`);
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  return () => {};
}
