// Statistics over a list of trades: the backtests and the panel's Paper Book use the same ones.  (pure)

/**
 * Bootstrap confidence interval for the mean.
 *
 * ── Why this and not the standard error ───────────────────────────
 * Trend-following R distributions are violently skewed: [measured] on
 * the 4h pooled run, ONE trade of +46.5R is 48% of the +97.7R total, and
 * the top five sum to 129% of it. The mean's standard error assumes
 * something roughly symmetric and badly understates the uncertainty when
 * a handful of observations carry the result. Resampling makes the
 * dependence visible: if the interval spans zero, the "edge" is a
 * statement about those few trades, not about the strategy.
 *
 * Seeded and deterministic, so a run is reproducible.
 */
export function bootstrapCI(values, iters = 2000, seed = 12345) {
  const n = values.length;
  if (n < 2) return null;
  let x = seed >>> 0;
  const rand = () => {                       // xorshift32
    x ^= x << 13; x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5;  x >>>= 0;
    return x / 4294967296;
  };
  const means = new Array(iters);
  for (let b = 0; b < iters; b++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += values[(rand() * n) | 0];
    means[b] = s / n;
  }
  means.sort((a, b) => a - b);
  return {
    lo: +means[Math.floor(iters * 0.025)].toFixed(3),
    hi: +means[Math.floor(iters * 0.975)].toFixed(3),
  };
}

/**
 * summarize(trades) → aggregate stats
 *
 * Expectancy is in R and is the number that decides a gate. Win rate is
 * reported because it is asked for, not because it decides anything: a
 * 35%-WR trend strategy with a long tail beats a 65%-WR one that clips
 * every winner, which is precisely S1's expected shape.
 */
export function summarize(trades) {
  const n = trades.length;
  if (!n) return { n: 0 };

  const rs = trades.map(t => t.R);
  const wins = rs.filter(r => r > 0);
  const losses = rs.filter(r => r <= 0);
  const total = rs.reduce((s, r) => s + r, 0);
  const mean = total / n;
  const sd = Math.sqrt(rs.reduce((s, r) => s + (r - mean) ** 2, 0) / n);

  const byReason = {};
  for (const t of trades) byReason[t.reason] = (byReason[t.reason] ?? 0) + 1;

  const sorted = [...rs].sort((a, b) => a - b);

  return {
    n,
    winRate: +(wins.length / n * 100).toFixed(1),
    expectancyR: +mean.toFixed(3),
    totalR: +total.toFixed(1),
    avgWinR: wins.length ? +(wins.reduce((s, r) => s + r, 0) / wins.length).toFixed(2) : 0,
    avgLossR: losses.length ? +(losses.reduce((s, r) => s + r, 0) / losses.length).toFixed(2) : 0,
    profitFactor: losses.length
      ? +(wins.reduce((s, r) => s + r, 0) / Math.abs(losses.reduce((s, r) => s + r, 0))).toFixed(2)
      : null,
    sdR: +sd.toFixed(2),
    // Standard error on expectancy — the honest read on whether a
    // decile's expectancy is a signal or a small sample.
    seR: +(sd / Math.sqrt(n)).toFixed(3),
    ci95: bootstrapCI(rs),
    // Share of total R carried by the single best trade. A strategy whose
    // result rests on one observation has not been demonstrated.
    topTradeShare: total !== 0 ? +(Math.max(...rs) / total).toFixed(3) : null,
    medianR: +sorted[n >> 1].toFixed(2),
    bestR: +sorted[n - 1].toFixed(2),
    worstR: +sorted[0].toFixed(2),
    avgBars: Math.round(trades.reduce((s, t) => s + t.bars, 0) / n),
    byReason,
  };
}
