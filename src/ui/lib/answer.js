// The answer line: what a screen has to say, in words, beside its title
// (docs/DESIGN.md, "The answer comes first").
//
// kind sets the colour only, the head always says it in words:
//   signal   a paper signal                   → cyan
//   refused  untested  stale  → read with care → yellow
//   error    nothing could be read            → red
//   anything else                             → plain

import { html, repaint } from './html.js';

export const answerSlot = () => html`
  <div class="answer" data-answer>
    <span class="answer-head" data-answer-head role="status"></span>
    <span class="answer-body" data-answer-body></span>
  </div>`;

/** body: html`` content, usually chips, an .answer-detail and a way out of a failed state. */
export function setAnswer(root, { kind, head, body = '' }) {
  root.querySelector('[data-answer]').dataset.kind = kind;
  repaint(root.querySelector('[data-answer-head]'), html`${head}`);
  repaint(root.querySelector('[data-answer-body]'), html`${body}`);
}
