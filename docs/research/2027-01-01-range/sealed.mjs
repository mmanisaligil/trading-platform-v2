// The repair of the 24-hour range on 2026-09-04 to 2026-12-31. See PLAN-CALM-COINS.md. From the repository's folder:
//   node docs/research/2027-01-01-range/sealed.mjs old      proves the reader and the program on old prices; opens nothing
//   node docs/research/2027-01-01-range/sealed.mjs counts   days, coins, names, holes of the new months; no move, no range
//   node docs/research/2027-01-01-range/sealed.mjs open     the one look; writes result-sealed.json
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { Panel, HOUR } from '../../../lab/crypto/panel.js';
import { NOT_COINS } from '../../../lab/crypto/not-coins.js';
import { load, prepareAll, momentRows, table, score, byDay, average, interval, quantile, hourOf, AGE, LEVEL, SHUT } from './range.mjs';

const mode = process.argv[2], here = new URL('.', import.meta.url), file = new URL('result-sealed.json', here), NEW = 'data/sealed-2026-09', HEADS = ['BTCUSDT', 'ETHUSDT'];
const FROM = Date.UTC(2026, 8, 4), END = Date.UTC(2027, 0, 1), FIELDS = ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb'], pc = (x) => (100 * x).toFixed(1);
if (!['old', 'counts', 'open'].includes(mode)) throw new Error('old, counts or open');
if (mode === 'open' && fs.existsSync(file)) throw new Error('already opened once; the result is in result-sealed.json');
const sha = (name) => createHash('sha256').update(fs.readFileSync(new URL(name, here))).digest('hex'), repair = JSON.parse(fs.readFileSync(new URL('repair.json', here)));

// ── Reader: the saved prices plus the new folder, cut like lab/crypto/panel.js does it (that one stops at 2026-09-04 and stays as it is).
const bin = (p) => { const b = fs.readFileSync(p); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
function read(sym, until) {
  const rows = new Map();
  for (const p of [`data/vision/1h/${sym}.bin`, `${NEW}/${sym}.bin`]) if (fs.existsSync(p)) { const a = bin(p); for (let i = 0; i < a.length; i += 8) if (a[i] + HOUR <= until && !rows.has(a[i])) rows.set(a[i], a.subarray(i, i + 8)); }
  if (!rows.size) return [];
  const times = [...rows.keys()].sort((a, b) => a - b), first = hourOf(times[0]), n = hourOf(times.at(-1)) - first + 1, c = Object.fromEntries(FIELDS.map(f => [f, new Float32Array(n).fill(NaN)]));
  for (const [t, r] of rows) FIELDS.forEach((f, j) => { c[f][hourOf(t) - first] = r[1 + j]; });
  let end = n; while (end > 0 && !(c.trades[end - 1] > 0)) end--;
  for (let i = 0; i < end;) { let j = i; while (j < end && !(c.trades[j] > 0)) j++; if (j - i >= 24) for (const f of FIELDS) c[f].fill(NaN, i, j); i = Math.max(j, i + 1); }
  const cuts = [0];
  for (let i = 1, last = -1; i < end; i++) { if (!(c.c[i] > 0)) continue; if (last >= 0 && i - last > 6 && Math.abs(Math.log(c.o[i] / c.c[last])) > 0.5) cuts.push(i); last = i; }
  return cuts.map((from, k) => {
    const to = cuts[k + 1] ?? end, m = to - from, part = { sym: k ? `${sym}#${k + 1}` : sym, first: first + from, n: m, paid: new Float64Array(m + 1), funded: new Int32Array(m + 1).fill(-1), prem: new Float32Array(m).fill(NaN) };
    for (const f of FIELDS) part[f] = c[f].slice(from, to);
    return part;
  });
}
const names = fs.readdirSync('data/vision/1h').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).filter(s => !NOT_COINS.has(s));
const readAll = (until) => new Panel(names.flatMap(s => read(s, until)));

// ── The two ranges, with the numbers of repair.json.
const W = repair.weights, plain = (r) => r.sigma * repair.factorPlain;
const fitted = (r) => Math.sqrt(Math.exp(W.constant + W.day * r.logs[0] + W.week * r.logs[1] + W.month * r.logs[2]) * 24) * repair.factorFitted;
function rowsFrom(panel, from, to, start = 0) {
  const ready = prepareAll(start ? { coins: panel.coins.map(c => ({ ...c, first: c.first - start })) } : panel), out = [];
  for (let H = Math.ceil((hourOf(from) - start) / 24) * 24; H + start + 24 <= hourOf(to); H += 24) for (const r of momentRows(ready, H, 24)) if (r.later.path >= 0) out.push({ ...r, H, width: { plain: plain(r), fitted: fitted(r) } });
  return out;
}

const pinball = (y, q) => (y > q ? LEVEL * (y - q) : (1 - LEVEL) * (q - y)), ALL = { all: () => true, calm: (r) => r.group === 'calm', wild: (r) => r.group === 'wild', heads: (r) => HEADS.includes(r.sym), btc: (r) => r.sym === HEADS[0], eth: (r) => r.sym === HEADS[1] };
/** Shares that held, by group. Calm and wild: the ten calmest and the ten wildest coins of each day by the plain volatility now. */
function shares(rows) {
  for (const a of Map.groupBy(rows, r => r.H).values()) { a.sort((x, y) => x.sigma - y.sigma); const k = Math.round(a.length / 5); a.forEach((r, i) => { r.group = i < k ? 'calm' : i >= a.length - k ? 'wild' : 'middle'; }); }
  const out = {};
  for (const m of ['plain', 'fitted']) {
    const hit = (r) => (r.later.path <= r.width[m] ? 1 : 0), days = Object.fromEntries(Object.entries(ALL).map(([g, pick]) => [g, byDay(rows.filter(pick), hit)]));
    out[m] = Object.fromEntries(Object.entries(days).map(([g, d]) => [g, average(d)]));
    const gap = new Map([...days.wild].map(([d, x]) => [d, x - days.calm.get(d)]));
    Object.assign(out[m], { gap: average(gap), error: Object.fromEntries([['all', days.all], ['calm', days.calm], ['wild', days.wild], ['heads', days.heads], ['gap', gap]].map(([g, d]) => [g, interval(d)])), loss: average(byDay(rows, r => pinball(r.later.path, r.width[m]) / r.month)) });
  }
  return out;
}
const say = (name, v) => console.log(name.padEnd(8), ['all', 'calm', 'wild', 'heads', 'btc', 'eth'].map(g => `${g} ${pc(v[g])}`).join('  '), ` gap ${pc(v.gap)} ${v.error.gap ? `[${pc(v.error.gap.low)}, ${pc(v.error.gap.high)}]` : ''} loss ${v.loss.toFixed(5)}`);

if (mode === 'old') {
  const mine = readAll(FROM), theirs = load(), sameArray = (a, b) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  // August 2026 comes from both folders: the new download must equal the saved prices to the digit.
  let august = 0, months = 0;
  if (fs.existsSync(NEW)) for (const f of fs.readdirSync(NEW).filter(x => x.endsWith('.bin'))) {
    const a = bin(`${NEW}/${f}`), b = bin(`data/vision/1h/${f}`), at = new Map(); for (let i = 0; i < b.length; i += 8) at.set(b[i], i);
    months++; for (let i = 0; i < a.length; i += 8) if (a[i] < Date.UTC(2026, 8, 1)) { const j = at.get(a[i]); if (j === undefined) continue; for (let k = 0; k < 8; k++) assert.equal(a[i + k], b[j + k], f); august++; }
  }
  const until = hourOf(Date.UTC(2026, 8, 1)), byName = new Map(mine.coins.map(c => [c.sym, c]));
  let same = 0;
  for (const c of theirs.coins) { const m = byName.get(c.sym); assert.ok(m, c.sym); assert.equal(m.first, c.first, c.sym); const n = Math.min(c.n, until - c.first); for (const f of ['h', 'l', 'c', 'qv']) assert.ok(sameArray(m[f].subarray(0, n), c[f].subarray(0, n)), `${c.sym} ${f}`); same++; }
  console.log(`reader: ${same} coins equal to lab/crypto/panel.js up to August 2026; ${august} hours of August equal in ${months} downloaded files`);
  const old = JSON.parse(fs.readFileSync(new URL('result-24h.json', here))), { rows } = score(table(prepareAll(mine), 24, Date.UTC(2020, 0, 1), SHUT), 24, [2021, 2022, 2023]);
  const s = shares(rows.map(r => ({ ...r, width: { plain: r.range.path.plain, fitted: r.range.path.fitted } })));
  for (const m of ['plain', 'fitted']) { say(m, s[m]); assert.equal(s[m].all, old.judged[`path ${m}`].held); assert.equal(s[m].btc, old.judged[`path ${m}`].btc); assert.equal(s[m].eth, old.judged[`path ${m}`].eth); }
  assert.equal(`${pc(s.plain.gap)} ${pc(s.fitted.gap)}`, '5.1 2.0', 'the gaps of the plan');
  // The very code and numbers that `open` uses, on the days they were learned on: there both ranges hold 80% by construction. A wrong weight or factor fails this.
  const learnt = rowsFrom(mine, Date.UTC(2020, 0, 1), Date.UTC(2026, 8, 1));
  assert.equal(learnt.length, repair.rows);
  for (const m of ['plain', 'fitted']) { let on = 0, all = 0; const size = Map.groupBy(learnt, r => r.H); for (const a of size.values()) for (const r of a) { all += 1 / a.length; if (r.later.path <= r.width[m]) on += 1 / a.length; } assert.ok(Math.abs(on / all - LEVEL) < 2e-4, `${m} ${on / all}`); }
  console.log(`repair.json: ${learnt.length} rows as learned, both ranges 80.0% on them`);
  console.log('The old numbers exactly. Nothing after August 2026 was scored.');
} else {
  const panel = readAll(END);
  if (mode === 'counts') {
    const times = new Map(), few = []; let days = 0, holes = 0, hours = 0;
    for (let H = hourOf(FROM); H + 24 <= hourOf(END); H += 24) {
      days++;
      const live = panel.coins.filter(c => { const i = H - c.first; return i >= AGE && i < c.n && c.c[i - 1] > 0; }).map(c => { const i = H - c.first; return [c, c.total.qv[i] - c.total.qv[i - 720]]; }).sort((x, y) => y[1] - x[1]).slice(0, 50);
      if (live.length < 50) few.push(H);
      for (const [c] of live) { times.set(c.sym, (times.get(c.sym) ?? 0) + 1); const i = H - c.first; for (let k = i; k < i + 24; k++) { hours++; if (!(k < c.n && c.c[k] > 0)) holes++; } }
    }
    console.log(`${days} days, ${few.length} with fewer than 50 coins, ${times.size} coins, ${holes} of ${hours} hours without a price`);
    console.log([...times].sort((x, y) => y[1] - x[1]).map(([s, n]) => `${s.replace('USDT', '')} ${n}`).join(', '));
    console.log('end before 31 December:', panel.coins.filter(c => times.has(c.sym) && c.first + c.n < hourOf(END)).map(c => `${c.sym} ${new Date(Date.UTC(2019, 8, 1) + (c.first + c.n - 1) * HOUR).toISOString().slice(0, 13)}`).join(', ') || 'none');
    // A coin whose download is missing would drop out unseen: who was among the busiest 100 in the last days of August and has no price in September or later?
    const aug = hourOf(Date.UTC(2026, 8, 1)), busy = panel.coins.filter(c => { const i = aug - c.first; return i >= 720 && i <= c.n; }).map(c => { const i = aug - c.first; return [c, c.total.qv[i] - c.total.qv[i - 168]]; }).sort((x, y) => y[1] - x[1]).slice(0, 100);
    console.log('busiest 100 of late August without a later price:', busy.filter(([c]) => c.first + c.n <= hourOf(FROM)).map(([c]) => c.sym).join(', ') || 'none', '| files:', fs.readdirSync(NEW).filter(f => f.endsWith('.bin')).length);
    // A changed future changes no forecast, at three moments of the new months. Only "same" is printed.
    let u = 99; const known = (r) => JSON.stringify({ ...r, later: null }), ready = prepareAll(panel); let n = 0;
    for (const cut of [Date.UTC(2026, 9, 1), Date.UTC(2026, 10, 1), Date.UTC(2026, 11, 1)]) { const other = prepareAll(panel.withFutureChanged(cut, { factor: () => { u = (u * 16807) % 2147483647; return 0.5 + u / 2147483647; } })), a = momentRows(ready, hourOf(cut), 24), b = momentRows(other, hourOf(cut), 24); assert.deepEqual(a.map(known), b.map(known)); n += a.length; }
    console.log(`changed future: ${n} forecasts the same`);
  } else {
    const rows = rowsFrom(panel, FROM, END), s = shares(rows), f = s.fitted, within = (x, a, b) => x >= a && x <= b;
    const rules = [Math.abs(f.gap) <= 0.035, within(f.all, 0.75, 0.85) && within(f.calm, 0.75, 0.85), Math.abs(f.gap) < Math.abs(s.plain.gap)], month = (r) => new Date(Date.UTC(2019, 8, 1) + r.H * HOUR).toISOString().slice(0, 7);
    const width = (sub, m) => [0.1, 0.5, 0.9].map(p => pc(quantile(sub.map(r => r.width[m]), p)));
    const out = { plan: sha('PLAN-CALM-COINS.md'), repair: sha('repair.json'), forecasts: rows.length, days: new Set(rows.map(r => r.H)).size, coins: new Set(rows.map(r => r.sym)).size, stoppedInside: rows.filter(r => r.later.cut).length, rules, pass: rules.every(Boolean), shares: s, shown: { months: {}, starts: {}, width: {}, days: {} } };
    fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
    for (const [q, a] of Map.groupBy(rows, month)) { const v = shares(a); out.shown.months[q] = { plain: [v.plain.all, v.plain.gap], fitted: [v.fitted.all, v.fitted.gap] }; }
    for (const start of [0, 4, 8, 12, 16, 20]) { const v = shares(rowsFrom(panel, FROM, END, start)); out.shown.starts[start] = Object.fromEntries(['plain', 'fitted'].map(m => [m, { all: v[m].all, calm: v[m].calm, wild: v[m].wild, gap: v[m].gap, btc: v[m].btc, eth: v[m].eth }])); }
    for (const m of ['plain', 'fitted']) out.shown.width[m] = { all: width(rows, m), btc: width(rows.filter(ALL.btc), m), eth: width(rows.filter(ALL.eth), m) };
    const bad = [...byDay(rows, r => (r.later.path > r.width.fitted ? 1 : 0)).values()]; out.shown.days = { mostBroke: bad.filter(x => x > 0.5).length, threeQuartersBroke: bad.filter(x => x > 0.75).length, of: bad.length };
    fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
    console.log(`PLAN ${out.plan}\n${out.forecasts} forecasts, ${out.days} days, ${out.coins} coins, ${out.stoppedInside} stopped inside`);
    for (const m of ['plain', 'fitted']) { say(m, s[m]); console.log('        ', Object.entries(s[m].error).map(([g, e]) => `${g} ${e ? `[${pc(e.low)}, ${pc(e.high)}]` : '-'}`).join('  ')); }
    console.log(`RULES ${rules.map(x => (x ? 'y' : 'N')).join('')}  ${out.pass ? 'PASS' : 'FAIL'}\n${JSON.stringify(out.shown)}`);
  }
}
