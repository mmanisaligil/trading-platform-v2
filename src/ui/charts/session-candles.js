// ══════════════════════════════════════════════════════════════════
// CHART · SESSION CANDLES — one regular session of 5-minute bars
//
// The x axis is the whole session, so the empty part shows the time left.
// Price axis on the right, reference levels as dashed lines, volume below.
// Pure: returns markup; the caller measures the width and repaints.
// ══════════════════════════════════════════════════════════════════

import { html } from '../lib/html.js';
import { SLOT_MS } from '../../stocks/strategies.js';

const M = { l: 8, r: 64, t: 10, b: 22 }, VOL = 0.16;
const STEPS = [1, 2, 2.5, 5, 10];
const hhmm = (ms) => new Date(ms).toISOString().slice(11, 16);

/** Which slot the pointer is over, or -1. */
export function slotAt(x, width, n) {
  const i = Math.floor((x - M.l) / (width - M.l - M.r) * n);
  return i >= 0 && i < n ? i : -1;
}

/** candlesSvg(day, { width, height, levels, plan }) — plan: { stop, tp1, tp2 } of a setup, drawn solid. */
export function candlesSvg(day, { width, height, levels = [], plan = null, label = '' }) {
  const bars = Array.from(day.c, (c, i) => ({ i, o: day.o[i], h: day.h[i], l: day.l[i], c, v: day.v[i] })).filter(b => Number.isFinite(b.c));
  const lines = [...levels.map(l => ({ ...l, cls: `lv-${l.id}` })), ...(plan ? [['stop', 'Stop'], ['tp1', 'TP1'], ['tp2', 'TP2']].map(([id, text]) => ({ id, label: text, price: plan[id], cls: `pl-${id}` })) : [])];
  let hi = Math.max(...bars.map(b => b.h), day.prevClose), lo = Math.min(...bars.map(b => b.l), day.prevClose);
  // A level far outside the day's range would flatten the candles; it stays in the table instead.
  const span = Math.max(hi - lo, day.atr * 0.5);
  const shown = lines.filter(l => l.price <= hi + span * 0.5 && l.price >= lo - span * 0.5);
  for (const l of shown) { hi = Math.max(hi, l.price); lo = Math.min(lo, l.price); }
  const pad = (hi - lo || day.prevClose * 0.01) * 0.05; hi += pad; lo -= pad;

  const pw = width - M.l - M.r, ph = height - M.t - M.b, ch = ph * (1 - VOL) - 6, slot = pw / day.n;
  const x = (i) => M.l + (i + 0.5) * slot, y = (p) => M.t + (hi - p) / (hi - lo) * ch, bw = Math.max(1, slot * 0.66);
  const maxV = Math.max(1, ...bars.map(b => b.v)), base = M.t + ph;
  const raw = (hi - lo) / 5, pow = 10 ** Math.floor(Math.log10(raw)), step = STEPS.find(s => s * pow >= raw) * pow, digits = Math.max(2, -Math.floor(Math.log10(step)));
  const ticks = []; for (let p = Math.ceil(lo / step) * step; p <= hi; p += step) ticks.push(p);
  const every = day.n > 60 ? 12 : 6, times = []; for (let i = 0; i <= day.n; i += every) times.push(i);
  const last = bars.at(-1);

  return html`<svg class="sc-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">
    ${ticks.map(p => html`<line class="sc-grid" x1="${M.l}" x2="${M.l + pw}" y1="${y(p)}" y2="${y(p)}"/><text class="sc-axis" x="${width - M.r + 8}" y="${y(p) + 4}">${p.toFixed(digits)}</text>`)}
    ${times.map(i => html`<text class="sc-axis" text-anchor="${i === 0 ? 'start' : i === day.n ? 'end' : 'middle'}" x="${M.l + i * slot}" y="${height - 6}">${hhmm(day.open + i * SLOT_MS)}</text>`)}
    ${bars.map(b => html`<rect class="sc-vol" x="${x(b.i) - bw / 2}" y="${base - b.v / maxV * ph * VOL}" width="${bw}" height="${b.v / maxV * ph * VOL}"/>`)}
    ${shown.map(l => html`<line class="sc-level ${l.cls}" x1="${M.l}" x2="${M.l + pw}" y1="${y(l.price)}" y2="${y(l.price)}"/>`)}
    ${bars.map(b => html`<g class="${b.c >= b.o ? 'sc-up' : 'sc-down'}"><line x1="${x(b.i)}" x2="${x(b.i)}" y1="${y(b.h)}" y2="${y(b.l)}"/><rect x="${x(b.i) - bw / 2}" y="${y(Math.max(b.o, b.c))}" width="${bw}" height="${Math.max(1, Math.abs(y(b.o) - y(b.c)))}"/></g>`)}
    ${last && html`<rect class="sc-tag" x="${width - M.r + 4}" y="${y(last.c) - 9}" width="${M.r - 6}" height="18" rx="3"/><text class="sc-tag-text" x="${width - M.r + 8}" y="${y(last.c) + 4}">${last.c.toFixed(2)}</text>`}
  </svg>`;
}
