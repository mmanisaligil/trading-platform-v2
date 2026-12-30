// ══════════════════════════════════════════════════════════════════
// WATCHDOG · SCENARIO BOARD + VERDICT   (pure)
//
// v0.8's Watchdog ended in a conviction verdict ("STRONG ENTRY") built on a
// score with no edge and an HTF check that could not fail (audit C-06). Here
// the board is the scenario contract laid bare — every declared veto, passed
// or fired — and the verdict only ever states what the research supports:
// a paper signal (on the book's timeframe and universe), a signal shape on
// untested ground, research-only eligibility, or nothing. It never says
// "enter".
// ══════════════════════════════════════════════════════════════════

import { INELIGIBLE } from '../../scenarios/contract.js';
import { STATUS } from '../../scenarios/registry.js';
import { classifyPip, summarizeGeo, PIP } from '../recon/pips.js';

/** Where a scenario's evaluation stopped. */
export const STAGE = Object.freeze({ NA: 'na', NODIR: 'nodir', DIR_OFF: 'dir-off', EVALUATED: 'evaluated' });

/**
 * Backtest regime lens — mean R per trade by the 50/200 trend regime at the
 * signal bar, WF runs 2021→2026 (docs/PORTFOLIO-FINDINGS.md). In-sample, small
 * n in places: shown as context, NEVER applied as a gate (protocol A1.2).
 */
export const REGIME_LENS = Object.freeze({
  S2: { BULL: { e: 0.068, n: 97 }, BEAR: { e: 0.33, n: 91 }, CHOP: { e: 0.28, n: 140 } },
  S1: { BULL: { e: 0.063, n: 874 }, BEAR: { e: null, n: 0 }, CHOP: { e: 0.127, n: 160 } },
});

/**
 * buildBoard(results, entries) → one card per registry scenario
 *   { code, status, role, label, stage, dir, eligible, vetoes[{id,label,state,error}],
 *     geo, score, tiers, buckets, pip }
 * veto state: 'passed' | 'fired' | 'not-reached'. The contract runs every veto
 * (no early exit), so 'passed' is a real pass, not an unevaluated one.
 */
export function buildBoard(results, entries) {
  return entries.map((e, i) => {
    const r = results[i];
    let stage = STAGE.EVALUATED;
    if (r.reason === INELIGIBLE.TIMEFRAME || r.reason === INELIGIBLE.MISSING_DATA || r.reason === INELIGIBLE.ASSET_CLASS) stage = STAGE.NA;
    else if (r.reason === INELIGIBLE.NO_DIRECTION) stage = STAGE.NODIR;
    else if (r.reason === INELIGIBLE.DIRECTION_OFF) stage = STAGE.DIR_OFF;

    const fired = new Map((r.vetoed ?? []).map(v => [v.id, v]));
    return {
      code: e.code, status: e.status, role: e.role ?? null, label: e.scenario.label,
      stage, dir: r.dir ?? null, eligible: !!r.eligible,
      vetoes: e.scenario.vetoes.map(v => ({
        id: v.id, label: v.label ?? v.id,
        state: stage !== STAGE.EVALUATED ? 'not-reached' : fired.has(v.id) ? 'fired' : 'passed',
        error: fired.get(v.id)?.error ?? null,
      })),
      geo: summarizeGeo(r.geo),
      score: r.score ?? null,
      tiers: r.tiers ? { t1: r.tiers.t1Norm, t2: r.tiers.t2Norm, t3: r.tiers.t3Norm } : null,
      buckets: r.buckets ?? null,
      pip: classifyPip(r, e),
    };
  });
}

const paperLowRisk = (b) => b.status === STATUS.PAPER && b.pip.pip === PIP.LOWRISK;

/**
 * The scenario the structural map and levels follow: a paper signal first, then a
 * paper setup below the minimum risk (the verdict names it), then research, then sub-floor.
 */
export function focusOf(board) {
  const is = (kind) => (b) => b.pip.pip === kind;
  for (const match of [is(PIP.SIGNAL), paperLowRisk, is(PIP.RESEARCH), is(PIP.LOWRISK), is(PIP.SUBR)]) {
    const hit = board.find(match);
    if (hit) return hit;
  }
  return null;
}

/**
 * verdictOf(board, { tf, bookTf, inBook }) → { kind, headline, signals[], research[] }
 *   kind: 'signal'    paper scenario eligible + viable, on the book's tf and universe
 *         'untested'  the same shape, but off the book's tf or universe
 *         'lowrisk'   a paper scenario is eligible, but below the simulator's minimum risk
 *         'research'  only parked/retired scenarios eligible
 *         'none'      nothing eligible and viable on this bar
 */
export function verdictOf(board, { tf, bookTf = '4h', inBook }) {
  const signals = board.filter(b => b.pip.pip === PIP.SIGNAL);
  const research = board.filter(b => b.pip.pip === PIP.RESEARCH);
  const name = (b) => `${b.code} ${b.dir}`;
  if (signals.length) {
    const onBook = tf === bookTf && inBook;
    const where = [tf !== bookTf && `${tf} is untested`, !inBook && 'pair is outside the book'].filter(Boolean).join(' · ');
    return {
      kind: onBook ? 'signal' : 'untested',
      headline: onBook ? `PAPER SIGNAL · ${signals.map(name).join(' + ')}` : `SIGNAL SHAPE ON UNTESTED GROUND · ${signals.map(name).join(' + ')} · ${where}`,
      signals, research,
    };
  }
  const lowRisk = board.filter(paperLowRisk);
  if (lowRisk.length) {
    return { kind: 'lowrisk', headline: `BELOW THE MINIMUM RISK · ${lowRisk.map(name).join(' + ')} · the paper book refuses a fill this close to the stop`, signals, research };
  }
  if (research.length) {
    return { kind: 'research', headline: `NO PAPER SIGNAL · research-only eligible: ${research.map(name).join(', ')}`, signals, research };
  }
  return { kind: 'none', headline: 'NO PAPER SIGNAL ON THIS BAR', signals, research };
}

/** The paper scenarios' reason for not signalling, one line each. */
export function paperReasons(board) {
  return board.filter(b => b.status === STATUS.PAPER && b.pip.pip !== PIP.SIGNAL).map(b => {
    const fired = b.vetoes.filter(v => v.state === 'fired').map(v => v.label);
    return `${b.code}: ${b.pip.summary}${fired.length ? ` (${fired.join('; ')})` : ''}`;
  });
}
