// ══════════════════════════════════════════════════════════════════
// CORE · HIGHER-TIMEFRAME CONTEXT
//
// ── Audit C-06 ────────────────────────────────────────────────────
// The scorer reads the HTF filter as a KEYED lookup — htfData[cfg.htfReq]
// — while v0.8's panel passed the raw analyze() output, which has no such
// key. The guard failed silently on every bar, so `sc.htf` was
// permanently 0 live: the −20 HTF CONFLICT never fired, one signal in
// five was taken straight against the higher timeframe, and the Watchdog
// printed "HTF: Aligned" unconditionally because the check could not fail.
//
// The harness built the right shape, so it scored HTF while live did not
// — which also means C-06 WIDENS H-01 beyond the 25.8% measured with
// null on both sides.
//
// The fix is not "one line per call site". Two correct call sites is what
// v0.8 had until someone added a third. The shape is declared HERE, built
// HERE, and asserted HERE, so a consumer cannot construct a wrong one
// without going out of its way.
// ══════════════════════════════════════════════════════════════════

import { analyze } from './analyze.js';
import { TFC } from '../config/tfc.js';
import { ANALYZE_OPTS } from '../config/opts.js';

/** Bars of history below which an analyze() result is not trustworthy. */
export const MIN_HTF_BARS = 60;

/**
 * htfIntervalFor(tf) → the higher timeframe this TF filters against,
 * or null when the TF has no HTF requirement (1d). Reads TFC — the only
 * copy of this mapping in the project.
 */
export function htfIntervalFor(tf) {
  const cfg = TFC[tf];
  if (!cfg) throw new Error(`[htf] unknown timeframe "${tf}"`);
  return cfg.htfReq ?? null;
}

/**
 * buildHtfData(htfKlines, htfInterval, opts) → { [htfInterval]: {...} } | null
 *
 * The ONLY sanctioned way to produce the htfData argument to the scorer.
 *
 * Returns null — never a partial object — when the HTF cannot be
 * assessed, because null and "assessed as neutral" must stay
 * distinguishable: null skips the HTF bucket, whereas a zeroed object
 * would read as a genuine no-alignment result.
 *
 * The HTF analysis runs on the SAME ANALYZE_OPTS as the primary
 * timeframe. v0.8's harness ran it on `{ useEMA200: true }` alone, a
 * third profile nobody had noticed.
 */
export function buildHtfData(htfKlines, htfInterval, opts = ANALYZE_OPTS) {
  if (!htfInterval) return null;
  if (!Array.isArray(htfKlines) || htfKlines.length < MIN_HTF_BARS) return null;

  const h = analyze(htfKlines, opts);

  return {
    [htfInterval]: {
      bullEMA:   h.bullEMA,
      bearEMA:   h.bearEMA,
      aboveE200: h.aboveE200,
      score:     null,     // reserved; the scorer does not read it
    },
  };
}

/**
 * assertHtfShape(htfData, tf) — throws on the C-06 defect.
 *
 * Call it wherever htfData crosses a boundary. The failure it catches is
 * an object that looks perfectly healthy (the raw analyze() output) but
 * lacks the one key the scorer indexes by, which is precisely why it
 * survived nine engine versions in production undetected.
 */
export function assertHtfShape(htfData, tf) {
  if (htfData === null || htfData === undefined) return htfData;

  const req = htfIntervalFor(tf);
  if (!req) {
    throw new Error(`[htf] ${tf} declares htfReq:null but htfData was supplied`);
  }
  if (typeof htfData !== 'object' || !(req in htfData)) {
    const looksRaw = 'e9' in htfData && 'closes' in htfData;
    throw new Error(
      `[htf] htfData for ${tf} has no "${req}" key — the scorer would read ` +
      `undefined and score 0 (audit C-06).` +
      (looksRaw ? ' This is a raw analyze() result; wrap it with buildHtfData().' : '')
    );
  }
  return htfData;
}
