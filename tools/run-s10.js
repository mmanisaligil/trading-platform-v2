// ══════════════════════════════════════════════════════════════════
// TOOL · S10 trend-breakout run
//
//   node tools/run-s10.js --symbols BTCUSDT --tf 4h --from 2021-01-01
//   node tools/run-s10.js --symbols <9 majors> --tf 4h --from 2021-01-01 --label S10R1
//
// S10 defaults to a FIXED measured-move exit. The a-priori expectation was
// TRAIL (TSMOM rides the tail), but the backtest disagreed: on 4h, fixed
// (+0.055) beat trail (−0.016) and was far more robust (top trade 18% vs a
// 173%-of-total outlier). The tight channel stop + measured target is cleaner
// than a choppy e21 trail here. Pass --exit trail to see the contrast.
// See tools/harness/run-veto-scenario.js and docs/S10-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import { runVetoScenario } from './harness/run-veto-scenario.js';
import { S10 } from '../src/scenarios/s10-trend-breakout.js';
import { s10Geometry, MIN_REWARD_R } from '../src/scenarios/s10-geometry.js';

await runVetoScenario({
  code: 'S10',
  scenario: S10,
  geometry: s10Geometry,
  minRewardR: MIN_REWARD_R,
  defaultExit: 'fixed',   // fixed beat trail on the data (see header); --exit trail for the A/B
  entryLimitDesc: 'LIMIT rested at the broken channel edge — a retest (maker)',
  exitFixedDesc: 'measured-move target + broken-channel stop',
  perSymbolSplit: false,
});
