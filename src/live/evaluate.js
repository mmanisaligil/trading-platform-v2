// ══════════════════════════════════════════════════════════════════
// LIVE · EVALUATE ONE BAR — the panel's only path into the engine
//
// v0.8 failed at the seams: the panel built its own inputs to the engine
// (raw htfData, a second ANALYZE profile, spot vs perp, mixed exchanges) and
// each seam drifted from the harness. Here the panel does exactly what
// tools/harness/replay.js does on one bar — same window, same options, same
// regime resolution, same HTF shape, same contract call, same geometry — and
// test/live-parity.test.js proves it on history, bar for bar.
//
// Inputs are CLOSED bars only (src/adapters/binance.js drops the forming one).
// ══════════════════════════════════════════════════════════════════

import { analyze } from '../core/analyze.js';
import { computeRegime, resolveParams } from '../core/regime.js';
import { buildHtfData, htfIntervalFor, assertHtfShape } from '../core/htf.js';
import { TFC } from '../config/tfc.js';
import { ANALYZE_OPTS } from '../config/opts.js';
import { evaluate } from '../scenarios/contract.js';
import { htfWindowAt } from './htf-forming.js';

export const AVAILABLE = new Set(['klines', 'htfKlines']);
const QV = 7;

function safeRegime(slice) {
  try {
    const r = computeRegime(slice);
    return typeof r === 'string' ? r : (r?.regime ?? 'NORMAL');
  } catch { return 'NORMAL'; }
}

/** Bars of primary history analyzeBar() needs: the live window, TFC[tf].candles. */
export const barsNeeded = (tf) => TFC[tf].candles;
/** Closed HTF bars worth fetching for a tf (its HTF window), or 0 when it has no HTF. */
export const htfBarsNeeded = (tf) => { const h = htfIntervalFor(tf); return h ? (TFC[h]?.candles ?? 400) : 0; };

/**
 * analyzeBar({ klines, i, tf, htfKlines }) → market state at bar i
 *   { bar, slice, d, regime, cfg, htfTf, htfData }
 * i defaults to the newest bar. Throws when there is not a full live window
 * behind i — a short window is exactly the v0.8 growing-slice defect.
 */
export function analyzeBar({ klines, i = klines.length - 1, tf, htfKlines = [] }) {
  const baseCfg = TFC[tf];
  if (!baseCfg) throw new Error(`[live] unsupported timeframe "${tf}"`);
  const window = baseCfg.candles;
  if (i < window - 1) throw new Error(`[live] need ${window} bars behind the evaluated bar, have ${i + 1}`);

  const slice = klines.slice(i - window + 1, i + 1);
  const d = analyze(slice, ANALYZE_OPTS);
  const regime = safeRegime(slice);
  const cfg = resolveParams(baseCfg, regime);

  const htfTf = htfIntervalFor(tf);
  let htfData = null;
  if (htfTf) {
    const htfSlice = htfWindowAt({ primaryKlines: klines, i, primaryTf: tf, htfKlines, htfTf, window: TFC[htfTf]?.candles ?? 400 });
    if (htfSlice?.length) {
      htfData = buildHtfData(htfSlice, htfTf, ANALYZE_OPTS);
      assertHtfShape(htfData, tf);
    }
  }
  return { tf, bar: klines[i], slice, d, regime, cfg, htfTf, htfData };
}

/**
 * evaluateScenarios(state, entries, providers) → one result per entry
 *   entries   [{ scenario, geometry }]
 *   providers { funding, oi, ls } — per-bar positioning inputs, null when absent
 * Result: { id, eligible, reason, dir, vetoed[], score, state, buckets, tiers, geo }
 * geo is the scenario's own trade geometry (the same function the backtest and
 * the paper book use) and is present only when the scenario is eligible.
 */
export function evaluateScenarios(state, entries, { funding = null, oi = null, ls = null } = {}) {
  const { tf, d, cfg, regime, htfData, slice } = state;
  if (!tf) throw new Error('[live] evaluateScenarios needs the state from analyzeBar()');
  const base = {
    d, cfg, tf, regime, htfData, funding, oi, ls,
    assetClass: 'crypto_perp',
    available: AVAILABLE,
    volumes: slice.map(k => parseFloat(k[QV])),
  };
  return entries.map(({ scenario, geometry }) => {
    const r = evaluate(scenario, base, { score: true });
    const geo = r.eligible && geometry ? geometry(scenario.prepare(base, r.dir), cfg) : null;
    return { ...r, geo };
  });
}

/** Convenience: analyze the newest closed bar and evaluate every entry on it. */
export function evaluateLatest({ klines, htfKlines, tf, entries, providers }) {
  const state = analyzeBar({ klines, tf, htfKlines });
  return { state, results: evaluateScenarios(state, entries, providers) };
}
