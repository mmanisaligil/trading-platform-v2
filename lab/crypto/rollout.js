// ══════════════════════════════════════════════════════════════════
// CRYPTO ROUND 6 · WHEN A BIG HOUR LEAVES THE 24-HOUR CHANGE
//
// Every exchange screen ranks coins by their change over 24 hours. When an hour with a huge
// rise is a full day old, it drops out of that number, and the shown gain shrinks although
// nobody has traded. Reason: people who follow the screen then sell. After a huge fall, the
// other way round. The moment is known a day ahead.
//
// Event      at hour t: the hour that began 24 hours ago moved the price by at least a set size, and
//            was the largest move in its direction among the last 24 hours. Short after a rise,
//            long after a fall, from t to t + 1 hour.
// Universe   every coin contract that traded then, dead ones included, 30 days old.
// Prices     the first trade of hour t and of hour t + 1, funding included. That is kinder than
//            life: the decision needs the close of the hour before. So a fail is final. A pass
//            counts only if it also holds (a) with entry and exit two minutes later on
//            one-minute prices, and (b) against the same rule at ages of 22, 23, 25 and 26 hours.
// Cost       market orders: 8 bp a side above $100 million in the last 24 hours, otherwise 12.
// Judge      coins in the same hour are one observation; blocks of two weeks or longer.
//
// T19  The published rule, unchanged: a move of at least 10%, $240 million in the last 24 hours.
//      Its authors chose these numbers on 2022–2026, so our second period is not untouched.
// T20  Ridge regression on 19 facts, from 5% and $24 million on. Refitted each month on all earlier
//      events, first after 500. It trades when the expected gain is at least 4 bp more than
//      the cost, at most the five best coins an hour. Nothing was tuned.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { fitRidge } from '../core/gbt.js';
import { Panel, HOUR } from './panel.js';

const AGE = 30 * 24, DAY = 24, SMALL = 0.05, MARGIN = 0.0004, FIRST_FIT = 500, MOST = 5;
const FIXED = { size: 0.10, volume: 2.4e8 }, WIDE = { size: SMALL, volume: 2.4e7 };

let panel = null;
const thePanel = () => (panel ??= Panel.load());

/** Return of the hour that ended `ago` hours back. */
const hourly = (view, c, ago) => view.move(c, 1, ago);

/** Coins whose large hour is leaving the window now: side −1 after a rise, +1 after a fall. */
export function leaving(view, { size, volume }) {
  const out = [];
  for (const c of view.live(AGE)) {
    const r = hourly(view, c, DAY - 1);
    if (!(Math.abs(r) >= size)) continue;
    const day = view.sum(c, 'qv', DAY), side = r > 0 ? -1 : 1;
    if (!(day >= volume)) continue;
    let next = -Infinity;                                  // the second largest move in the same direction
    for (let j = 0; j < DAY - 1; j++) { const x = -side * hourly(view, c, j); if (x > next) next = x; }
    if (!(Math.abs(r) > next)) continue;
    out.push({ c, sym: c.sym, side, size: Math.abs(r), next, day, fee: day >= 1e8 ? 0.0008 : 0.0012 });
  }
  return out;
}

export const FACTS = [
  'direction', 'size of the leaving hour', 'its part above 10%', 'direction × size', 'its lead over the next largest', 'last hour', 'last 4 hours', 'the 23 hours that stay',
  'Bitcoin’s last hour', 'spread of the 23 hours', 'buyers’ share, last hour', 'buyers’ share, last 4 hours', 'buyers’ share in the leaving hour', 'volume of the day',
  'last hour’s volume ÷ average', 'premium, last hour', 'premium, last hour less last 4', 'funding of the last day', 'the same when a settlement falls on the exit',
];

export function factsOf(view, x) {
  const { c, side: s, size: a } = x, share = (h, ago = 0) => s * (2 * view.sum(c, 'tb', h, ago) / view.sum(c, 'qv', h, ago) - 1), or0 = (v) => (Number.isFinite(v) ? v : 0);
  let wild = 0;
  for (let j = 0; j < DAY - 1; j++) wild += hourly(view, c, j) ** 2 || 0;
  const btc = view.panel.byName.get('BTCUSDT'), prem = view.premium(c, 1), paid = s * view.funding(c, DAY), settles = (new Date(view.now).getUTCHours() + 1) % 8 === 0;
  return [
    s, a, Math.max(0, a - 0.1), s * a, a - x.next, s * view.move(c, 1), s * view.move(c, 4), s * view.move(c, DAY - 1),
    btc ? or0(s * view.move(btc, 1)) : 0, Math.sqrt(wild), or0(share(1)), or0(share(4)), or0(share(1, DAY - 1)), Math.log(x.day),
    Math.log(Math.max(1e-3, (DAY * view.sum(c, 'qv', 1)) / x.day)), or0(s * prem), or0(s * (prem - view.premium(c, 4))), paid, settles ? paid : 0,
  ];
}

/** Ridge on inputs measured in training spreads, cut at ±5. rows: [[facts], …] */
export function fitCut(rows, y) {
  const cols = FACTS.map((_, j) => rows.map(r => r[j])), scale = cols.map(v => {
    const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
    return (x) => (sd > 0 ? Math.max(-5, Math.min(5, (x - m) / sd)) : 0);
  });
  const predict = fitRidge(cols.map((v, j) => v.map(scale[j])), y, { shrink: 0.1 });
  return (f) => predict(f.map((x, j) => scale[j](x)));
}

const fixed = () => (view) => leaving(view, FIXED).map(({ sym, side, fee }) => ({ key: sym, side, fee }));

const model = (world) => {
  const times = eventHours(world, SMALL), seen = new Map(), fits = new Map();
  const at = (t) => {
    if (!seen.has(t)) { const view = world.at(t); seen.set(t, leaving(view, WIDE).map(x => ({ sym: x.sym, side: x.side, fee: x.fee, f: factsOf(view, x) })).filter(x => x.f.every(Number.isFinite))); }
    return seen.get(t);
  };
  const fitFor = (now) => {
    const d = new Date(now), month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    if (!fits.has(month)) {
      const X = [], y = [];
      for (const t of times) {
        if (t + HOUR > month) break;
        for (const x of at(t)) { const r = world.held(x.sym, t, t + HOUR); if (r !== null) { X.push(x.f); y.push(x.side * r); } }
      }
      fits.set(month, y.length >= FIRST_FIT ? fitCut(X, y) : null);
    }
    return fits.get(month);
  };
  return (view) => {
    const m = fitFor(view.now);
    if (!m) return [];
    return at(view.now).map(x => ({ ...x, more: m(x.f) - 2 * x.fee - MARGIN })).filter(x => x.more > 0)
      .sort((a, b) => b.more - a.more || (a.sym < b.sym ? -1 : 1)).slice(0, MOST).map(({ sym, side, fee }) => ({ key: sym, side, fee }));
  };
};

/** Hours at which some coin's hour of at least `size` is a day old. Only a shortlist: the rule itself decides from the view. */
export function eventHours(world, size) {
  const hours = new Set();
  for (const c of world.coins) for (let i = AGE - DAY; i + DAY < c.n; i++) if (Math.abs(c.c[i] / c.c[i - 1] - 1) >= size * 0.99) hours.add(c.first + i + DAY);
  const zero = world.until - Math.max(...world.coins.map(c => c.first + c.n)) * HOUR;
  return [...hours].map(h => zero + h * HOUR).filter(t => t + HOUR < world.until && t < world.sealedFrom).sort((a, b) => a - b);
}

const load = (make, size) => () => {
  const world = thePanel();
  return { world, times: eventHours(world, size), make, outcome: (t, bet) => { const ret = world.held(bet.key, t, t + HOUR); return ret === null ? null : { ret, cost: 2 * bet.fee, end: t + HOUR }; } };
};

const base = { round: 6, market: 'crypto', files: rulesOf(['lab/crypto/rollout.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js']) };
export const theories = [
  { ...base, id: 'T19', title: 'One hour against a move of 10% as it leaves the 24-hour change, busy coins', block: 40, load: load(fixed, FIXED.size) },
  { ...base, id: 'T20', title: 'The same from 5% on, a ridge model picks events that should earn more than the cost', block: 120, load: load(model, SMALL) },
];
