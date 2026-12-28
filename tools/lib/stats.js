// ══════════════════════════════════════════════════════════════════
// TOOLS · RANKING STATISTICS   (pure)
//
// Shared by tools/analyze-ranking.js and tools/decide-s{1,3,4}-score.js. The
// numbers in docs/S1-SCORING-DECISION.md, docs/S3-FINDINGS.md and
// docs/S4-FINDINGS.md came from these functions, so a change here changes
// published results. test/tools-lib.test.js pins them.
// ══════════════════════════════════════════════════════════════════

/** Arithmetic mean; 0 for an empty array. (tools/stat-harden.js keeps its own: NaN when empty.) */
export const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/**
 * Spearman rank correlation, e.g. between a scoring and realized R.
 *
 * Rank correlation, not Pearson: we do not care whether score and R are
 * linearly related, only whether ranking by score orders the outcomes.
 * That is exactly what a gate does — it cuts the ranking somewhere.
 */
export function spearman(xs, ys) {
  const rank = (a) => {
    const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    const r = new Array(a.length);
    for (let i = 0; i < idx.length;) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const avg = (i + j) / 2 + 1;              // average rank for ties
      for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs), ry = rank(ys);
  const mx = mean(rx), my = mean(ry);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < rx.length; i++) {
    num += (rx[i] - mx) * (ry[i] - my);
    dx += (rx[i] - mx) ** 2;
    dy += (ry[i] - my) ** 2;
  }
  return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}

/**
 * Paired-bootstrap CI on (E[R | kept] − E[R | all]).
 *
 * The kept set is a SUBSET of the full population, so the two means are
 * not independent and an unpaired two-sample test would overstate the
 * evidence. Instead: resample the full population with replacement; in
 * each draw recompute the gate on the resampled scores, take the kept
 * subset by the SAME percentile rule, and record kept-mean − all-mean.
 * The CI is over that difference. If it excludes zero, gating adds value
 * beyond what reshuffling the same trades would produce by chance.
 *
 * `seed` is required: each decide-* tool has its own, and its published CI
 * depends on it.
 */
export function gateLiftCI(scores, R, keepFrac, { seed, iters = 3000 }) {
  if (!Number.isInteger(seed)) throw new Error('gateLiftCI needs an integer seed');
  const n = R.length;
  let x = seed >>> 0;
  const rand = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const diffs = [];
  const keepN = Math.max(1, Math.round(n * keepFrac));
  for (let b = 0; b < iters; b++) {
    const sc = new Array(n), rr = new Array(n);
    for (let i = 0; i < n; i++) { const k = (rand() * n) | 0; sc[i] = scores[k]; rr[i] = R[k]; }
    const order = sc.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]).map(([, i]) => i); // desc
    const kept = order.slice(0, keepN);
    diffs.push(mean(kept.map(i => rr[i])) - mean(rr));
  }
  diffs.sort((a, b) => a - b);
  return {
    lo: +diffs[Math.floor(iters * 0.025)].toFixed(3),
    hi: +diffs[Math.floor(iters * 0.975)].toFixed(3),
    mid: +mean(diffs).toFixed(3),
  };
}
