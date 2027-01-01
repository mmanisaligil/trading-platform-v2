// Where a setup's target and stop lie against the coin's 24-hour range (src/ui/predictive/day-range.js). Pure.
// Distances only. The range was tested as "the whole path stays inside on about 80% of days", so this gives no chance
// of reaching a level, and no scenario, verdict or colour may read it.

/**
 * place(level, side, range) → { place: 'inside' | 'beyond' | 'passed', side, share } or null
 * side: the edge the price would move towards, 'upper' or 'lower'. share: the level's distance from the range's start as a
 * part of the edge's distance, both as log moves. 'passed': the range already began on the far side of the level.
 */
export function place(level, side, range) {
  if (!(level > 0 && range?.width > 0 && range.start > 0)) return null;
  const share = (side === 'upper' ? 1 : -1) * Math.log(level / range.start) / range.width;
  return { place: share <= 0 ? 'passed' : share <= 1 ? 'inside' : 'beyond', side, share };
}

/** A plan's levels: a long's target lies towards the upper edge and its stop towards the lower one; a short's the other way. */
export function rangeCheck(geo, dir, range) {
  if (!geo || (dir !== 'LONG' && dir !== 'SHORT')) return null;
  const [win, lose] = dir === 'LONG' ? ['upper', 'lower'] : ['lower', 'upper'];
  const check = { target: place(geo.tp2, win, range), tp1: place(geo.tp1, win, range), stop: place(geo.sl, lose, range) };
  return check.target && check.stop ? check : null;
}

/** In words. Rounded away from the edge, so "inside" never says 100% and "beyond" always says more. */
export const placeText = (p) => p.place === 'passed' ? 'already passed when the range began'
  : p.place === 'inside' ? `inside, ${Math.min(99, Math.round(p.share * 100))}% of the way to the ${p.side} edge`
  : `beyond, ${Math.max(101, Math.round(p.share * 100))}% of the way to the ${p.side} edge`;
