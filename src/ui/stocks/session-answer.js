// What the US session means for the plan, in words: the stock screens open with it.
// The countdown is an empty slot that tickCounts() fills, so the line around it
// (and any button in it) is not redrawn every second.

import { html } from '../lib/html.js';

/** sessionAnswer(sessionView) → { kind, head, detail } */
export function sessionAnswer(sv) {
  const count = html`<b data-count></b>`;
  if (!sv.ready) {
    return sv.error
      ? { kind: 'stale', head: 'SESSION UNKNOWN', detail: html`The US calendar did not load (${sv.error}).` }
      : { kind: 'loading', head: 'LOADING THE CALENDAR', detail: '' };
  }
  if (sv.state === 'RTH') {
    return { kind: 'plain', head: 'MARKET OPEN', detail: html`Every position flat before the close, in ${count}.${sv.earlyClose ? ' Early close today.' : ''}` };
  }
  return { kind: 'plain', head: sv.text, detail: html`Next open in ${count}. The plan opens positions in regular hours only.` };
}
