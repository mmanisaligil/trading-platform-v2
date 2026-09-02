// ══════════════════════════════════════════════════════════════════
// SCENARIO · S1 — TREND CONTINUATION
//
//   "An established trend resumes after a shallow pullback to dynamic
//    support."
//
// Edge source: time-series momentum — the strongest-evidenced effect in
// the set (significant in all 58 instruments in Moskowitz/Ooi/Pedersen).
// Built first because it needs nothing but OHLCV, which is also why it
// ports to equities unmodified.
//
// ── The decomposition (spec §2) ───────────────────────────────────
// v0.8 collapses "is there a trend?" and "is this a good entry?" into
// one score, which is why a raging, extended trend scores high while
// being a terrible entry. S1 splits them:
//
//   T1  is there a trend worth trading?    — mostly guaranteed by vetoes
//   T2  is this a healthy retracement,
//       turning back now?                  — THE DISCRIMINATING TIER
//   T3  does deeper confluence agree?      — reward layer
//
// Because V1–V4 already guarantee trend quality, T1's score is largely
// redundant by the time scoring runs — hence the T2-dominant weights.
//
// ── Signal model — DECIDED (2026-09-02) ───────────────────────────
// `signalModel: 'veto-only'`, `directions: ['LONG']`. Runs R1–R4 plus
// tools/decide-s1-score.js established that S1's edge lives entirely in
// its vetoes and geometry: the composite score's rank correlation with
// realized R is ~0, and no percentile gate on any candidate scoring beats
// simply taking every eligible signal (paired-bootstrap lift CI includes
// zero at every threshold). SHORT is negative with an interval excluding
// zero even in bear years. So S1 triggers on eligibility alone, LONG-only.
//
// The score is still computed — as telemetry, so the buckets remain
// available to research — but it does NOT gate. `gates` stays null;
// with signalModel veto-only, declaring a gate now throws by contract.
// See docs/S1-SCORING-DECISION.md for the experiment and the numbers.
// ══════════════════════════════════════════════════════════════════

import { buildScenario } from './contract.js';
import {
  impulseLeg, retracementDepth, pullbackExtreme, volumeSignature,
  atrDistance, rsiBandScore, chochAge,
} from '../core/primitives.js';

// ── Structural parameters ─────────────────────────────────────────
// These are veto geometry, not fitted values. They are declared here
// rather than in TFC because they belong to this scenario's thesis: a
// pullback deeper than 78.6% is a reversal by definition, not by
// measurement. Anything that WILL be fitted lives in `gates` and stays
// null until a run produces it.
export const S1_PARAMS = Object.freeze({
  minAdx:            22,     // V1 — a real trend, not merely "not chop" (adxChop floor is 18)
  maxRetracement:    0.786,  // V5 — beyond this it is a reversal
  maxEntryDistAtr:   2.5,    // V6 — extended, not retraced
  chochStaleBars:    12,     // V4 — a character change older than this no longer describes now
  pullbackStaleBars: 15,     // V8 — the resumption already happened without you
});

const dirOf = (d) => (d.bullEMA ? 'LONG' : d.bearEMA ? 'SHORT' : null);
const isLong = (ctx) => ctx.dir === 'LONG';

export const S1 = buildScenario({
  id: 's1-trend-continuation',
  label: 'Trend Continuation',

  // Ineligible on 1m/5m: TSMOM is a multi-bar persistence effect and
  // there is not enough trend structure at those horizons to justify it.
  // This is also what shrinks the calibration matrix from 6x1 to 4x1.
  timeframes:   ['15m', '1h', '4h', '1d'],
  assetClasses: ['crypto_perp', 'us_equity'],

  requires: ['klines', 'htfKlines'],
  optional: ['funding'],          // fundingPenalty only — absence degrades, never disqualifies

  tierConfig: {
    structureThreshold: 0.60,                    // stricter than v0.8's 0.50
    weights: { high: [0.35, 0.45, 0.20],         // T2-dominant: the vetoes handled T1
               low:  [0.60, 0.30, 0.10] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  },

  gates: null,        // veto-only: nothing to fit. See header + S1-SCORING-DECISION.md.
  shortDelta: null,   // moot — S1 is LONG-only, so there is no SHORT gate to shift.

  signalModel: 'veto-only',
  directions:  ['LONG'],

  resolveDirection: (base) => dirOf(base.d),

  /**
   * Everything the vetoes and buckets read is derived ONCE here, so a
   * bucket cannot quietly recompute a leg differently from the veto that
   * cleared it.
   */
  prepare: (base, dir) => {
    const { d, cfg, tf, regime, htfData, funding } = base;

    // `volumes` is supplied by the caller, not read off `d` — analyze()
    // does not return the volume array, and adding it there would change
    // the golden-master record shape for a field only scenarios want.
    // It MUST be the same window as d.closes; leg indexes address both.
    const volumes = base.volumes ?? null;

    const leg     = impulseLeg(d.swingStruct, dir);
    const depth   = leg ? retracementDepth(d.price, leg) : null;
    const extreme = leg ? pullbackExtreme(d.highs, d.lows, leg.to.idx, dir) : null;
    const volSig  = leg && volumes ? volumeSignature(volumes, leg, extreme?.idx) : null;
    const choch   = chochAge(d.swingStruct, d.closes);
    const entryDistAtr = Math.abs(atrDistance(d.price, d.e21, d.atr) ?? Infinity);

    const htfReq = cfg?.htfReq ?? null;
    const htf    = htfReq && htfData ? htfData[htfReq] ?? null : null;

    return {
      d, cfg, tf, dir, regime, funding, volumes,
      leg, depth, extreme, volSig, choch, entryDistAtr,
      htfReq, htf,
    };
  },

  // ── VETOES — cheap, boolean, evaluated before any scoring ────────
  vetoes: [
    { id: 'V1', label: 'no trend',
      test: (c) => !(c.d.adx >= S1_PARAMS.minAdx) },

    // Full stack only. Partial alignment is a transition, and a
    // transition is not this scenario.
    { id: 'V2', label: 'EMA stack not aligned',
      test: (c) => (isLong(c) ? !c.d.bullEMA : !c.d.bearEMA) },

    // Aligned or neutral passes; opposed disqualifies. When the HTF
    // cannot be assessed this does NOT veto — `requires: htfKlines`
    // already made its absence an eligibility failure upstream, so a
    // null here means "no read", not "opposed".
    { id: 'V3', label: 'HTF opposes',
      test: (c) => !!c.htf && (isLong(c) ? c.htf.bearEMA === true : c.htf.bullEMA === true) },

    // A change of character invalidates the trend thesis outright — but
    // only while it is recent. Without P7's bar-age, a CHoCH from 80
    // bars ago would veto forever.
    { id: 'V4', label: 'recent character change',
      test: (c) => {
        const fired = isLong(c) ? c.choch.chochBear : c.choch.chochBull;
        if (!fired) return false;
        const age = c.choch.barsSince;
        return age === null || age <= S1_PARAMS.chochStaleBars;
      } },

    // Depth is only meaningful against a leg that runs forward in time,
    // which is what P1 guarantees. No leg = no thesis = ineligible.
    { id: 'V5', label: 'retracement too deep',
      test: (c) => !c.leg || c.depth === null || c.depth > S1_PARAMS.maxRetracement },

    { id: 'V6', label: 'price extended, not retraced',
      test: (c) => c.entryDistAtr > S1_PARAMS.maxEntryDistAtr },

    // Trend-following through liquidation cascades is a different game.
    { id: 'V7', label: 'chaos regime',
      test: (c) => c.regime === 'CHAOS' },

    { id: 'V8', label: 'pullback stale',
      test: (c) => !c.extreme || c.extreme.barsSince > S1_PARAMS.pullbackStaleBars },
  ],

  // ── BUCKETS ─────────────────────────────────────────────────────
  // Denominators are DERIVED from these maxima by buildScenario (H-04),
  // so the tier totals in the spec are a consequence of this list rather
  // than a constant maintained alongside it.
  buckets: [
    // ── T1 · trend structure (derived denominator 75) ────────────
    { id: 'emaStack', tier: 1, max: 25, sign: 'positive-only',
      score: (c) => (isLong(c) ? c.d.bullEMA : c.d.bearEMA) ? 25 : 0 },

    { id: 'htfAlign', tier: 1, max: 18, sign: 'positive-only',
      score: (c) => {
        if (!c.htf) return 0;
        return (isLong(c) ? c.htf.bullEMA : c.htf.bearEMA) ? 18 : 0;
      } },

    { id: 'e200', tier: 1, max: 10, sign: 'positive-only',
      score: (c) => {
        if (c.d.aboveE200 === null) return 0;
        return c.d.aboveE200 === isLong(c) ? 10 : 0;
      } },

    // Banded, not linear: a screaming ADX is a MATURE trend, and
    // mean-reversion risk rises with it. Peak credit goes to the
    // sustainable middle, not the extreme.
    { id: 'adxStrength', tier: 1, max: 12, sign: 'positive-only',
      score: (c) => {
        const a = c.d.adx;
        if (!(a >= 22)) return 0;      // V1 already vetoed; defensive
        if (a < 25) return 6;
        if (a <= 35) return 12;
        return 8;                       // > 35 — decay
      } },

    { id: 'swingTrend', tier: 1, max: 10, sign: 'positive-only',
      score: (c) => {
        const t = c.d.swingStruct?.trend;
        return t === (isLong(c) ? 'bull' : 'bear') ? 10 : 0;
      } },

    // ── T2 · pullback & resumption (derived denominator 85) ───────
    // The discriminating tier. This is where a healthy retracement is
    // separated from a reversal in progress.
    { id: 'pullbackDepth', tier: 2, max: 18, sign: 'positive-only',
      score: (c) => {
        const p = c.depth;
        if (p === null) return 0;
        if (p < 0.236) return 8;        // trend barely paused
        if (p <= 0.618) return 18;      // the classic healthy pullback
        if (p <= 0.786) return 10;      // deep but survivable
        return 0;                       // V5 territory
      } },

    { id: 'rsiBand', tier: 2, max: 15, sign: 'positive-only',
      score: (c) => rsiBandScore(c.d.rsi, c.dir, 15) },

    { id: 'entryProximity', tier: 2, max: 15, sign: 'positive-only',
      score: (c) => {
        const x = c.entryDistAtr;
        if (x <= 0.5) return 15;        // at the mean
        if (x <= 1.0) return 11;
        if (x <= 1.5) return 6;
        if (x <= 2.5) return 2;
        return 0;                       // V6 territory
      } },

    { id: 'macdResumption', tier: 2, max: 15, sign: 'positive-only',
      score: (c) => {
        const s = c.d.macdSlope;
        if (!s) return 0;
        return (isLong(c) ? s.turningUp : s.turningDown) ? 15 : 0;
      } },

    // Dry-up during the pullback, expansion on the resumption bar. The
    // best single pullback-vs-reversal discriminator in the set, so it
    // is scored in two independent halves rather than one flag.
    { id: 'volumeSignature', tier: 2, max: 12, sign: 'positive-only',
      score: (c) => {
        const v = c.volSig;
        if (!v) return 0;
        let pts = 0;
        if (v.ratio < 0.8)      pts += 7;    // clear dry-up
        else if (v.ratio < 1.0) pts += 4;    // mild
        if (v.expansion)        pts += 5;    // participation returning now
        return Math.min(pts, 12);
      } },

    { id: 'emaVelocity', tier: 2, max: 10, sign: 'positive-only',
      score: (c) => {
        const e = c.d.emaVelocity;
        if (!e) return 0;
        const reaccel = isLong(c) ? e.e9slope > 0 : e.e9slope < 0;
        if (!reaccel) return 0;
        return e.accelerating ? 10 : 6;
      } },

    // ── T3 · confluence (derived denominator 62, positives only) ──
    { id: 'fvgTarget', tier: 3, max: 12, sign: 'positive-only',
      score: (c) => {
        const f = c.d.fvg;
        if (!f?.priceInFVG) return 0;
        const pool = isLong(c) ? f.bullFVGs : f.bearFVGs;
        return pool?.length ? 12 : 0;
      } },

    { id: 'absorptionAtExtreme', tier: 3, max: 12, sign: 'positive-only',
      score: (c) => {
        const a = c.d.absorption;
        if (!a) return 0;
        const aligned = isLong(c) ? a.absorptionBull : a.absorptionBear;
        if (!aligned) return 0;
        // Only counts near the pullback extreme — absorption 14 bars ago
        // says nothing about this entry.
        const near = c.extreme && c.extreme.barsSince <= 3;
        return near ? 12 : 6;
      } },

    { id: 'discountZone', tier: 3, max: 10, sign: 'positive-only',
      score: (c) => {
        const p = c.d.premDisc;
        if (!p) return 0;
        return (isLong(c) ? p.inDiscount : p.inPremium) ? 10 : 0;
      } },

    { id: 'pocAlign', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        const p = c.d.poc;
        // `migrating` is a STRING — 'up' | 'down' | 'flat'. A truthiness
        // check passes 'flat' too, which is the opposite of what the
        // bucket means.
        if (!p || p.migrating === 'flat' || !p.migrating) return 0;
        return p.migrating === (isLong(c) ? 'up' : 'down') ? 8 : 0;
      } },

    { id: 'cvdAlign', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        const v = c.d.cvd;
        if (!v) return 0;
        // calcCVD emits 'up' | 'down', NOT 'bull' | 'bear'.
        return v.cvdDir === (isLong(c) ? 'up' : 'down') ? 8 : 0;
      } },

    { id: 'wyckoffPhase', tier: 3, max: 6, sign: 'positive-only',
      score: (c) => {
        const w = c.d.wyckoff;
        if (!w) return 0;
        return w.phase === (isLong(c) ? 'markup' : 'markdown') ? 6 : 0;
      } },

    { id: 'crossFresh', tier: 3, max: 6, sign: 'positive-only',
      score: (c) => {
        const x = c.d.crossEvents;
        if (!x) return 0;
        return (isLong(c) ? x.goldenCross : x.deathCross) ? 6 : 0;
      } },

    // Negative-only: excluded from the denominator by buildScenario, so
    // it can subtract but never inflate the achievable ceiling.
    // Extreme funding AGAINST continuation — crowded on the side of the
    // trade, which is when trend continuation gets liquidated.
    { id: 'fundingPenalty', tier: 3, max: -15, sign: 'negative-only',
      score: (c) => {
        const f = c.funding;
        if (typeof f !== 'number') return 0;   // optional channel absent
        const crowded = isLong(c) ? f : -f;    // positive = longs paying
        if (crowded > 0.001)  return -15;
        if (crowded > 0.0005) return -8;
        return 0;
      } },
  ],
});

export default S1;
