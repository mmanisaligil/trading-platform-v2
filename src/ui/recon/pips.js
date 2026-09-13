// ══════════════════════════════════════════════════════════════════
// RECON · PIPS — one scenario's verdict on one bar, as one table cell
//
// Pure. Turns a contract evaluate() result + the scenario's registry status
// into the pip TradeRecon renders. The display rule is the research record:
//
//   signal    eligible, geometry viable, scenario on the PAPER book
//   research  eligible, viable, but the scenario is parked or retired
//   subr      eligible but the geometry is below its reward floor → no trade
//             (the backtest and the paper book skip these too)
//   vetoed    a direction resolved and a veto fired — the vetoes are listed
//   nodir     no direction resolved, or a direction the scenario does not trade
//   na        the scenario does not declare this timeframe
//   missing   required data channel absent
//
// There is deliberately no score here. A veto-only scenario's score is
// telemetry; putting it in a scanner column is the v0.8 mistake.
// ══════════════════════════════════════════════════════════════════

import { INELIGIBLE } from '../../scenarios/contract.js';
import { STATUS } from '../../scenarios/registry.js';

export const PIP = Object.freeze({
  SIGNAL: 'signal', RESEARCH: 'research', SUBR: 'subr', VETOED: 'vetoed',
  NODIR: 'nodir', NA: 'na', MISSING: 'missing',
});

export const PIP_GLYPH = Object.freeze({
  signal: '●', research: '◌', subr: '◔', vetoed: '✕', nodir: '·', na: '—', missing: '?',
});

export const STATUS_TEXT = Object.freeze({
  [STATUS.PAPER]: 'on the paper book',
  [STATUS.PARKED]: 'parked · research only',
  [STATUS.RETIRED]: 'retired · proven anti-edge',
});

/** The trade geometry, trimmed to what the scanner shows. */
export function summarizeGeo(geo) {
  if (!geo) return null;
  return {
    dir: geo.dir ?? null, entry: geo.entry, sl: geo.sl, tp1: geo.tp1 ?? null, tp2: geo.tp2,
    tp2R: geo.tp2R, viable: !!geo.viable, anchor: geo.zone?.anchor ?? null,
  };
}

/**
 * classifyPip(result, entry) → { code, status, pip, dir, summary, vetoes[], geo }
 *   result  one element of evaluateScenarios()
 *   entry   its registry entry ({ code, status, … })
 */
export function classifyPip(result, entry) {
  const base = { code: entry.code, status: entry.status, dir: result.dir ?? null, vetoes: [], geo: summarizeGeo(result.geo) };
  const R = (g) => (Number.isFinite(g?.tp2R) ? `${g.tp2R.toFixed(2)}R` : '—');

  if (result.eligible) {
    if (!base.geo) return { ...base, pip: PIP.SUBR, summary: `eligible ${base.dir} · no geometry resolved → no trade` };
    if (!base.geo.viable) return { ...base, pip: PIP.SUBR, summary: `eligible ${base.dir} · ${R(base.geo)} to target, below the reward floor → no trade` };
    return {
      ...base,
      pip: entry.status === STATUS.PAPER ? PIP.SIGNAL : PIP.RESEARCH,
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
