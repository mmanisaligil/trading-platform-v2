// ══════════════════════════════════════════════════════════════════
// CHART · CUMULATIVE NET R — one step line per sleeve
//
// Change over time for ≤ 3 series → a line. R only moves when a trade closes,
// so the line is a STEP (flat between exits), plotted against the exit bar on
// a time axis from the book's start to its as-of bar. One y-axis, zero line
// emphasised, hairline solid grid. Legend always (≥ 2 series); end labels only
// when they don't collide. Crosshair snaps to the nearest trade exit and the
// tooltip lists every series at that time. Keyboard: focus + ←/→.
// Labels are written with textContent (symbols come from data).
// The closed-trades table on the same screen is this chart's table view.
// ══════════════════════════════════════════════════════════════════

import { r, utc } from '../lib/format.js';

const NS = 'http://www.w3.org/2000/svg';
const DAY = 86_400_000;

function svgEl(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
}
function div(cls, parent, text) {
  const n = document.createElement('div');
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  parent?.appendChild(n);
  return n;
}

function niceStep(raw) {
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
}
function niceTicks(lo, hi, count = 5) {
  const step = niceStep((hi - lo) / count);
  const out = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
function timeTicks(from, to, max = 7) {
  const spanDays = (to - from) / DAY;
  const step = [1, 2, 3, 7, 14, 30, 60, 90].find(s => spanDays / s <= max) ?? 180;
  const first = Math.ceil(from / DAY) * DAY;
  const out = [];
  for (let t = first; t <= to; t += step * DAY) out.push(t);
  return out;
}

/** Cumulative value of a series at time t (0 before its first exit). */
function valueAt(s, t) {
  let v = 0;
  for (const p of s.points) { if (p.t <= t) v = p.cum; else break; }
  return v;
}

/**
 * mountCumulativeChart(host, { series, from, to, height }) → teardown
 *   series: [{ key, label, color, points: [{ t, cum, note }] }]  (points ascending by t)
 */
export function mountCumulativeChart(host, { series, from, to, height = 230 }) {
  host.replaceChildren();
  host.classList.add('cr-chart');

  const legend = div('cr-legend', host);
  for (const s of series) {
    const item = div('cr-legend-item', legend);
    const key = div('cr-key', item);
    key.style.background = s.color;
    item.append(document.createTextNode(s.label));
  }

  const plot = div('cr-plot', host);
  const tip = div('cr-tip', plot);
  tip.hidden = true;

  const stops = [...new Set(series.flatMap(s => s.points.map(p => p.t)))].sort((a, b) => a - b);
  if (!stops.length) {
    div('wdv2-empty', plot, 'NO CLOSED TRADES YET — THE LINE STARTS AT THE FIRST EXIT');
    return () => {};
  }

  let svg = null, cursor = -1, geom = null;

  function draw() {
    const W = Math.max(320, plot.clientWidth);
    const H = height;
    const M = { l: 48, r: 96, t: 12, b: 26 };
    const pw = W - M.l - M.r, ph = H - M.t - M.b;

    const vals = [0, ...series.flatMap(s => s.points.map(p => p.cum))];
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
    const yt = niceTicks(lo, hi, 5);
    const y0 = yt[0], y1 = yt[yt.length - 1];
    const x = (t) => M.l + ((t - from) / Math.max(1, to - from)) * pw;
    const y = (v) => M.t + (1 - (v - y0) / (y1 - y0)) * ph;
    geom = { x, y, M, pw, ph, W };

    svg?.remove();
    svg = svgEl('svg', {
      width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'cr-svg', tabindex: 0, role: 'img',
      'aria-label': `Cumulative net R by sleeve: ${series.map(s => `${s.label} ${r(s.points.at(-1)?.cum ?? 0)} R`).join(', ')}`,
    });
    plot.insertBefore(svg, tip);

    const grid = svgEl('g', {}, svg);
    for (const v of yt) {
      svgEl('line', { x1: M.l, x2: M.l + pw, y1: y(v), y2: y(v), class: v === 0 ? 'cr-zero' : 'cr-grid' }, grid);
      svgEl('text', { x: M.l - 8, y: y(v) + 3, class: 'cr-axis', 'text-anchor': 'end' }, grid).textContent = r(v, Number.isInteger(v) ? 0 : 1);
    }
    for (const t of timeTicks(from, to)) {
      svgEl('text', { x: x(t), y: H - 8, class: 'cr-axis', 'text-anchor': 'middle' }, grid).textContent = utc(t).slice(5, 10);
    }

    for (const s of series) {
      if (!s.points.length) continue;
      let d = `M ${x(from)} ${y(0)}`;
      for (const p of s.points) d += ` H ${x(p.t)} V ${y(p.cum)}`;
      d += ` H ${x(to)}`;
      // Colours go through `style` — var() is not reliable in SVG presentation attributes.
      svgEl('path', { d, class: 'cr-line', style: `stroke:${s.color}` }, svg);
      for (const p of s.points) svgEl('circle', { cx: x(p.t), cy: y(p.cum), r: 4, class: 'cr-dot', style: `fill:${s.color}` }, svg);
    }

    // End labels, only when they separate cleanly (never stacked/nudged).
    const ends = series.filter(s => s.points.length).map(s => ({ s, v: s.points.at(-1).cum, py: y(s.points.at(-1).cum) }))
      .sort((a, b) => a.py - b.py);
    const clear = ends.every((e, i) => i === 0 || e.py - ends[i - 1].py >= 16);
    if (clear) {
      for (const e of ends) {
        svgEl('line', { x1: M.l + pw + 6, x2: M.l + pw + 18, y1: e.py, y2: e.py, class: 'cr-endkey', style: `stroke:${e.s.color}` }, svg);
        svgEl('text', { x: M.l + pw + 22, y: e.py + 4, class: 'cr-endlabel' }, svg).textContent = `${e.s.key} ${r(e.v)}R`;
      }
    }

    const cross = svgEl('line', { x1: 0, x2: 0, y1: M.t, y2: M.t + ph, class: 'cr-cross', visibility: 'hidden' }, svg);
    const hit = svgEl('rect', { x: M.l, y: M.t, width: pw, height: ph, class: 'cr-hit' }, svg);
    geom.cross = cross;

    hit.addEventListener('pointermove', (ev) => {
      const box = svg.getBoundingClientRect();
      const px = ev.clientX - box.left;
      let best = 0;
      for (let i = 1; i < stops.length; i++) if (Math.abs(x(stops[i]) - px) < Math.abs(x(stops[best]) - px)) best = i;
      show(best);
    });
    hit.addEventListener('pointerleave', hide);
    svg.addEventListener('focus', () => show(cursor >= 0 ? cursor : stops.length - 1));
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowLeft')  { show(Math.max(0, cursor - 1)); ev.preventDefault(); }
      if (ev.key === 'ArrowRight') { show(Math.min(stops.length - 1, cursor + 1)); ev.preventDefault(); }
    });
    if (cursor >= 0 && !tip.hidden) show(cursor);
  }

  function show(i) {
    cursor = i;
    const t = stops[i];
    const { x, cross, W } = geom;
    cross.setAttribute('x1', x(t)); cross.setAttribute('x2', x(t)); cross.setAttribute('visibility', 'visible');

    tip.replaceChildren();
    div('cr-tip-head', tip, `${utc(t)} UTC`);
    for (const s of series) {
      const row = div('cr-tip-row', tip);
      const key = div('cr-tip-key', row);
      key.style.background = s.color;
      div('cr-tip-val', row, `${r(valueAt(s, t))} R`);
      div('cr-tip-lbl', row, s.label);
    }
    const notes = series.flatMap(s => s.points.filter(p => p.t === t).map(p => `${s.key} · ${p.note}`));
    for (const n of notes) div('cr-tip-note', tip, n);

    tip.hidden = false;
    const left = x(t) + 14;
    tip.style.left = `${left + tip.offsetWidth > W ? x(t) - 14 - tip.offsetWidth : left}px`;
  }
  function hide() {
    tip.hidden = true;
    geom?.cross?.setAttribute('visibility', 'hidden');
  }

  const ro = new ResizeObserver(() => draw());
  ro.observe(plot);
  draw();
  return () => ro.disconnect();
}
