// ══════════════════════════════════════════════════════════════════
// CRYPTO ROUND 7 · THE SAME EVENT, WHEN EVERYBODY SEES IT
//
// T24  T19 for coins that are on display. Reason: people act on the 24-hour change because the
//      exchange shows a list of the day's largest gainers and losers. A coin far down that list
//      has no audience, so its shown change may jump without anybody caring.
//
// Event      as in rollout.js: an hour of at least 10%, the largest in its direction, turns 24 hours old.
//            At that moment the coin is among the ten largest gainers of all contracts (after a rise) or
//            the ten largest losers (after a fall), by its change over 24 hours.
// Universe   $24 million in the last 24 hours, 30 days old, dead coins included. The list itself counts
//            every contract with a full day of prices.
// Trade      against the big hour, from the first price of the hour to the first price of the next.
//            T19 lost only 2 to 4 bp when it traded two or more minutes late.
// Cost       market orders: 8 bp a side above $100 million a day, otherwise 12. Funding included.
//
// Where it comes from: the condition was found on the first period, after T19 had passed there and
// failed the second. Ten groups were looked at once. So the first period says nothing about
// this rule. Its only fair test is the second one, where the T19 average (+20 bp before costs) was
// known, but not the split between listed and other coins.
// ══════════════════════════════════════════════════════════════════

import { rulesOf } from '../core/run.js';
import { HOUR, Panel } from './panel.js';
import { eventHours, leaving } from './rollout.js';

const RULE = { size: 0.10, volume: 2.4e7 }, PLACES = 10, DAY = 24;

/** The coin's place among the day's gainers after a rise, among its losers after a fall. 1 is the largest. */
export function placeOf(changes, sym, up) {
  const mine = changes.get(sym);
  let ahead = 0;
  for (const x of changes.values()) if (up ? x > mine : x < mine) ahead++;
  return ahead + 1;
}

export const listed = () => (view) => {
  const events = leaving(view, RULE);
  if (!events.length) return [];
  const changes = new Map(view.live(DAY).map(c => [c.sym, view.move(c, DAY)]).filter(([, x]) => Number.isFinite(x)));
  return events.filter(x => changes.has(x.sym) && placeOf(changes, x.sym, x.side < 0) <= PLACES).map(({ sym, side, fee }) => ({ key: sym, side, fee }));
};

let panel = null;
const load = () => {
  const world = (panel ??= Panel.load());
  return { world, times: eventHours(world, RULE.size), make: listed, outcome: (t, bet) => { const ret = world.held(bet.key, t, t + HOUR); return ret === null ? null : { ret, cost: 2 * bet.fee, end: t + HOUR }; } };
};

export const theories = [
  { id: 'T24', round: 7, title: 'One hour against a move of 10% as it leaves the 24-hour change, coins among the ten largest gainers or losers', market: 'crypto', block: 40,
    files: rulesOf(['lab/crypto/listed.js', 'lab/crypto/rollout.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js']), load },
];
