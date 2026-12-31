// ══════════════════════════════════════════════════════════════════
// TOOL · S3 range-mean-reversion run
//
//   node tools/run-s3.js --symbols BTCUSDT --tf 1h --from 2020-01-01
//   node tools/run-s3.js --symbols <9 alts> --tf 15m --from 2021-01-01 --entry market --label S3R5
//
// S3 is veto-only, so the run measures whether taking every eligible signal
// clears zero. The shared runner does the work; this file names S3's
// geometry and the labels specific to a reversion (beyond-boundary stop,
// value target), and turns ON the per-symbol split — S3's edge is
// liquidity-conditioned (fade illiquid alts, not liquid majors) and the
// cross-sectional veto that expresses that cannot run in single-symbol
// replay, so the per-symbol E[R] is its honest stand-in. See
// tools/harness/run-veto-scenario.js and docs/S3-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import { runVetoScenario } from './harness/run-veto-scenario.js';
import { S3 } from '../src/scenarios/s3-range-mean-reversion.js';
import { s3Geometry, MIN_REWARD_R } from '../src/scenarios/s3-geometry.js';

await runVetoScenario({
  code: 'S3',
  scenario: S3,
  geometry: s3Geometry,
  minRewardR: MIN_REWARD_R,
  entryLimitDesc: 'LIMIT rested at the boundary — a retest (maker)',
  exitFixedDesc: 'value target (POC/mid) + beyond-boundary stop',
  perSymbolSplit: true,
});
