// The figures of the Macro screen, ready to show. Rust reads them (rust/crates/feeds/src/background.rs). They are
// background: no scenario reads them, and nothing here calls a value good or bad.

import { utc, utcDate } from '../lib/format.js';

const DAY = 86_400_000;

// `old`: older than this and the figure isn't current any more. Rates and VIX come a working day later and rest on
// weekends and holidays; the Fed publishes the dollar index once a week.
export const GROUPS = [
  {
    name: 'US interest rates', rows: [
      { id: 'fed', of: 'fed_high', low: 'fed_low', name: 'Fed target range', about: 'set by the Federal Reserve', unit: '%', digits: 2, old: 4 * DAY, source: 'FRED' },
      { id: 'y10', name: '10-year Treasury yield', about: 'what the US pays for ten years', unit: '%', digits: 2, old: 6 * DAY, source: 'FRED' },
      { id: 'real10', name: '10-year yield after inflation', about: 'from inflation-protected Treasuries', unit: '%', digits: 2, old: 6 * DAY, source: 'FRED' },
      { id: 'curve', name: '10-year minus 2-year yield', about: 'below zero, short rates are the higher ones', unit: ' pts', digits: 2, old: 6 * DAY, source: 'FRED' },
    ],
  },
  {
    name: 'Dollar and markets', rows: [
      { id: 'dollar', name: 'Dollar, broad index', about: 'against 26 currencies, not the DXY of six', unit: '', digits: 1, percent: true, old: 13 * DAY, source: 'FRED, once a week' },
      { id: 'vix', name: 'VIX', about: 'expected swings of the S&P 500', unit: '', digits: 1, points: true, old: 6 * DAY, source: 'Cboe, through FRED' },
      { id: 'gold', name: 'Gold, dollars an ounce', about: 'price of the XAUUSDT contract', unit: '', digits: 0, percent: true, live: true, old: 3_600_000, source: 'Binance' },
    ],
  },
  {
    name: 'Crypto', rows: [
      { id: 'mood', name: 'Fear & Greed index', about: '0 is extreme fear, 100 extreme greed', unit: '', digits: 0, points: true, old: 2 * DAY, source: 'Alternative.me' },
      { id: 'dominance', name: 'Bitcoin dominance', about: 'its share of the whole crypto market', unit: '%', digits: 1, live: true, old: 3_600_000, source: 'Powered by CoinGecko', noHistory: true },
    ],
  },
];
export const ROWS = GROUPS.flatMap(g => g.rows);
const SPANS = { week: 7 * DAY, month: 30 * DAY, year: 365 * DAY };

/** A day is written '2026-12-30', a moment as milliseconds. */
const time = (at) => (typeof at === 'string' ? Date.parse(at) : at);
const minus = (s) => s.replace('-', '−');
const plain = (x, digits) => minus(x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));

/** Against the last figure that was there `span` ago. None when the figures don't reach back that far. */
function change(points, span, row) {
  const [at, now] = points.at(-1), from = at - span;
  if (points[0][0] > from + 3 * DAY) return null;
  const before = points.findLast(([t]) => t <= from) ?? points[0];
  const by = row.percent ? (now / before[1] - 1) * 100 : now - before[1];
  const digits = row.percent ? 1 : row.digits;
  const text = plain(Math.abs(by), digits);
  const sign = Number(by.toFixed(digits)) === 0 ? '' : by > 0 ? '+' : '−';
  return `${sign}${text}${row.percent ? '%' : row.points ? '' : ' pts'}`;
}

/** What one row shows. `figures` is the program's answer by id. */
export function rowView(row, figures, now) {
  const read = figures?.[row.of ?? row.id], low = row.low && figures?.[row.low];
  const points = (read?.points ?? []).map(([at, x]) => [time(at), x]).filter(([t, x]) => Number.isFinite(t) && Number.isFinite(x));
  const error = read?.error ?? low?.error ?? null;
  const base = { id: row.id, noHistory: row.noHistory === true, name: row.name, about: row.about, source: row.source, error, changes: { week: null, month: null, year: null } };
  if (!points.length || (row.low && !low?.points?.length)) return { ...base, state: 'none', value: '—', at: '', range: null, line: null };
  const [at, x] = points.at(-1);
  const year = points.filter(([t]) => t >= at - SPANS.year - 3 * DAY);
  const all = year.map(([, v]) => v), lowest = Math.min(...all), highest = Math.max(...all);
  return {
    ...base,
    state: now - at > row.old ? 'old' : 'ok',
    value: `${row.low ? `${plain(low.points.at(-1)[1], row.digits)} to ` : ''}${plain(x, row.digits)}${row.unit}`,
    at: row.live ? `${utc(at)} UTC` : utcDate(at),
    changes: row.noHistory ? base.changes : Object.fromEntries(Object.entries(SPANS).map(([k, span]) => [k, change(points, span, row)])),
    range: row.noHistory ? null : [plain(lowest, row.digits), plain(highest, row.digits)],
    line: row.noHistory || year.length < 2 ? null : { points: year, lowest, highest },
  };
}

export const byId = (answer) => (Array.isArray(answer?.figures) ? Object.fromEntries(answer.figures.map(f => [f.id, f])) : null);

/** The answer line. It never says what a figure means for a trade. */
export function macroAnswer({ data, error }, now) {
  if (!data) {
    return error
      ? { kind: 'error', head: 'NO MACRO DATA', detail: error }
      : { kind: 'loading', head: 'READING THE FIGURES', detail: '' };
  }
  const rows = ROWS.map(r => rowView(r, byId(data), now));
  const names = (state) => rows.filter(r => r.state === state).map(r => r.name).join(', ');
  const [missing, old] = [names('none'), names('old')];
  const failed = rows.filter(r => r.error && r.state !== 'none').map(r => r.name).join(', ');
  const wrong = [missing && `missing: ${missing}`, old && `out of date: ${old}`, error ?? (failed && `not refreshed: ${failed}`)].filter(Boolean);
  if (rows.every(r => r.state === 'none')) return { kind: 'error', head: 'NO MACRO DATA', detail: rows[0].error ?? 'no source answered' };
  return { kind: wrong.length ? 'stale' : 'ok', head: 'BACKGROUND, NOT A SIGNAL', detail: wrong.length ? wrong.join(' · ') : `All ${rows.length} figures are current` };
}

/** An SVG path through the points, with time across and the value upwards. */
export function linePath({ points, lowest, highest }, width, height, pad = 3) {
  const [from, to] = [points[0][0], points.at(-1)[0]], high = highest - lowest;
  const x = (t) => pad + (to > from ? (t - from) / (to - from) : 1) * (width - 2 * pad);
  const y = (v) => (high > 0 ? pad + (1 - (v - lowest) / high) * (height - 2 * pad) : height / 2);
  const at = points.map(([t, v]) => [x(t).toFixed(1), y(v).toFixed(1)]);
  return { path: `M${at.map(p => p.join(' ')).join('L')}`, end: at.at(-1) };
}
