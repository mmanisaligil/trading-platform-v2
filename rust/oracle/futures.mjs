// ══════════════════════════════════════════════════════════════════
// ORACLE · OTHER FUTURES       node rust/oracle/futures.mjs [--check]
//
// The leak check multiplies every number after a cut by a random factor. Saved is a fingerprint of the two big price
// tables after that, for two cuts in a row, so that Rust's leak check compares with the same other futures. Nothing
// is computed from the changed prices.
// ══════════════════════════════════════════════════════════════════

import './market.mjs';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { scramble } from '../../lab/core/clock.js';
import { Panel } from '../../lab/crypto/panel.js';
import { theories } from '../../lab/stocks/weekly.js';
import { seeded } from '../../tools/lib/significance.js';
import { NODE, hash, save, say, sources } from './compare.mjs';

/** The second cut is exactly at the close of a session, which counts as known. */
const CUTS = [Date.UTC(2020, 5, 3, 12), Date.UTC(2021, 8, 1, 20)], bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const coins = (w) => hash(Buffer.concat(w.coins.flatMap(c => [c.o, c.l, c.c, c.qv, c.trades, c.bill].map(bytes))));
const stocks = (w) => hash(Buffer.concat([Buffer.from(w.names.map(n => n.sym).join('\n')), ...w.names.flatMap(n => [n.o, n.h, n.l, n.c, n.v, n.dv].map(bytes))]));

for (const [crate, load, print, files] of [
  ['lab-crypto', () => Panel.load(), coins, ['lab/crypto/panel.js', 'lab/crypto/not-coins.js']],
  ['lab-stocks', () => theories.find(t => t.id === 'T14').load().world, stocks, ['lab/stocks/panel.js', 'lab/stocks/not-stocks.js', 'lab/macro/sessions.js']],
]) {
  const world = load(), change = scramble(seeded(17)), futures = CUTS.map(cut => ({ cut, hash: print(world.withFutureChanged(cut, change)) }));
  say(`${crate}: ${futures.map(f => f.hash).join(' ')}`);
  save(new URL(`../crates/${crate}/tests/futures.json`, import.meta.url), { node: NODE, sources: sources(['lab/core/clock.js', ...files]), futures });
}
