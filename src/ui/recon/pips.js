// ══════════════════════════════════════════════════════════════════
// RECON · PIPS — one scenario's verdict on one bar, as one table cell
//
// Pure. Turns a contract evaluate() result + the scenario's registry status
// into the pip TradeRecon renders. The display rule is the research record:
//
//   signal    eligible, geometry viable, scenario on the PAPER book
//   research  eligible, viable, but the scenario is parked or retired, or its
//             paper book has ended
//   subr      eligible but the geometry is below its reward floor → no trade
//             (the backtest and the paper book skip these too)
//   lowrisk   eligible and viable, but the entry sits closer to the stop than
//             the simulator's minimum risk, or a limit entry lies past the stop
//             (minRisk.state says which) → the paper book refuses the fill
//   vetoed   a direction resolved and a veto fired — the vetoes are listed
//   nodir     no direction resolved, or a direction the scenario does not trade
//   na        the scenario does not declare this timeframe
//   missing   required data channel absent
//
// There is deliberately no score here. A veto-only scenario's score is
// telemetry; putting it in a scanner column is the v0.8 mistake.
// ══════════════════════════════════════════════════════════════════

import { INELIGIBLE } from '../../scenarios/contract.js';
import { STATUS } from '../../scenarios/registry.js';
import { BOOK } from '../../paper/book-end.js';
import { entryModeOf, minRiskCheck, minRiskText } from './min-risk.js';

export const PIP = Object.freeze({
  SIGNAL: 'signal', RESEARCH: 'research', SUBR: 'subr', LOWRISK: 'lowrisk', VETOED: 'vetoed',
  NODIR: 'nodir', NA: 'na', MISSING: 'missing',
});

export const PIP_GLYPH = Object.freeze({
  signal: '●', research: '◌', subr: '◔', lowrisk: '⊘', vetoed: '✕', nodir: '·', na: '—', missing: '?',
});

export const STATUS_TEXT = Object.freeze({
  [STATUS.PAPER]: 'on the paper book',
  [STATUS.ENDED]: `paper book ended ${BOOK.endedOn} · no verdict`,
  [STATUS.PARKED]: 'parked · research only',
  [STATUS.RETIRED]: 'retired · proven anti-edge',
});

/** S1 and S2: on the paper book, or on it until it ended. The panel names their setups, not those of the other scenarios. */
export const followed = (p) => p.status === STATUS.PAPER || p.status === STATUS.ENDED;
/** A setup of S1 or S2 that clears every rule: a signal while a book runs, research after its end. */
export const isSetup = (p) => p.pip === PIP.SIGNAL || (p.pip === PIP.RESEARCH && p.status === STATUS.ENDED);
/** The same, but too close to its stop or entering past it: the simulator refuses it. */
export const isRefused = (p) => p.pip === PIP.LOWRISK && followed(p);

/** The trade geometry, trimmed to what the scanner shows. */
export function summarizeGeo(geo) {
  if (!geo) return null;
  return {
    dir: geo.dir ?? null, entry: geo.entry, sl: geo.sl, tp1: geo.tp1 ?? null, tp2: geo.tp2,
    tp2R: geo.tp2R, viable: !!geo.viable, anchor: geo.zone?.anchor ?? null,
  };
}

/**
 * classifyPip(result, entry) → { code, status, pip, dir, summary, vetoes[], geo, minRisk }
 *   result  one element of evaluateScenarios()
 *   entry   its registry entry ({ code, status, … })
 *   minRisk is set for eligible, viable setups only (./min-risk.js)
 */
export function classifyPip(result, entry) {
  const base = { code: entry.code, status: entry.status, dir: result.dir ?? null, vetoes: [], geo: summarizeGeo(result.geo), minRisk: null };
  const R = (g) => (Number.isFinite(g?.tp2R) ? `${g.tp2R.toFixed(2)}R` : '—');

  if (result.eligible) {
    if (!base.geo) return { ...base, pip: PIP.SUBR, summary: `eligible ${base.dir} · no geometry resolved → no trade` };
    if (!base.geo.viable) return { ...base, pip: PIP.SUBR, summary: `eligible ${base.dir} · ${R(base.geo)} to target, below the reward floor → no trade` };
    const onBook = entry.status === STATUS.PAPER;
    const minRisk = minRiskCheck(result.geo, entryModeOf(entry.code));
    if (minRisk.state === 'below' || minRisk.state === 'beyond') {
      return { ...base, minRisk, pip: PIP.LOWRISK, summary: `eligible ${base.dir} · ${minRiskText(minRisk, { onBook })}` };
    }
    return {
      ...base,
      minRisk,
      pip: onBook ? PIP.SIGNAL : PIP.RESEARCH,
      summary: `eligible ${base.dir} · ${R(base.geo)} to target`,
    };
  }

  switch (result.reason) {
    case INELIGIBLE.TIMEFRAME:
      return { ...base, pip: PIP.NA, summary: 'timeframe not declared by this scenario' };
    case INELIGIBLE.ASSET_CLASS:
    case INELIGIBLE.MISSING_DATA:
      return { ...base, pip: PIP.MISSING, summary: 'required data channel absent' };
    case INELIGIBLE.DIRECTION_OFF:
      return { ...base, pip: PIP.NODIR, summary: `${base.dir} resolved · a direction this scenario does not trade` };
    case INELIGIBLE.VETOED:
      return { ...base, pip: PIP.VETOED, vetoes: result.vetoed.map(v => v.label ?? v.id), summary: `${base.dir} resolved · vetoed` };
    default:
      return { ...base, pip: PIP.NODIR, summary: 'no direction resolved' };
  }
}

/** Hover text for a pip cell. */
export function pipTitle(p) {
  return `${p.code} (${STATUS_TEXT[p.status]}): ${p.summary}${p.vetoes.length ? ` — ${p.vetoes.join('; ')}` : ''}`;
}
