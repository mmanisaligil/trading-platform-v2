// ══════════════════════════════════════════════════════════════════
// SCENARIOS · CONTRACT
//
// A scenario is a scoring REGIME, not a bonus. It owns its bucket list,
// its tier weights, its vetoes, its gates and its trade geometry.
//
// Two layers, deliberately separated (see the v0.9 design doc §5.1):
//
//   ELIGIBILITY — cheap, uncalibrated, runs for ALL scenarios.
//                 Boolean vetoes against an already-computed `d`.
//   SCORING     — calibrated and gated, runs for the ACTIVE scenario only.
//
// The expensive call is analyze(); it happens once per (pair, TF, bar)
// regardless of how many scenarios exist. Evaluating eligibility for all
// seven is a rounding error next to it.
//
// ── Two audit findings are fixed structurally here ────────────────
// H-04  Denominators are DERIVED by summing declared bucket maxima.
//       A hand-maintained constant can no longer drift from the code
//       that produces the numbers, because there is no constant.
// C-03  Every bucket declares its bound, and every returned value is
//       checked against it. A bucket reading a field name the engine
//       does not emit produces NaN and throws here, instead of
//       silently scoring 0 forever.
// ══════════════════════════════════════════════════════════════════

/** Eligibility outcomes. Anything other than ELIGIBLE means no trade. */
export const INELIGIBLE = {
  TIMEFRAME:      'timeframe-not-supported',
  ASSET_CLASS:    'asset-class-not-supported',
  MISSING_DATA:   'required-data-absent',
  NO_DIRECTION:   'no-direction-resolved',
  DIRECTION_OFF:  'direction-not-traded',
  VETOED:         'vetoed',
};

/** How a scenario turns eligibility + score into a signal state. */
export const SIGNAL_MODEL = {
  SCORE_GATED: 'score-gated',   // score must clear a calibrated gate to trigger
  VETO_ONLY:   'veto-only',     // eligibility IS the signal; score is telemetry
};

/**
 * buildScenario(def) → frozen scenario
 *
 * Validates the declaration and derives the tier denominators. Anything
 * malformed throws HERE, at module load, rather than producing a quietly
 * wrong score at bar 40,000 of a backtest.
 */
export function buildScenario(def) {
  const err = (m) => { throw new Error(`[scenario:${def.id ?? '?'}] ${m}`); };

  if (!def.id)    err('missing id');
  if (!def.label) err('missing label');
  if (!Array.isArray(def.timeframes)   || !def.timeframes.length)   err('timeframes must be a non-empty array');
  if (!Array.isArray(def.assetClasses) || !def.assetClasses.length) err('assetClasses must be a non-empty array');
  if (!Array.isArray(def.requires))  err('requires must be an array (use [] for none)');
  if (!Array.isArray(def.vetoes))    err('vetoes must be an array');
  if (!Array.isArray(def.buckets) || !def.buckets.length) err('buckets must be a non-empty array');
  if (typeof def.resolveDirection !== 'function') err('resolveDirection must be a function');
  if (typeof def.prepare !== 'function')          err('prepare must be a function');

  const seenBucket = new Set();
  for (const b of def.buckets) {
    if (!b.id)                       err('bucket missing id');
    if (seenBucket.has(b.id))        err(`duplicate bucket id "${b.id}"`);
    seenBucket.add(b.id);
    if (![1, 2, 3].includes(b.tier)) err(`bucket "${b.id}" tier must be 1, 2 or 3`);
    if (typeof b.max !== 'number' || b.max === 0) err(`bucket "${b.id}" needs a non-zero numeric max`);
    if (typeof b.score !== 'function')            err(`bucket "${b.id}" needs a score(ctx) function`);
    if (b.sign && !['positive-only', 'negative-only'].includes(b.sign)) {
      err(`bucket "${b.id}" sign must be 'positive-only' or 'negative-only'`);
    }
    if (b.sign === 'negative-only' && b.max > 0) {
      err(`bucket "${b.id}" is negative-only so max must be negative (got ${b.max})`);
    }
  }

  const seenVeto = new Set();
  for (const v of def.vetoes) {
    if (!v.id)                    err('veto missing id');
    if (seenVeto.has(v.id))       err(`duplicate veto id "${v.id}"`);
    seenVeto.add(v.id);
    if (typeof v.test !== 'function') err(`veto "${v.id}" needs a test(ctx) function`);
  }

  // ── H-04 FIX: denominators derived, never declared ──────────────
  // negative-only buckets are penalties, not opportunities — they are
  // excluded from the denominator (they can subtract but never add).
  const denominators = { t1: 0, t2: 0, t3: 0 };
  for (const b of def.buckets) {
    if (b.sign === 'negative-only') continue;
    denominators[`t${b.tier}`] += Math.abs(b.max);
  }
  for (const t of ['t1', 't2', 't3']) {
    if (denominators[t] === 0) err(`tier ${t} has no scoring buckets — remove the tier or add one`);
  }

  const tierConfig = def.tierConfig ?? {
    structureThreshold: 0.50,
    weights: { high: [0.55, 0.30, 0.15], low: [0.70, 0.20, 0.10] },
    negPenalty: { t2: 1.3, t3: 1.8 },
  };

  // Gates stay null until a calibration run produces them. Scoring still
  // runs and reports a score; it simply refuses to claim a signal state.
  // This is what stops an open-gate run's temporary value from being
  // committed as config — the failure mode that recurred v7.1 → v8.1.
  const gates = def.gates ?? null;
  if (gates) {
    for (const tf of def.timeframes) {
      if (typeof gates[tf] !== 'number') err(`gates declared but missing timeframe "${tf}"`);
    }
  }

  // ── Signal model ────────────────────────────────────────────────
  // Default is score-gated, the architecture's original assumption. A
  // scenario may instead declare itself veto-only when a decide-*-score
  // experiment has shown its gate does not beat taking every eligible
  // signal (S1 is the first — see docs/S1-SCORING-DECISION.md). A
  // veto-only scenario must NOT also declare gates: that would be two
  // contradictory signal definitions, and the failure mode this project
  // keeps rediscovering is exactly a stray gate number that still bites.
  const signalModel = def.signalModel ?? SIGNAL_MODEL.SCORE_GATED;
  if (!Object.values(SIGNAL_MODEL).includes(signalModel)) {
    err(`signalModel must be one of ${Object.values(SIGNAL_MODEL).join(' | ')} (got "${signalModel}")`);
  }
  if (signalModel === SIGNAL_MODEL.VETO_ONLY && gates) {
    err('a veto-only scenario must not declare gates — the score does not gate it');
  }

  // ── Traded directions ───────────────────────────────────────────
  // Optional allowlist. Absent = both directions trade (the prior
  // behaviour). Declaring ['LONG'] makes a resolved SHORT ineligible at
  // the eligibility layer — a scenario-design decision, distinct from a
  // shortDelta, which only shifts a gate.
  const directions = def.directions ?? null;
  if (directions) {
    if (!Array.isArray(directions) || !directions.length) err('directions, if declared, must be a non-empty array');
    for (const dr of directions) {
      if (!['LONG', 'SHORT'].includes(dr)) err(`directions entries must be "LONG" or "SHORT" (got "${dr}")`);
    }
  }

  // ── Tradeable ───────────────────────────────────────────────────
  // Default true. A scenario set FALSE has been built, measured, and shown
  // to be a negative edge (S3 is the first — docs/S3-SCORING-DECISION.md).
  // Its eligibility and geometry still compute, so it stays measurable in a
  // backtest, but scoring never lets it claim a tradeable TRIGGERED state:
  // it reports RETIRED instead. This makes "do not trade this proven loser"
  // a property of the code, not a note in a doc that a live consumer could
  // miss — the same discipline as gates staying null.
  const tradeable = def.tradeable ?? true;
  if (typeof tradeable !== 'boolean') err('tradeable, if declared, must be a boolean');

  return Object.freeze({
    ...def,
    denominators,
    tierConfig,
    gates,
    signalModel,
    directions,
    tradeable,
    shortDelta: def.shortDelta ?? null,
    optional: def.optional ?? [],
  });
}

/**
 * checkEligibility(scenario, base) → { eligible, reason?, dir?, ctx?, vetoed[] }
 *
 * The cheap layer. Runs for every scenario, every bar. No scoring, no gates.
 * base: { d, cfg, tf, htfData, assetClass, available:Set<string>, funding }
 */
export function checkEligibility(scenario, base) {
  if (!scenario.timeframes.includes(base.tf)) {
    return { eligible: false, reason: INELIGIBLE.TIMEFRAME, vetoed: [] };
  }
  if (base.assetClass && !scenario.assetClasses.includes(base.assetClass)) {
    return { eligible: false, reason: INELIGIBLE.ASSET_CLASS, vetoed: [] };
  }

  // Declared data contract. A scenario whose required channel the market
  // profile cannot supply is ineligible LOUDLY — it does not silently
  // degrade into a scenario scoring zeros.
  if (base.available) {
    const missing = scenario.requires.filter(r => !base.available.has(r));
    if (missing.length) {
      return { eligible: false, reason: INELIGIBLE.MISSING_DATA, missing, vetoed: [] };
    }
  }

  const dir = scenario.resolveDirection(base);
  if (!dir) return { eligible: false, reason: INELIGIBLE.NO_DIRECTION, vetoed: [] };

  // A direction the scenario does not trade fails here — before any
  // veto or scoring work. The direction was resolved (there IS a trend),
  // the scenario simply declines that side. That is a distinct outcome
  // from "no direction", so it reports its own reason.
  if (scenario.directions && !scenario.directions.includes(dir)) {
    return { eligible: false, reason: INELIGIBLE.DIRECTION_OFF, dir, vetoed: [] };
  }

  const ctx = scenario.prepare(base, dir);

  const vetoed = [];
  for (const v of scenario.vetoes) {
    let fired;
    try {
      fired = v.test(ctx);
    } catch (e) {
      // A veto that throws is treated as FIRING. Failing closed is the
      // only safe default — a broken precondition check must never be
      // read as "precondition satisfied".
      fired = true;
      vetoed.push({ id: v.id, label: v.label ?? v.id, error: e.message });
      continue;
    }
    if (fired) vetoed.push({ id: v.id, label: v.label ?? v.id });
  }

  if (vetoed.length) {
    return { eligible: false, reason: INELIGIBLE.VETOED, dir, ctx, vetoed };
  }
  return { eligible: true, dir, ctx, vetoed: [] };
}

/**
 * scoreScenario(scenario, ctx) → { score, buckets, tiers, state, gated }
 *
 * The calibrated layer. Only ever called for the ACTIVE scenario.
 * Assumes eligibility already passed.
 */
export function scoreScenario(scenario, ctx) {
  const buckets = {};
  const raw = { t1: 0, t2: 0, t3: 0 };

  for (const b of scenario.buckets) {
    let v = b.score(ctx);

    // ── C-03 FIX: a bucket reading a field the engine does not emit
    // produces NaN here and stops the run, rather than scoring 0 forever.
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error(
        `[scenario:${scenario.id}] bucket "${b.id}" returned ${v} — ` +
        `expected a finite number. Check the field names it reads against analyze() output.`
      );
    }

    const lo = b.sign === 'positive-only' ? 0 : -Math.abs(b.max);
    const hi = b.sign === 'negative-only' ? 0 :  Math.abs(b.max);
    if (v < lo || v > hi) {
      throw new Error(
        `[scenario:${scenario.id}] bucket "${b.id}" returned ${v}, outside its declared bound [${lo}, ${hi}]. ` +
        `Either the scoring is wrong or max is misdeclared.`
      );
    }

    buckets[b.id] = v;
    raw[`t${b.tier}`] += v;
  }

  const { denominators: den, tierConfig: tc } = scenario;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

  const t1Norm    = clamp(raw.t1 / den.t1, -0.5, 1.0);
  const t2NormRaw = clamp(raw.t2 / den.t2, -0.5, 1.0);
  const t3NormRaw = clamp(raw.t3 / den.t3, -0.5, 1.0);
  const t2Norm    = t2NormRaw >= 0 ? t2NormRaw : t2NormRaw * tc.negPenalty.t2;
  const t3Norm    = t3NormRaw >= 0 ? t3NormRaw : t3NormRaw * tc.negPenalty.t3;

  const structurePasses = t1Norm >= tc.structureThreshold;
  const [w1, w2, w3] = structurePasses ? tc.weights.high : tc.weights.low;

  const blended = (t1Norm * w1) + (t2Norm * w2) + (t3Norm * w3);
  const score = clamp(Math.round(blended * 100), 0, 100);

  // ── Gate ────────────────────────────────────────────────────────
  // No confCap. In v0.8 that was a second, undocumented gate (audit H-02)
  // patching a universal scorer's weak-direction problem. Vetoes now do
  // that job explicitly, so a second implicit ceiling would double-gate.
  let state, gated = false, gateValue = null;
  if (scenario.signalModel === SIGNAL_MODEL.VETO_ONLY) {
    // Eligibility already passed (scoreScenario only runs on an eligible
    // ctx), so a veto-only scenario is triggered by definition. The score
    // above is retained as telemetry — it describes the trade, it does not
    // decide it. See docs/S1-SCORING-DECISION.md.
    state = 'TRIGGERED';
    gated = true;
  } else if (!scenario.gates) {
    state = 'UNCALIBRATED';
  } else {
    gateValue = scenario.gates[ctx.tf];
    if (ctx.dir === 'SHORT' && typeof scenario.shortDelta === 'number') {
      gateValue += scenario.shortDelta;
    }
    gated = score >= gateValue;
    state = gated ? 'TRIGGERED' : 'ARMED';
  }

  // A retired scenario (proven a negative edge) never claims a tradeable
  // TRIGGERED state — it reports RETIRED. Everything above still ran, so the
  // score and tiers remain available as telemetry for re-measurement.
  if (!scenario.tradeable && state === 'TRIGGERED') { state = 'RETIRED'; gated = false; }

  return {
    score,
    state,
    gated,
    gateValue,
    buckets,
    tiers: {
      raw,
      denominators: den,
      t1Norm: +t1Norm.toFixed(4),
      t2Norm: +t2Norm.toFixed(4),
      t3Norm: +t3Norm.toFixed(4),
      structurePasses,
      weights: [w1, w2, w3],
      blended: +blended.toFixed(4),
    },
  };
}

/**
 * evaluate(scenario, base, opts) → full result
 * opts.score — compute the scored layer too (active scenario only).
 */
export function evaluate(scenario, base, { score = false } = {}) {
  const el = checkEligibility(scenario, base);
  const out = {
    id: scenario.id,
    label: scenario.label,
    eligible: el.eligible,
    reason: el.reason ?? null,
    dir: el.dir ?? null,
    vetoed: el.vetoed,
  };
  if (!el.eligible || !score) return out;
  return { ...out, ...scoreScenario(scenario, el.ctx) };
}
