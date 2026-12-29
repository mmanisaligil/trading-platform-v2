// ══════════════════════════════════════════════════════════════════
// LAB · RUNNER
//
// A theory is one object:
//   { id, round, title, market, files, block, sided, periods?, load() }
//   load() → { world, times, make, outcome, rival? }
//     world    lab/core/clock.js or a panel with the same promise, cut at the sealed date
//     times    decision moments, ascending
//     make     (world) → decide(view) → [{ key, side, … }]
//     outcome  (t, bet) → { ret, cost, end, start?, base? } | null
//                start when the position is entered, if that is later than t
//                ret   what a +1 bet returned; an exit price that is missing falls back to the last price
//                base  what a simpler rule would have expected from this bet, known at t
//     rival    another make; the theory must beat it on the same dates
//
// A round is run in two steps, so the order of the theories can't matter: first
// every locked theory on the first period, then all survivors on the second.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { futureLeaks } from './clock.js';
import { byDate, mergeOverlaps, verdict } from './judge.js';
import { PERIODS } from './sealed.js';
import { seeded } from '../../tools/lib/significance.js';

/** Every file that can change a result: the core, the macro data, the shared helpers and the theory's own files. */
export const rulesOf = (own) => [...['lab/core', 'lab/macro'].flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.js')).map(f => `${d}/${f}`)), 'tools/lib/significance.js', 'src/markets/us-session.js', ...own].sort();

export function betsIn(loaded, decide, [from, to]) {
  const bets = [];
  for (const t of loaded.times) {
    if (t < from || t >= to) continue;
    for (const bet of decide(loaded.world.at(t)) ?? []) {
      const x = bet.side ? loaded.outcome(t, bet) : null;
      if (!x || x.end > to) continue;
      const row = { t, key: bet.key, side: bet.side, ret: x.ret, cost: x.cost, start: x.start ?? t, end: x.end };
      if (x.base !== undefined) row.skill = bet.side * (x.ret - x.base);
      bets.push(row);
    }
  }
  return mergeOverlaps(bets);
}

/** The comparison uses only dates on which both rules have bets. */
function versus(bets, rivalBets) {
  const net = new Map(byDate(rivalBets).map(d => [d.t, d.net]));
  return bets.filter(b => net.has(b.t)).map(b => ({ ...b, skill: b.side * b.ret - Math.abs(b.side) * b.cost - net.get(b.t) }));
}

/** Sixty moments and three cuts spread over the first period. */
export function leakCheck(loaded, [from, to], moments = 60) {
  const inside = loaded.times.filter(t => t >= from && t < to), pick = (n) => Array.from({ length: n }, (_, i) => inside[Math.floor(((i + 0.5) * inside.length) / n)]);
  return futureLeaks({ world: loaded.world, make: loaded.make, times: pick(moments), cuts: pick(5).slice(1, 4), rand: seeded(17) });
}

export function years(bets) {
  const y = {};
  for (const d of byDate(bets)) { const e = y[new Date(d.t).getUTCFullYear()] ??= { dates: 0, netBp: 0 }; e.dates++; e.netBp += 1e4 * d.net; }
  for (const e of Object.values(y)) e.netBp = +(e.netBp / e.dates).toFixed(1);
  return y;
}

function prepare(theory) {
  const loaded = theory.load(), decide = loaded.make(loaded.world), rival = loaded.rival?.(loaded.world);
  const bets = (range) => { const b = betsIn(loaded, decide, range); return rival ? versus(b, betsIn(loaded, rival, range)) : b; };
  return { loaded, bets, period: theory.periods ?? PERIODS[theory.market] };
}
const turned = (bets, flip) => (flip === 1 ? bets : bets.map(b => ({ ...b, side: -b.side })));

/** Step 1 for one locked theory. */
export function runFind(theory, list) {
  list.check(theory.id);
  const { loaded, bets, period } = prepare(theory), leaks = leakCheck(loaded, period.find);
  if (leaks.length) throw new Error(`${theory.id}: ${leaks.length} decisions changed when only the future changed`);
  let find = bets(period.find), flip = 1;
  if (theory.sided === 2) {                                // the first period chooses the direction, once
    flip = byDate(find).reduce((s, d) => s + d.gross, 0) < 0 ? -1 : 1;
    find = turned(find, flip);
  }
  const v = verdict({ find, confirm: null }, { tests: list.tests, confirms: 1, block: theory.block, sided: theory.sided });
  const result = { flip, ...brief(v.find), years: years(find) };
  list.record(theory.id, 'find', { pass: v.find.pass, result });
  return { pass: v.find.pass, result };
}

/** Step 2 for one survivor. Call it only when every theory of the round has had step 1. */
export function runConfirm(theory, list) {
  const first = list.check(theory.id) && list.read().find(r => r.id === theory.id && r.event === 'find');
  if (!first?.pass) throw new Error(`${theory.id} did not pass the first period`);
  const waiting = list.read().filter(r => r.event === 'lock' && !list.read().some(x => x.id === r.id && x.event === 'find'));
  if (waiting.length) throw new Error(`run the first period of ${waiting.map(w => w.id).join(', ')} before any second period`);
  const { bets, period } = prepare(theory), { flip } = first.result;
  const find = turned(bets(period.find), flip), confirm = turned(bets(period.confirm), flip);
  const v = verdict({ find, confirm }, { tests: list.tests, confirms: list.confirms, block: theory.block, sided: theory.sided });
  const result = { confirm: brief(v.confirm), pooled: brief(v.pooled), years: years(confirm) };
  list.record(theory.id, 'confirm', { pass: v.pass, result });
  return { pass: v.pass, result };
}

/** Basis points and p-values, rounded for the list. */
export const brief = (s) => ({
  bets: s.bets, dates: s.dates, grossBp: +(1e4 * s.gross.mean).toFixed(2), netBp: +(1e4 * s.net.mean).toFixed(2),
  errorBp: +(1e4 * s.net.se).toFixed(2), pGross: +s.gross.p.toPrecision(3), p: +s.net.p.toPrecision(3),
  ...(s.skill ? { skillBp: +(1e4 * s.skill.mean).toFixed(2), pSkill: +s.skill.p.toPrecision(3) } : {}),
  mark: +s.mark.toPrecision(3), pass: s.pass,
});
