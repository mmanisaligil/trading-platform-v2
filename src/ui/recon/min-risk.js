// ══════════════════════════════════════════════════════════════════
// RECON · MINIMUM RISK — would the paper book refuse this setup?  (pure)
//
// The simulator refuses a fill that leaves less than COST_DEFAULTS.minRiskAtr
// between the entry and the stop (tools/harness/simulator.js, 'risk-below-
// floor'), so the paper book never holds such a trade. The panel has to say so,
// or a setup with an absurd reward (tiny risk, 75R "to target") reads as the
// best signal on the screen.
//
// What is measured differs by entry mode, and so does what may be claimed:
//   limit   a resting order fills at its own price, so the room is the limit to
//           the stop, NOT the close to the stop (geo.riskAtr). Known in advance.
//   market  the fill is the next bar's open. The panel only knows the planned
//           entry, the signal bar's close, so it can only speak of planned risk.
// ══════════════════════════════════════════════════════════════════

import { COST_DEFAULTS } from '../../../tools/harness/simulator.js';

export const MIN_RISK_ATR = COST_DEFAULTS.minRiskAtr;

// The book's limit sleeves. book.js can't be imported here (it reads files);
// test/min-risk.test.js pins this list to PAPER_BOOK.
const LIMIT_ENTRY = new Set(['S1']);
export const entryModeOf = (code) => (LIMIT_ENTRY.has(code) ? 'limit' : 'market');

/** ATR room to two decimals, rounded down so 0.299 never prints as a passing 0.30. */
export const roomText = (v) => (Math.floor(v * 100 + 1e-9) / 100).toFixed(2);

/**
 * minRiskCheck(geo, mode) → { state: 'ok' | 'below' | 'unknown', roomAtr, minAtr, mode }
 *   unknown  the geometry carries no ATR, or a limit rests on the wrong side of
 *            the stop: the simulator refuses that too, but for another reason
 */
export function minRiskCheck(geo, mode = 'market') {
  const unknown = { state: 'unknown', roomAtr: null, minAtr: MIN_RISK_ATR, mode };
  const from = mode === 'limit' ? geo?.zone?.anchor : geo?.entry;
  if (!(geo?.atr > 0) || !Number.isFinite(from) || !Number.isFinite(geo.sl)) return unknown;
  const room = geo.dir === 'SHORT' ? geo.sl - from : from - geo.sl;
  if (!(room > 0)) return unknown;
  return { state: room < MIN_RISK_ATR * geo.atr ? 'below' : 'ok', roomAtr: room / geo.atr, minAtr: MIN_RISK_ATR, mode };
}

/** The refusal in words, or null when the setup is not below the minimum. */
export function minRiskText(check, { onBook = true } = {}) {
  if (check?.state !== 'below') return null;
  const who = onBook ? 'the paper book' : 'the simulator';
  const room = roomText(check.roomAtr), min = check.minAtr.toFixed(2);
  return check.mode === 'limit'
    ? `limit entry only ${room} ATR from the stop, below the ${min} ATR minimum risk → ${who} refuses it`
    : `planned risk ${room} ATR, below the ${min} ATR minimum → ${who} refuses a fill this close to the stop`;
}
