import { html, render } from '../lib/html.js';

export function mountPlaceholder(root, { module: m }) {
  root.className = 'screen';
  render(root, html`
    <div class="module-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:${m.color}">${m.icon}</span>
        <span class="mh-title">${m.name}</span>
        <span class="mh-sub">${m.desc}</span>
      </div>
    </div>
    <div class="module-body">
      <div class="placeholder wdv2-panel">
        <div class="phase">NOT BUILT YET · ${m.tag}</div>
        <h2>What this module will be</h2>
        <ul>${m.plan.map(p => html`<li>${p}</li>`)}</ul>
        <p class="dim">Rebuilt on the v0.9 engine, which the panel imports directly: one copy of the code, checked against the backtest by test/live-parity.test.js.</p>
      </div>
    </div>`);
  return () => {};
}
