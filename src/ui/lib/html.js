// Minimal safe templating: every interpolated value is HTML-escaped unless it
// is itself an html`` result (or wrapped in raw()). Arrays are joined; null,
// undefined and false render as nothing — so `${cond && html`…`}` works.

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v).replace(/[&<>"']/g, c => ESC[c]);
export const raw = (s) => new Raw(String(s));

function part(v) {
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
}

export function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += part(vals[i]) + strings[i + 1];
  return new Raw(out);
}

/** Replace el's content with an html`` result. */
export function render(el, content) { el.innerHTML = part(content); }

export const $ = (sel, root = document) => root.querySelector(sel);

const painted = new WeakMap();

/**
 * render() for a region that repaints while the user works in it: skips the
 * write when nothing changed, and gives focus back to the control that had it
 * (matched by its data-k attribute).
 */
export function repaint(el, content) {
  const s = part(content);
  if (painted.get(el) === s) return;
  painted.set(el, s);
  keepFocus(el, () => { el.innerHTML = s; });
}

/** Run a change to el's content and give focus back to the same control (by data-k). */
export function keepFocus(el, change) {
  const held = el.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  change();
  if (held) el.querySelector(`[data-k="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}
