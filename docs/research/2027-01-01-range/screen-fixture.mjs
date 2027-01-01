// Prices of 2023 and the test's own ranges on them, so the screen's calculation can be compared with the test's.
//   node docs/research/2027-01-01-range/screen-fixture.mjs      writes test/day-range-2023.json
import fs from 'node:fs';
import { HOUR } from '../../../lab/crypto/panel.js';
import { load, prepareAll, momentRows, hourOf } from './range.mjs';
import { HOURS_NEEDED } from '../../../src/ui/predictive/day-range.js';

const here = new URL('.', import.meta.url), { weights: W, factorFitted } = JSON.parse(fs.readFileSync(new URL('repair.json', here)));
const END = Date.UTC(2023, 10, 20, 17), LAST = Date.UTC(2023, 10, 20), DAYS = 30, COINS = ['BTCUSDT', 'SOLUSDT', 'TRBUSDT'];
const width = (r) => Math.sqrt(Math.exp(W.constant + W.day * r.logs[0] + W.week * r.logs[1] + W.month * r.logs[2]) * 24) * factorFitted;
const panel = load(), ready = prepareAll(panel), out = {};
for (const sym of COINS) {
  const c = panel.coins.find(x => x.sym === sym), to = hourOf(END) - c.first, from = to - HOURS_NEEDED, say = (x) => +x.toPrecision(9);
  out[sym] = { first: END - HOURS_NEEDED * HOUR, high: [...c.h.slice(from, to)].map(say), low: [...c.l.slice(from, to)].map(say), close: [...c.c.slice(from, to)].map(say), days: [] };
}
for (let d = DAYS; d >= 1; d--) {
  const at = LAST - d * 24 * HOUR, rows = new Map(momentRows(ready, hourOf(at), 24, { top: 1e9 }).map(r => [r.sym, r]));
  for (const sym of COINS) { const r = rows.get(sym); out[sym].days.push(r ? { at, width: width(r), up: r.later.up, down: r.later.down } : { at, width: null }); }
}
fs.writeFileSync(new URL('../../../test/day-range-2023.json', here), JSON.stringify(out) + '\n');
for (const sym of COINS) {
  const d = out[sym].days;
  console.log(sym, 'days', d.filter(x => x.width).length, 'held', d.filter(x => Math.max(x.up, x.down) <= x.width).length, 'missing hours', out[sym].close.filter(x => !(x > 0)).length);
}
