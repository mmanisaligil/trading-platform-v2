// ══════════════════════════════════════════════════════════════════
// SCREEN · MACRO: rates, the dollar, volatility, gold and mood
//
// Background only. No scenario reads these figures, so nothing here is
// coloured as good or bad, ranked or called bullish. Rust reads the sources,
// each at its own pace; this screen only asks what is there.
// ══════════════════════════════════════════════════════════════════

import { html, render, repaint } from '../lib/html.js';
import { answerSlot, setAnswer } from '../lib/answer.js';
import { macroFigures } from '../../adapters/host.js';
import { GROUPS, ROWS, rowView, byId, macroAnswer, linePath } from '../macro/macro-model.js';

const ASK_EVERY_MS = 60_000;
const [W, H] = [200, 34];

export function mountMacro(root, { go }) {
  root.className = 'screen';
  render(root, html`
    <div class="module-header answer-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:var(--orange)">⬡</span>
        <span class="mh-title">MACRO</span>
      </div>
      ${answerSlot()}
    </div>
    <div class="module-body"><section class="wdv2-panel" data-figures aria-label="Figures"></section></div>`);
  const st = { data: null, error: null, asking: false };
  let alive = true;

  function paint() {
    const now = Date.now(), a = macroAnswer(st, now);
    const failed = st.error || ROWS.some(r => rowView(r, byId(st.data), now).error);
    setAnswer(root, {
      ...a,
      body: html`${a.detail && html`<span class="answer-detail">${a.detail}</span>`}
        ${failed && html`<button class="btn-ghost" data-act="again" data-k="again" aria-disabled="${st.asking}">READ AGAIN</button>`}`,
    });
    repaint(root.querySelector('[data-figures]'), st.data ? figures(byId(st.data), now) : html`<div class="wdv2-empty">${st.error ? 'No figures to show.' : 'Reading the figures…'}</div>`);
  }

  async function ask(again = false) {
    if (st.asking) return;
    st.asking = true;
    if (again) paint();
    try {
      const data = await macroFigures({ again });
      if (!byId(data)) throw new Error('the program answered in another form than expected');
      st.data = data; st.error = null;
    } catch (e) { st.error = e.message; }
    st.asking = false;
    if (alive) paint();
  }

  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'again') ask(true);
    if (act === 'research') go('research');
  });
  paint();
  ask();
  const timer = setInterval(ask, ASK_EVERY_MS);
  return () => { alive = false; clearInterval(timer); };
}

const none = html`<span class="dim">—</span>`;

function figures(read, now) {
  return html`
    <div class="table-wrap" tabindex="0" role="region" aria-label="Macro figures"><table class="data-table first-fixed macro-table">
      <thead><tr><th>Figure</th><th class="num">Latest</th><th>As of</th><th class="num">1 week</th><th class="num">1 month</th><th class="num">1 year</th><th>Past year</th><th class="num">Lowest</th><th class="num">Highest</th><th>Source</th></tr></thead>
      ${GROUPS.map(g => html`<tbody>
        <tr class="macro-group"><th scope="rowgroup" colspan="10"><span>${g.name}</span></th></tr>
        ${g.rows.map(r => figure(rowView(r, read, now)))}
      </tbody>`)}
    </table></div>
    <div class="macro-notes">
      <p>No strategy here reads these figures. What our own tests found about inflation reports and the Nasdaq is under <button class="macro-link" data-act="research" data-k="research">Research</button>.</p>
      <p>pts: percentage points. This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis. VIX: copyright Cboe. Dominance: data from coingecko.com. Fear & Greed: data from alternative.me.</p>
    </div>`;
}

function figure(v) {
  const change = (k) => html`<td class="num">${v.changes[k] ?? none}</td>`;
  return html`<tr>
    <td><span class="macro-name">${v.name}</span><span class="macro-about">${v.about}</span></td>
    <td class="num macro-value">${v.value}</td>
    <td>${v.at || none}${v.state === 'old' && html`<span class="macro-fault">out of date</span>`}${v.error && html`<span class="macro-fault">${v.error}</span>`}</td>
    ${['week', 'month', 'year'].map(change)}
    <td class="macro-line">${v.line ? spark(v.line) : v.noHistory ? html`<span class="dim">no free history</span>` : none}</td>
    <td class="num">${v.range?.[0] ?? none}</td>
    <td class="num">${v.range?.[1] ?? none}</td>
    <td>${v.source}</td>
  </tr>`;
}

/** The lowest and highest value stand beside it in figures, so the picture itself is left out for screen readers. */
function spark(line) {
  const { path, end } = linePath(line, W, H);
  return html`<svg class="macro-spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${path}"/><circle cx="${end[0]}" cy="${end[1]}" r="2.5"/></svg>`;
}
