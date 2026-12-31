// ══════════════════════════════════════════════════════════════════
// ORACLE · KNOWN RESULTS          node rust/oracle/known.mjs [--check]
//
// lab/proof.js, with its inputs and answers saved. It needs results/lab/ in the main checkout, which is outside
// git. The crypto part needs the old simulator, so its orders are saved here and Rust only runs the account. The
// stock orders are too many to save: Rust reads the same trades and must reach the same account.
// ══════════════════════════════════════════════════════════════════

import './market.mjs';
import fs from 'node:fs';
import { URL } from 'node:url';
import { runAccount } from '../../lab/core/account.js';
import { SEALED } from '../../lab/core/sealed.js';
import { simulateTrade } from '../../tools/harness/simulator.js';
import { NODE, bits, hash, save, say, sources } from './compare.mjs';

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8')), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const curve = (a) => hash(a.curve.map(([t, x]) => `${bits(t)} ${bits(x)}`).join('\n'));

const BAR = 300_000, trades = read('results/lab/p2-trades.json'), stocks = {};
if (trades.some(t => t.exitTime >= SEALED.stocks)) throw new Error('a trade from the sealed period');
for (const [id, want] of [['E1', 9.74], ['E2', 9.86], ['E3', 33.66]]) {
  const orders = trades.filter(t => t.trial === id).map(t => ({ key: t.ticker, placed: t.entryTime, released: t.exitTime + (/CLOSE/.test(t.reason) ? 0 : BAR), filled: true, ret: t.ret, rank: t.relVol }));
  const a = runAccount(orders, { start: 50, slots: 5, notional: 30, margin: 10 });
  stocks[id] = { orders: orders.length, published: want, end: bits(a.end), counts: [a.taken, a.unfilled, a.noSlot, a.noMargin, a.busy], maxDrawdown: bits(a.maxDrawdown), curve: curve(a) };
  say(`${id} ${a.end.toFixed(2)} (published ${want})`);
}

const COINS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'LINK', 'AVAX', 'DOGE'].map(c => c + 'USDT');
const signals = read('results/lab/signals-all.json'), published = read('results/' + fs.readdirSync('results').find(f => f.startsWith('s1_WF-S1_BTC'))).trades;
/** [bar on which the order was placed, bar of the exit or null when it never filled, R] per coin. */
const orders = {};
let last = -Infinity;
for (const coin of COINS) {
  const bars = read(`data/perp/${coin}_4h.json`).filter(b => b[6] < SEALED.crypto), at = new Map(bars.map((b, i) => [b[0], i])), known = new Map(published.filter(t => t.symbol === coin).map(t => [t.openTime, t]));
  orders[coin] = [];
  last = Math.max(last, bars.at(-1)[6]);
  for (const [time, atr, anchor, sl, tp1, tp2, status] of signals['S1' + coin]) {
    const i = at.get(time), t = known.get(time);
    if (status === 'reward-below-floor' || i === undefined) continue;
    const geo = { dir: 'LONG', atr, sl: t?.sl ?? sl, tp1: t?.tp1 ?? tp1, tp2: t?.tp2 ?? tp2, zone: { anchor: t?.entry ?? anchor } };
    const r = simulateTrade(bars, i, geo, { entryMode: 'limit' }), e = geo.zone.anchor;
    if (!r || !(e < +bars[i + 1][1] && e > geo.sl && e - geo.sl >= 0.3 * atr)) continue;
    if (r.expired && r.reason !== 'no-fill') continue;
    orders[coin].push([i, r.expired ? null : r.exitIdx, r.expired ? 0 : r.R]);
  }
}
const waits = {};
for (const [wait, wantN, wantR] of [[5, 1002, 0.0414], [6, 987, 0.0329]]) {
  const R = COINS.flatMap(coin => runAccount(orders[coin].map(([placed, exit, ret]) => ({ key: coin, placed, released: (exit ?? placed + wait) + 0.5, filled: exit !== null, ret })), { start: 0, slots: 1, notional: 1, margin: -Infinity }).trades.map(o => o.ret));
  waits[wait] = { trades: R.length, publishedTrades: wantN, publishedR: wantR, mean: bits(mean(R)) };
  say(`S1, unfilled orders wait ${wait} bars: ${R.length} trades, ${mean(R).toFixed(4)} R (published ${wantN}, ${wantR})`);
}

const url = new URL('../crates/lab-core/tests/known.json', import.meta.url);
save(url, { node: NODE, sources: sources(['lab/core/account.js', 'lab/proof.js', 'src/config/costs.js', 'tools/harness/simulator.js']), last, stocks, waits, orders: Object.fromEntries(Object.entries(orders).map(([c, o]) => [c, JSON.stringify(o)])) });
