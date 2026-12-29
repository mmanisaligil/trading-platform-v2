// ══════════════════════════════════════════════════════════════════
// LAB · KNOWN RESULTS          node lab/proof.js
//
// The new account must reproduce the corrected v0.9 figures from
// docs/research/2026-12-29/MASTER-REPORT.md. It needs git-ignored inputs in
// results/lab/, so it is a command and not part of `npm test`.
// Crypto prices from 2026-09-04 on are cut off when loading.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { runAccount } from './core/account.js';
import { SEALED } from './core/sealed.js';
import { simulateTrade } from '../tools/harness/simulator.js';

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
let failed = 0;
const check = (name, got, want, tol) => {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got} (expected ${want})`);
};

// ── stocks: slot freed on the next bar, $10 margin per position ───
const BAR = 300_000, stock = read('results/lab/p2-trades.json');
for (const [id, want] of [['E1', 9.74], ['E2', 9.86], ['E3', 33.66]]) {
  const orders = stock.filter(t => t.trial === id).map(t => ({
    key: t.ticker, placed: t.entryTime, released: t.exitTime + (/CLOSE/.test(t.reason) ? 0 : BAR), filled: true, ret: t.ret, rank: t.relVol,
  }));
  check(`${id} account end`, +runAccount(orders, { start: 50, slots: 5, notional: 30, margin: 10 }).end.toFixed(2), want, 0.005);
}

// ── S1: one resting order per coin, by how long an unfilled order waits ──
const COINS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'LINK', 'AVAX', 'DOGE'].map(c => c + 'USDT');
const signals = read('results/lab/signals-all.json');
const published = read('results/' + fs.readdirSync('results').find(f => f.startsWith('s1_WF-S1_BTC'))).trades;
for (const [wait, wantN, wantR] of [[5, 1002, 0.0414], [6, 987, 0.0329]]) {
  const R = [];
  for (const coin of COINS) {
    const bars = read(`data/perp/${coin}_4h.json`).filter(b => b[6] < SEALED.crypto), at = new Map(bars.map((b, i) => [b[0], i]));
    const known = new Map(published.filter(t => t.symbol === coin).map(t => [t.openTime, t])), orders = [];
    for (const [time, atr, anchor, sl, tp1, tp2, status] of signals['S1' + coin]) {
      const i = at.get(time), t = known.get(time);
      if (status === 'reward-below-floor' || i === undefined) continue;
      const geo = { dir: 'LONG', atr, sl: t?.sl ?? sl, tp1: t?.tp1 ?? tp1, tp2: t?.tp2 ?? tp2, zone: { anchor: t?.entry ?? anchor } };
      const r = simulateTrade(bars, i, geo, { entryMode: 'limit' }), e = geo.zone.anchor;
      if (!r || !(e < +bars[i + 1][1] && e > geo.sl && e - geo.sl >= 0.3 * atr)) continue;     // the exchange or the risk rule refuses it
      if (r.expired && r.reason !== 'no-fill') continue;
      // Bar index as time. A slot is free for the signal of a later bar, not of the exit bar itself.
      orders.push({ key: coin, placed: i, released: (r.expired ? i + wait : r.exitIdx) + 0.5, filled: !r.expired, ret: r.R });
    }
    R.push(...runAccount(orders, { start: 0, slots: 1, notional: 1, margin: -Infinity }).trades.map(o => o.ret));
  }
  check(`S1 trades, unfilled orders wait ${wait} bars`, R.length, wantN, 0);
  check(`S1 mean R, unfilled orders wait ${wait} bars`, +mean(R).toFixed(4), wantR, 0.00005);
}
process.exit(failed ? 1 : 0);
