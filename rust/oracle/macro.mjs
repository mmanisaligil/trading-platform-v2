// ══════════════════════════════════════════════════════════════════
// ORACLE · MACRO DATA AND US SESSIONS        node rust/oracle/macro.mjs [--check]
//
// New York's clock on every date from 1960 to 2030, trading days and their states, and every macro series with
// the moment each value became known. Nothing from 2025 on is saved: market.mjs cuts the macro files, the lab
// cuts the sessions, and the rows the lab leaves uncut (Fed days, a stand-in yield) are cut here.
// ══════════════════════════════════════════════════════════════════

import './market.mjs';
import { URL } from 'node:url';
import { macroRows, releases } from '../../lab/macro/data.js';
import { sessions, usCalendar } from '../../lab/macro/sessions.js';
import { normalizeCalendar, nyOffsetMinutes, rthDayAt, sessionAt } from '../../src/markets/us-session.js';
import { NODE, bits, hash, save, sources } from './compare.mjs';

const DAY = 864e5, SEAL = '2025-01-01', iso = (t) => new Date(t).toISOString().slice(0, 10), lines = (rows) => ({ count: rows.length, hash: hash(rows.join('\n')) });

// ── the session model, on made-up rows of Alpaca's calendar ──

const changes = [];
let dates = 0;
for (let t = Date.UTC(1960, 0, 1), last = null; t < Date.UTC(2031, 0, 1); t += DAY, dates++) {
  const offset = nyOffsetMinutes(iso(t));
  if (offset !== last) changes.push([iso(t), offset]);
  last = offset;
}
const day = (date, close = '16:00', session = {}) => ({ date, open: '09:30', close, ...session });
const rows = [
  day('2024-03-11'), day('2024-03-08', '16:00', { session_open: '0400', session_close: '2000' }), day('2024-11-01'), day('2024-11-04'),
  day('2024-11-27'), day('2024-11-29', '13:00', { session_open: '0400', session_close: '1700' }), day('2024-12-02'),
];
const model = normalizeCalendar(rows), at = (t) => { const s = sessionAt(t, model); return [t, s.state, s.day?.date ?? '-', s.nextOpen ?? '-', s.nextClose ?? '-', rthDayAt(t, model)?.date ?? '-'].join(' '); };
const moments = [];
for (const d of model) for (const t of [d.preOpen, d.open, d.close, d.postClose]) moments.push(t - 1, t);
for (let t = model[0].preOpen - DAY; t < model.at(-1).postClose + DAY; t += 41 * 60_000) moments.push(t);
save(new URL('../crates/us-session/tests/node.json', import.meta.url), {
  node: NODE, sources: sources(['src/markets/us-session.js']), dates, changes: JSON.stringify(changes),
  rows: JSON.stringify(rows), days: JSON.stringify(model), states: lines(moments.map(at)),
});

// ── the real data ──

const series = {};
for (const id of ['BAA10Y', 'DFII10', 'DGS10', 'DGS2', 'DGS3MO', 'DTB3', 'DTWEXBGS', 'NASDAQCOM', 'T10YIE', 'VIXCLS']) {
  const kept = macroRows(id).filter(r => r.date < SEAL);
  series[id] = { last: kept.at(-1).date, ...lines(kept.map(r => `${r.known} ${r.date} ${bits(r.v)}`)) };
}
const before = releases().filter(r => r.date < SEAL), calendar = usCalendar(), traded = {};
for (const ticker of ['SPY', 'QQQ', 'NOSUCHTICKER']) {
  const all = sessions(ticker);
  traded[ticker] = { last: all.at(-1)?.date ?? null, ...lines(all.map(s => [s.known, s.date, s.open, s.close, s.early, ...[s.o, s.c, s.volume, s.dollars, ...s.px].map(bits)].join(' '))) };
}
save(new URL('../crates/macro-data/tests/node.json', import.meta.url), {
  node: NODE, sources: sources(['lab/macro/data.js', 'lab/macro/fomc.js', 'lab/macro/sessions.js', 'src/markets/us-session.js', 'tools/lib/equity-rth.js']),
  series, releases: { last: before.at(-1).date, ...lines(before.map(r => `${r.kind} ${r.date} ${r.at} ${r.known}`)) },
  calendar: { last: calendar.at(-1).date, ...lines(calendar.map(d => [d.date, d.preOpen, d.open, d.close, d.postClose, d.earlyClose].join(' '))) }, sessions: traded,
});
