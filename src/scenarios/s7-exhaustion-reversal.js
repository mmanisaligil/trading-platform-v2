// ══════════════════════════════════════════════════════════════════
// SCENARIO · S7 — EXHAUSTION REVERSAL
//
//   "An extended move with decelerating momentum and stacked divergence is
//    distribution, not continuation."
//
// The theoretical mirror of S1, and the cleanest illustration of why a
// scenario beats a universal scorer: in S1, `distFromE21 > maxMove` is a
// STAND-DOWN (an over-extended trend is not a fresh pullback). In S7 the very
// same over-extension is the PRECONDITION. One number, opposite meanings,
// decided by which trade you are in — something a single blend cannot express.
//
// ── Direction fades the extended move ─────────────────────────────
// Price stretched far ABOVE its mean (e21) and exhausting → SHORT. Stretched
// far BELOW → LONG. Extension is measured in ATR (portable), not the engine's
// percent distFromE21 (which is not ATR-normalised — doc 7.3).
//
// ── Signal model — veto-only, from the outset ─────────────────────
// Seventh scenario under the precondition (AGENTS.md rule 1). Buckets telemetry.
//
// ── A declared gap ────────────────────────────────────────────────
// The doc's "ADX still rising" veto needs an ADX slope; analyze() emits only
// the current ADX, no history, so that veto is not implemented (it would need
// an engine change to expose an ADX series). The two backtestable vetoes —
// stacked divergence and a volume anomaly — carry the filter. See
// docs/S7-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import { buildScenario } from './contract.js';

export const S7_PARAMS = Object.freeze({
  minExtAtr:       2.0,    // the EXTENDED precondition — price ≥ this many ATR from e21
  strongExtAtr:    3.5,    // strongly extended (bucket tiering)
  minDivergences:  2,      // V1 — the doc's "require ≥ 2 concurrent" divergence rule
  minVolRatio:     1.5,    // V2 — exhaustion prints on a volume anomaly (climax)
  rangeLookback:   20,     // the exhaustion extreme (stop) and the mean target
});

const isLong = (c) => c.dir === 'LONG';

// Count regular (reversal) divergences present in the fade direction.
function divergenceCount(ctx) {
  const long = ctx.dir === 'LONG';
  let n = 0;
  if (long ? ctx.rsiDiv?.regBull  : ctx.rsiDiv?.regBear)  n++;
  if (long ? ctx.macdDiv?.regBull : ctx.macdDiv?.regBear) n++;
  if (long ? ctx.cvd?.cvdDivBull  : ctx.cvd?.cvdDivBear)  n++;
  return n;
}

export const S7 = buildScenario({
  id: 's7-exhaustion-reversal',
  label: 'Exhaustion Reversal',

  // 1h·4h·1d per the doc. A slow, structural reversal.
  timeframes:   ['1h', '4h', '1d'],
  assetClasses: ['crypto_perp', 'us_equity'],

  requires: ['klines'],
  optional: [],

  tierConfig: {
    structureThreshold: 0.50,
    weights: { high: [0.40, 0.35, 0.25], low: [0.45, 0.35, 0.20] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  },

  gates: null,
  shortDelta: null,
  signalModel: 'veto-only',
  // ── RETIRED — a proven negative edge (like S3) ────────────────────
  // Fading extended moves on crypto majors is a significant anti-edge on the
  // tested data: 4h nine-major −0.256 [−0.428, −0.061], 1h −0.232 [−0.339,
  // −0.109], WR ~16% (every symbol negative, SHORT worst — extended pumps
  // squeeze the fade). The trend persists more than it exhausts. WR this low
  // with a CI excluding zero leaves nothing for a gate to lift, so no
  // decide-s7-score and tradeable:false. The EXTENDED-inversion architecture
  // point still stands (S7 expresses a trade S1's blend cannot) — the trade
  // just does not pay here. See docs/S7-FINDINGS.md.
  tradeable: false,

  // Direction fades the extension. Not-extended ⇒ no exhaustion setup ⇒ no
  // signal (the EXTENDED precondition, resolved here so it is NO_DIRECTION,
  // distinct from a veto).
  resolveDirection: (base) => {
    const d = base.d;
    if (!(d.atr > 0) || !Number.isFinite(d.e21)) return null;
    const extAtr = Math.abs(d.price - d.e21) / d.atr;
    if (extAtr < S7_PARAMS.minExtAtr) return null;
    return d.price > d.e21 ? 'SHORT' : 'LONG';
  },

  prepare: (base, dir) => {
    const { d, cfg, tf, regime } = base;
    const long = dir === 'LONG';
    const n = d.highs.length;
    const L = S7_PARAMS.rangeLookback;
    const start = Math.max(0, n - 1 - L);

    let recentHigh = -Infinity, recentLow = Infinity;
    for (let i = start; i < n; i++) {
      if (d.highs[i] > recentHigh) recentHigh = d.highs[i];
      if (d.lows[i]  < recentLow)  recentLow  = d.lows[i];
    }

    // Mean the exhausted move reverts toward: POC, BB mid, or e50 — whichever
    // sits on the reversion side of price.
    const onReversionSide = (t) => Number.isFinite(t) && (long ? t > d.price : t < d.price);
    let target = null;
    for (const cand of [d.poc?.value, d.bb?.mid, d.e50]) {
      if (onReversionSide(cand)) { target = cand; break; }
    }

    const ctx = {
      d, cfg, tf, dir, regime,
      extAtr: Math.abs(d.price - d.e21) / d.atr,
      atr: d.atr, volRatio: d.volRatio,
      rsiDiv: d.rsiDiv, macdDiv: d.macdDiv, cvd: d.cvd,
      absorption: d.absorption, poc: d.poc, premDisc: d.premDisc, wyckoff: d.wyckoff,
      recentHigh, recentLow, target,
    };
    ctx.divergences = divergenceCount(ctx);
    return ctx;
  },

  // ── VETOES ───────────────────────────────────────────────────────
  vetoes: [
    // V1 — the doc's core: fewer than two concurrent divergence types. A
    // single divergence is noise; exhaustion is stacked.
    { id: 'V1', label: 'fewer than 2 divergences',
      test: (c) => !(c.divergences >= S7_PARAMS.minDivergences) },

    // V2 — no volume anomaly: real exhaustion/distribution prints on a volume
    // climax, not on quiet drift into the extreme.
    { id: 'V2', label: 'no volume anomaly',
      test: (c) => !(c.volRatio >= S7_PARAMS.minVolRatio) },
  ],

  // ── BUCKETS — telemetry only (veto-only scenario) ────────────────
  buckets: [
    // ── T1 · the exhaustion signature (denominator 30) ────────────
    { id: 'divergenceStack', tier: 1, max: 20, sign: 'positive-only',
      score: (c) => (c.divergences >= 3 ? 20 : c.divergences >= 2 ? 14 : 0) },

    { id: 'extensionMagnitude', tier: 1, max: 10, sign: 'positive-only',
      score: (c) => {
        if (c.extAtr >= S7_PARAMS.strongExtAtr) return 10;
        if (c.extAtr >= S7_PARAMS.minExtAtr)    return 6;
        return 0;
      } },

    // ── T2 · distribution footprint (denominator 25) ──────────────
    { id: 'absorptionExhaust', tier: 2, max: 15, sign: 'positive-only',
      score: (c) => {
        const a = c.absorption;
        if (!a) return 0;
        return (isLong(c) ? a.absorptionBull : a.absorptionBear) ? 15 : 0;
      } },

    // POC migrating AGAINST the move: value not following price into the
    // extreme is the distribution tell.
    { id: 'pocAgainstMove', tier: 2, max: 10, sign: 'positive-only',
      score: (c) => {
        const p = c.poc;
        if (!p) return 0;
        // SHORT fades an up-move; value migrating DOWN (pocBear) confirms.
        return (isLong(c) ? p.pocBull : p.pocBear) ? 10 : 0;
      } },

    // ── T3 · location (denominator 20) ────────────────────────────
    { id: 'premDiscExtreme', tier: 3, max: 12, sign: 'positive-only',
      score: (c) => {
        const pd = c.premDisc;
        if (!pd) return 0;
        return (isLong(c) ? pd.inDiscount : pd.inPremium) ? 12 : 0;
      } },

    { id: 'wyckoffPhase', tier: 3, max: 8, sign: 'positive-only',
      score: (c) => {
        const ph = c.wyckoff?.phase;
        if (!ph) return 0;
        const want = isLong(c) ? 'accumulation' : 'distribution';
        return ph === want ? 8 : 0;
      } },
  ],
});

export default S7;
