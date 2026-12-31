// ══════════════════════════════════════════════════════════════════
// ORACLE · THE OLD TRADE SIMULATOR     node rust/oracle/outcomes.mjs [--check]
//
// Runs tools/harness/simulator.js without costs on one made-up path of prices and saves what it says, for the Rust part `outcomes`.
// The path has no gaps and no price that only touches an order, so both have to agree there. `faults` holds small cases in which the old
// one is wrong; the Rust tests ask for the right answer beside its wrong one.
//
// The answers lie in tests/old/, because the comparison files directly in tests/ are counted in checks/tests/oracle.rs.
// ══════════════════════════════════════════════════════════════════

import { URL } from 'node:url';
import { simulateTrade } from '../../tools/harness/simulator.js';
import { NODE, save, say, sources } from './compare.mjs';

const FREE = { takerFeePct: 0, makerFeePct: 0, slippagePct: 0, minRiskAtr: 0 }, BARS = 3000, SPAN = 24, WAIT = 5;
let seed = 20261231;
const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const cents = (x) => Math.round(x * 100) / 100, half = (x) => Math.floor(x * 100) / 100 + 0.005;     // half a cent: never only touched

const rows = [];
for (let i = 0, price = 100; i < BARS; i++) {
  const o = price, steps = Array.from({ length: 6 }, () => cents((price += (rand() - 0.5) * 1.2 + (100 - price) * 0.01)));
  price = steps.at(-1);
  rows.push([o, Math.max(o, ...steps), Math.min(o, ...steps), price]);
}
const klines = rows.map((r, i) => [i, ...r]);
const answer = (x) => (x === null ? 'none' : x.expired ? x.reason : [x.reason, x.entryIdx, x.exitIdx, x.entry, x.exit].join(' '));

const cases = [];
for (let i = 1; i < BARS - 40; i += 4) {
  const dir = rand() < 0.5 ? 'LONG' : 'SHORT', s = dir === 'LONG' ? 1 : -1, close = rows[i][3];
  const sl = half(close - s * (0.8 + 2 * rand())), tp2 = half(close + s * (0.6 + 4 * rand())), limit = half(close - s * 0.6 * rand());
  const geo = { dir, sl, tp1: null, tp2 };
  // The old one looks at one bar more than asked, in the wait and in the time held, so it is asked for one less.
  cases.push(['market', i, dir, sl, tp2, 0, answer(simulateTrade(klines, i, geo, { ...FREE, timeoutBars: SPAN - 1 }))].join(' | '));
  cases.push(['limit', i, dir, sl, tp2, limit, answer(simulateTrade(klines, i, { ...geo, zone: { anchor: limit } }, { ...FREE, entryMode: 'limit', entryWaitBars: WAIT - 1, timeoutBars: SPAN }))].join(' | '));
}

const quiet = (n) => Array.from({ length: n }, () => [100, 100.5, 99.5, 100]);
const old = (bars, geo, opts) => answer(simulateTrade(bars.map((r, i) => [i, ...r]), 0, { dir: 'LONG', sl: 90, tp1: null, tp2: 110, ...geo }, { ...FREE, ...opts }));
const faults = {
  'waits six bars when five are asked for': old([...quiet(6), [100, 100.5, 97, 100], ...quiet(9)], { zone: { anchor: 98 } }, { entryMode: 'limit', entryWaitBars: 5, timeoutBars: 3 }),
  'credits a target reached before the entry': old([...quiet(1), [100, 111, 97, 98], ...quiet(9)], { zone: { anchor: 98 } }, { entryMode: 'limit', entryWaitBars: 5, timeoutBars: 3 }),
  'fills at a touch': old([...quiet(1), [100, 100.5, 98, 100], ...quiet(9)], { zone: { anchor: 98 } }, { entryMode: 'limit', entryWaitBars: 5, timeoutBars: 3 }),
  'takes the target at a touch': old([...quiet(2), [100, 110, 99, 100], ...quiet(9)], {}, { timeoutBars: 5 }),
  'leaves at the stop although the price opened far below it': old([...quiet(2), [80, 81, 79, 80], ...quiet(9)], {}, { timeoutBars: 5 }),
  'holds one bar longer than asked': old([...quiet(12)], {}, { timeoutBars: 5 }),
  'enters beyond the target': old([...quiet(1), [112, 113, 111, 112], ...quiet(9)], {}, { timeoutBars: 5 }),
};

say(`${cases.length} trades`);
save(new URL('../crates/outcomes/tests/old/simulator.json', import.meta.url), {
  node: NODE, sources: sources(['tools/harness/simulator.js', 'src/config/costs.js']), span: SPAN, wait: WAIT, bars: rows.map(r => r.join(' ')), cases, faults,
});
