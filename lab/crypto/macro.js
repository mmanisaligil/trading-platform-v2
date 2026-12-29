// ══════════════════════════════════════════════════════════════════
// CRYPTO 1, 2 and 3 · STOCKS, NEWS AND RATES
//
// T4  Bitcoin and Ether follow a large US stock move with a delay. Reason: other
//     investors, other opening hours.
//     Signal: SPY's close-to-close move is at least one standard deviation of its last
//     20 sessions. Enter one hour after the US close, leave 16 hours later. SPY is
//     sealed from 2025-01-01, so the second period is 2024 only.
//
// T5  The first reaction to a Fed, inflation or jobs release goes on for 24 hours.
//     Reaction = the last price before the release → one hour after it. Enter five
//     minutes later, leave 24 hours after that. Each coin follows its own reaction.
//
// T6  Ether's trend works better when money gets easier. Mondays 00:00 UTC: when the
//     2-year yield and the broad dollar index both fell over their last 21 published
//     values, follow the sign of Ether's last 28 days for one week. The bet must make
//     money, and beat what the same trend rule earned on average in earlier weeks
//     without easing.
//
// Cost 13 bp a round trip (taker both sides plus 1.5 bp slippage each), plus real funding.
// ══════════════════════════════════════════════════════════════════

import { World } from '../core/clock.js';
import { PERIODS, SEALED } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { macroRows, releases } from '../macro/data.js';
import { sessions } from '../macro/sessions.js';
import { prices } from './data.js';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, COST = 0.0013, COINS = ['BTCUSDT', 'ETHUSDT'];

function result(p, from, to) {
  const ret = p.held(from, to);
  return ret === null ? null : { ret, cost: COST, end: to };
}

export function loadFollow() {
  const world = new World({ sealedFrom: SEALED.crypto }), of = Object.fromEntries(COINS.map(c => [c, prices(c, '1h')])), spy = sessions('SPY');
  world.add('SPY', spy.map(({ known, date, c }) => ({ known, date, c })));
  const make = () => (view) => {
    const s = view.tail('SPY', 22);
    if (s.length < 22) return [];
    const r = s.slice(1).map((x, i) => x.c / s[i].c - 1), past = r.slice(0, 20), m = past.reduce((a, b) => a + b, 0) / 20;
    const sd = Math.sqrt(past.reduce((a, b) => a + (b - m) ** 2, 0) / 19);
    return Math.abs(r[20]) < sd ? [] : COINS.map(key => ({ key, side: Math.sign(r[20]) }));
  };
  return { world, times: spy.map(s => s.close + HOUR).filter(t => t >= Date.UTC(2020, 0, 1)), make, outcome: (t, { key }) => result(of[key], t, t + 16 * HOUR) };
}

export function loadReleases() {
  const world = new World({ sealedFrom: SEALED.crypto }), of = Object.fromEntries(COINS.map(c => [c, prices(c, '5m')]));
  const events = releases().filter(e => e.at >= Date.UTC(2020, 0, 2) && e.at + 26 * HOUR < SEALED.crypto);
  for (const c of COINS) world.add(c, events.flatMap(e => [{ known: e.at, what: 'before', v: of[c].price(e.at) }, { known: e.at + HOUR, what: 'after', v: of[c].price(e.at + HOUR) }]));
  const make = () => (view) => COINS.map(key => {
    const [before, after] = view.tail(key, 2);
    return { key, side: after.known === view.now && before.what === 'before' ? Math.sign(after.v / before.v - 1) || 0 : 0 };
  });
  return { world, times: [...new Set(events.map(e => e.at + HOUR))], make, outcome: (t, { key }) => result(of[key], t + 5 * MIN, t + 5 * MIN + DAY) };
}

export function loadEasing() {
  const eth = prices('ETHUSDT', '1h'), world = new World({ sealedFrom: SEALED.crypto });
  world.add('ETH', eth.rows).add('DGS2', macroRows('DGS2')).add('USD', macroRows('DTWEXBGS'));
  const times = [];
  for (let t = Date.UTC(2020, 0, 6); t + 7 * DAY < SEALED.crypto; t += 7 * DAY) times.push(t);
  const fell = (view, name) => { const r = view.tail(name, 22); return r.length === 22 && r[21].v < r[0].v; };
  const easing = (view) => fell(view, 'DGS2') && fell(view, 'USD');
  const trend = (view) => { const e = view.tail('ETH', 28 * 24); return e.length === 28 * 24 ? Math.sign(e.at(-1).c / e[0].o - 1) || 0 : 0; };
  // The same trend rule in earlier weeks without easing: its running average, known when each week ends.
  const usual = new Map();
  let sum = 0, n = 0;
  for (const t of times) {
    usual.set(t, n ? sum / n : 0);
    const view = world.at(t), side = trend(view), x = result(eth, t, t + 7 * DAY);
    if (side && x && !easing(view)) { sum += side * x.ret; n++; }
  }
  const make = () => (view) => (easing(view) ? [{ key: 'ETHUSDT', side: trend(view) }] : []);
  const outcome = (t, { side }) => { const x = result(eth, t, t + 7 * DAY); return x && { ...x, base: side * usual.get(t) }; };
  return { world, times, make, outcome };
}

const base = { round: 1, market: 'crypto', files: rulesOf(['lab/crypto/macro.js', 'lab/crypto/data.js']) };
export const theories = [
  { ...base, id: 'T4', title: 'Bitcoin and Ether follow a large US stock move overnight', block: 5, load: loadFollow, periods: { find: PERIODS.crypto.find, confirm: [PERIODS.crypto.confirm[0], SEALED.stocks] } },
  { ...base, id: 'T5', title: 'Crypto\'s first reaction to Fed, inflation and jobs releases lasts 24 hours', block: 3, load: loadReleases },
  { ...base, id: 'T6', title: 'Weekly Ether trend is better when the 2-year yield and the dollar are falling', block: 4, load: loadEasing },
];
