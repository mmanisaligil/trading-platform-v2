// ══════════════════════════════════════════════════════════════════
// PREDICTIVE · COMPRESSION VIEW — S2's precondition, read off one bar  (pure)
//
// v0.8's Predictive Engine promised an "ignition window" from five scoring
// families; the audit found four dead field contracts and a constant (C-03,
// C-04). The one idea in it that survived the research is COMPRESSION — it is
// S2's precondition, and S2 is the least-bad survivor. So this view states
// only what S2's own code will test at the moment of release, measured now:
//
//   state     compressed (BB inside KC) · released (fired this bar) · none
//   range     the S2_PARAMS.rangeLookback bars ending on this bar — exactly
//             the range S2 measures if the NEXT bar is the release
//   V4 now    range depth vs S2_PARAMS.minRangeAtr (fails if too shallow)
//   V2 needs  release-bar volume ≥ S2_PARAMS.minVolRatio × average
//   V3 zones  the close band beyond each edge within S2_PARAMS.maxBeyondAtr
//   lean      the squeeze momentum (detectBBKCSqueeze.momentumDir) — a lean,
//             NOT a direction: S2 resolves a side only on the release bar
//
// No direction, no timing, no probability. A watch list, never a signal.
// ══════════════════════════════════════════════════════════════════

import { S2_PARAMS } from '../../scenarios/s2-compression-breakout.js';
import { SL_BUFFER_ATR } from '../../scenarios/s2-geometry.js';
import { MIN_RISK_ATR } from '../recon/min-risk.js';

// The stop sits SL_BUFFER_ATR inside the edge, so a release must close at least
// this far past the edge to leave the simulator's minimum risk.
const MIN_BEYOND_ATR = Math.max(0, MIN_RISK_ATR - SL_BUFFER_ATR);

export function compressionView(d, params = S2_PARAMS) {
  const sq = d.squeeze ?? { squeeze: false, bars: 0, fired: false, momentumDir: 'flat' };
  const n = d.highs.length;
  let hi = -Infinity, lo = Infinity;
  for (let i = Math.max(0, n - params.rangeLookback); i < n; i++) {
    if (d.highs[i] > hi) hi = d.highs[i];
    if (d.lows[i] < lo) lo = d.lows[i];
  }
  const atr = d.atr;
  const ok = Number.isFinite(hi) && Number.isFinite(lo) && hi > lo && atr > 0;
  const height = ok ? hi - lo : null;
  const heightAtr = ok ? height / atr : null;
  const band = ok ? params.maxBeyondAtr * atr : null;

  return {
    state: sq.fired ? 'released' : sq.squeeze ? 'compressed' : 'none',
    bars: sq.bars ?? 0,
    lean: sq.momentumDir ?? 'flat',
    close: d.price,
    atr,
    rangeHigh: ok ? hi : null,
    rangeLow: ok ? lo : null,
    height,
    heightAtr,
    depthOk: ok && heightAtr >= params.minRangeAtr,
    minDepthAtr: params.minRangeAtr,
    volRatio: d.volRatio,
    volNeeded: params.minVolRatio,
    toHighAtr: ok ? (hi - d.price) / atr : null,
    toLowAtr: ok ? (d.price - lo) / atr : null,
    longZone: ok ? [hi, hi + band] : null,
    shortZone: ok ? [lo - band, lo] : null,
    maxBeyondAtr: params.maxBeyondAtr,
    minBeyondAtr: MIN_BEYOND_ATR,
    minRiskAtr: MIN_RISK_ATR,
    // s2Geometry's levels IF a release on the next bar passes its vetoes:
    // stop = the broken edge less its ATR buffer, target = the measured move.
    // Entry (the release close) is unknown until then, so no R is claimed.
    longStop: ok ? hi - SL_BUFFER_ATR * atr : null,
    shortStop: ok ? lo + SL_BUFFER_ATR * atr : null,
    longTarget: ok ? hi + height : null,
    shortTarget: ok ? lo - height : null,
  };
}
