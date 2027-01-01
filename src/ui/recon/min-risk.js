// ══════════════════════════════════════════════════════════════════
// RECON · MINIMUM RISK — would the simulator refuse this setup?  (pure)
//
// The simulator refuses a fill that leaves less than COST_DEFAULTS.minRiskAtr
// between the entry and the stop (tools/harness/simulator.js, 'risk-below-
// floor'), so no backtest and no paper book holds such a trade. The panel has to say so,
// or a setup with an absurd reward (tiny risk, 75R "to target") reads as the
// best signal on the screen.
//
// What is measured differs by entry mode, and so does what may be claimed:
//   limit   a resting order fills at its own price, so the room is the limit to
//           the stop, NOT the close to the stop (geo.riskAtr). Known in advance.
//   market  the fill is the next bar's open. The panel only knows the planned
//           entry, the signal bar's close, so it can only speak of planned risk.
//
// A limit can also rest at or past the stop, because S1 takes both from separate
// rules. The simulator refuses that too ('anchor-beyond-stop'): a fill there
// would already be stopped out.
// ══════════════════════════════════════════════════════════════════

import { COST_DEFAULTS } from '../../config/costs.js';

export const MIN_RISK_ATR = COST_DEFAULTS.minRiskAtr;

// The limit sleeves of paper-v1. book.js can't be imported here (it reads files);
// test/min-risk.test.js pins this list to PAPER_BOOK.
const LIMIT_ENTRY = new Set(['S1']);
export const entryModeOf = (code) => (LIMIT_ENTRY.has(code) ? 'limit' : 'market');

/** ATR room to two decimals, rounded down so 0.299 never prints as a passing 0.30. */
export const roomText = (v) => (Math.floor(v * 100 + 1e-9) / 100).toFixed(2);

/**
 * minRiskCheck(geo, mode) → { state: 'ok' | 'below' | 'beyond' | 'unknown', roomAtr, minAtr, mode, side? }
 *   beyond   a limit rests at or past the stop; side says where: 'below' it for a long, 'above' it for a short
 *   unknown  the geometry carries no ATR, or not both prices
 */
export function minRiskCheck(geo, mode = 'market') {
  const unknown = { state: 'unknown', roomAtr: null, minAtr: MIN_RISK_ATR, mode };
  const from = mode === 'limit' ? geo?.zone?.anchor : geo?.entry;
  if (!Number.isFinite(from) || !Number.isFinite(geo.sl)) return unknown;
  const room = geo.dir === 'SHORT' ? geo.sl - from : from - geo.sl;
  if (mode === 'limit' && room <= 0) return { ...unknown, state: 'beyond', side: geo.dir === 'SHORT' ? 'above' : 'below' };
  if (!(geo.atr > 0) || !(room > 0)) return unknown;
  return { state: room < MIN_RISK_ATR * geo.atr ? 'below' : 'ok', roomAtr: room / geo.atr, minAtr: MIN_RISK_ATR, mode };
}

/** Does the limit entry of this pip lie at or past its stop? */
export const isBeyondStop = (p) => p?.minRisk?.state === 'beyond';

/** The refusal in words, or null when the setup isn't refused. */
export function minRiskText(check, { onBook = true } = {}) {
  const who = onBook ? 'the paper book' : 'the simulator';
  if (check?.state === 'beyond') return `the limit entry lies ${check.side} the stop → ${who} refuses it`;
  if (check?.state !== 'below') return null;
  const room = roomText(check.roomAtr), min = check.minAtr.toFixed(2);
  return check.mode === 'limit'
    ? `limit entry only ${room} ATR from the stop, below the ${min} ATR minimum risk → ${who} refuses it`
    : `planned risk ${room} ATR, below the ${min} ATR minimum → ${who} refuses a fill this close to the stop`;
}
