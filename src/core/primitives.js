// ══════════════════════════════════════════════════════════════════
// CORE · SCENARIO PRIMITIVES  (S1 spec §6 — P1…P7)
//
// The v0.8 detector set cannot express "healthy pullback in an intact
// trend". These seven primitives close that gap. They are pure functions
// over arrays the engine already computes, so they cost nothing beyond
// the analyze() call that produced their inputs.
//
// Every one of them is written to be shared. P7's cross-age helper is
// the same machinery S6 needs for BoS age; P5 is the ATR normalisation
// that makes percentage thresholds portable across asset classes
// (research doc Part 7.3).
// ══════════════════════════════════════════════════════════════════

/**
 * P1 · impulseLeg(swingStruct, dir) → { from, to, range, bars } | null
 *
 * ── The ordering trap ─────────────────────────────────────────────
 * detectSwingStructure returns `lastSwingH` and `lastSwingL` as the last
 * pivot high and the last pivot low found INDEPENDENTLY. Nothing
 * guarantees they form a leg: in an uptrend the newest pivot low can
 * post after the newest pivot high, in which case (low → high) is not a
 * move that happened — it runs backwards through time.
 *
 * Everything downstream of a leg (retracement depth, fib targets, the
 * pullback extreme, V5) is meaningless if the leg is inverted, so this
 * verifies ordering by `.idx` and returns null rather than guessing.
 * calcPremiumDiscount has the same latent defect and is why `distFromEQ`
 * is not a trustworthy retracement proxy (spec P2).
 */
export function impulseLeg(swingStruct, dir) {
  const pivotH = swingStruct?.pivotH ?? [];
  const pivotL = swingStruct?.pivotL ?? [];
  if (!pivotH.length || !pivotL.length) return null;

  if (dir === 'LONG') {
    // Newest pivot high, then the newest pivot low strictly BEFORE it.
    const to = pivotH[pivotH.length - 1];
    let from = null;
    for (let i = pivotL.length - 1; i >= 0; i--) {
      if (pivotL[i].idx < to.idx) { from = pivotL[i]; break; }
    }
    if (!from || to.price <= from.price) return null;
    return { from, to, range: to.price - from.price, bars: to.idx - from.idx, dir };
  }

  if (dir === 'SHORT') {
    const to = pivotL[pivotL.length - 1];
    let from = null;
    for (let i = pivotH.length - 1; i >= 0; i--) {
      if (pivotH[i].idx < to.idx) { from = pivotH[i]; break; }
    }
    if (!from || to.price >= from.price) return null;
    return { from, to, range: from.price - to.price, bars: to.idx - from.idx, dir };
  }

  return null;
}

/**
 * P2 · retracementDepth(price, leg) → 0…1+ fraction of the leg retraced
 *
 * 0 = at the leg extreme (no pullback), 1 = all the way back to the leg
 * origin. Values above 1 mean the leg's origin has been breached — the
 * thesis is dead, and V5 vetoes well before that.
 */
export function retracementDepth(price, leg) {
  if (!leg || !(leg.range > 0)) return null;
  const retraced = leg.dir === 'LONG' ? leg.to.price - price : price - leg.to.price;
  return Math.max(0, retraced / leg.range);
}

/**
 * P4 · pullbackExtreme(highs, lows, sinceIdx, dir) → { price, idx, barsSince }
 *
 * The deepest point of the pullback since the impulse leg topped (LONG)
 * or bottomed (SHORT). This is S1's stop anchor: if it breaks, the
 * pullback thesis is dead regardless of where generic support sits.
 * Also feeds V8 (staleness) via barsSince.
 */
export function pullbackExtreme(highs, lows, sinceIdx, dir) {
  const n = Math.min(highs.length, lows.length);
  if (!Number.isInteger(sinceIdx) || sinceIdx < 0 || sinceIdx >= n) return null;

  let bestIdx = sinceIdx;
  let best = dir === 'LONG' ? lows[sinceIdx] : highs[sinceIdx];

  for (let i = sinceIdx + 1; i < n; i++) {
    if (dir === 'LONG') {
      if (lows[i] < best)  { best = lows[i];  bestIdx = i; }
    } else {
      if (highs[i] > best) { best = highs[i]; bestIdx = i; }
    }
  }
  return { price: best, idx: bestIdx, barsSince: (n - 1) - bestIdx };
}

/**
 * P3 · volumeSignature(volumes, leg, extremeIdx) → signature | null
 *
 * The single best pullback-vs-reversal discriminator in the set. A
 * healthy pullback is participation DRYING UP against the impulse that
 * preceded it; a reversal is participation expanding into the move
 * against you. Distribution-free — every figure is a ratio against this
 * instrument's own impulse, so nothing needs recalibrating per symbol.
 *
 * `expansion` is deliberately measured on the CURRENT bar against the
 * pullback's own mean: resumption shows up as volume returning, and that
 * only means something relative to the quiet it is breaking.
 */
export function volumeSignature(volumes, leg, extremeIdx) {
  if (!leg || !volumes?.length) return null;
  const n = volumes.length;
  const impulseFrom = leg.from.idx, impulseTo = leg.to.idx;
  if (impulseTo <= impulseFrom || impulseTo >= n) return null;

  const mean = (from, to) => {
    let s = 0, c = 0;
    for (let i = Math.max(0, from); i <= Math.min(to, n - 1); i++) { s += volumes[i]; c++; }
    return c ? s / c : null;
  };

  const impulseAvg  = mean(impulseFrom, impulseTo);
  const pullbackAvg = mean(impulseTo + 1, n - 1);
  if (!impulseAvg || !pullbackAvg) return null;

  const current = volumes[n - 1];
  const extremeAvg = Number.isInteger(extremeIdx) ? mean(extremeIdx, n - 1) : null;

  return {
    impulseAvg,
    pullbackAvg,
    ratio: pullbackAvg / impulseAvg,          // < 1 = drying up = healthy
    currentVsPullback: current / pullbackAvg, // > 1 = participation returning
    extremeAvg,
    dryUp: pullbackAvg < impulseAvg,
    expansion: current > pullbackAvg * 1.2,
  };
}

/**
 * P5 · atrDistance(price, ref, atrVal) → distance in ATRs (signed)
 *
 * Replaces v0.8's percentage `maxMove`. A 2% move is a different event
 * on BTC than on a low-volatility equity, and a different event on the
 * same instrument in CHAOS than in LOW — ATR units are comparable across
 * both, which is what makes the threshold portable (Part 7.3).
 */
export function atrDistance(price, ref, atrVal) {
  if (!(atrVal > 0) || !Number.isFinite(price) || !Number.isFinite(ref)) return null;
  return (price - ref) / atrVal;
}

/**
 * P6 · rsiBandScore(rsiVal, dir, max = 15) → 0…max, never negative
 *
 * ── The inversion (spec §5.1) ─────────────────────────────────────
 * v0.8 scores RSI < 30 as the best possible LONG (+15) and RSI > 70 as a
 * penalty (−5). For trend continuation both ends are backwards: RSI < 30
 * inside an "uptrend" means the trend is damaged or flushing, and RSI >
 * 70 means strong-but-unretraced — bad TIMING, not bad quality.
 *
 * So S1 scores a band that peaks in the momentum-reset zone and decays
 * both ways to zero. It never penalises: RSI modulates entry timing in
 * S1, it does not judge the trade.
 */
export function rsiBandScore(rsiVal, dir, max = 15) {
  if (!Number.isFinite(rsiVal)) return 0;
  const band = (lo, hi) => rsiVal >= lo && rsiVal < hi;
  const scale = (pts) => Math.round((pts / 15) * max);

  if (dir === 'LONG') {
    if (band(40, 55)) return scale(15);
    if (band(35, 40) || band(55, 65)) return scale(9);
    if (band(30, 35) || band(65, 70)) return scale(4);
    return 0;                                   // < 30 or > 70
  }
  if (dir === 'SHORT') {
    if (band(45, 60)) return scale(15);
    if (band(40, 45) || band(60, 65)) return scale(9);
    if (band(35, 40) || band(65, 70)) return scale(4);
    return 0;                                   // < 35 or > 70
  }
  return 0;
}

/**
 * P7a · crossAge(closes, level, side, fromIdx) → bars since the first
 * close beyond `level`, or null if it never crossed.
 *
 * The shared half of P7: S1 needs the age of a CHoCH (V4's staleness
 * window), S6 needs the age of a BoS. Both are "when did price first
 * close through this level", so it is built once here.
 */
export function crossAge(closes, level, side, fromIdx = 0) {
  if (!Number.isFinite(level) || !closes?.length) return null;
  const n = closes.length;
  for (let i = Math.max(0, fromIdx); i < n; i++) {
    const through = side === 'above' ? closes[i] > level : closes[i] < level;
    if (through) return (n - 1) - i;
  }
  return null;
}

/**
 * P7b · chochAge(swingStruct, closes) → { chochBull, chochBear, chochPrice, barsSince }
 *
 * detectCHoCH answers "is price beyond the level right now", which stays
 * true for as long as price stays there — so a character change from 80
 * bars ago is indistinguishable from one that happened on this bar. S1's
 * V4 must veto only a RECENT change of character, so it needs the age.
 */
export function chochAge(swingStruct, closes) {
  const { swings = [], trend } = swingStruct ?? {};
  const n = closes?.length ?? 0;
  const none = { chochBull: false, chochBear: false, chochPrice: null, barsSince: null };
  if (swings.length < 4 || !n) return none;

  const price = closes[n - 1];
  const lastLH = swings.filter(s => s.type === 'LH').slice(-1)[0];
  const lastHL = swings.filter(s => s.type === 'HL').slice(-1)[0];

  const chochBull = trend === 'bear' && !!lastLH && price > lastLH.price;
  const chochBear = trend === 'bull' && !!lastHL && price < lastHL.price;
  if (!chochBull && !chochBear) return none;

  const level = chochBull ? lastLH.price : lastHL.price;
  const from  = (chochBull ? lastLH.idx : lastHL.idx) + 1;
  const barsSince = crossAge(closes, level, chochBull ? 'above' : 'below', from);

  return { chochBull, chochBear, chochPrice: level, barsSince };
}
