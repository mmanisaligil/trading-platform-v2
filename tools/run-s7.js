// ══════════════════════════════════════════════════════════════════
// TOOL · S7 exhaustion-reversal run
//
//   node tools/run-s7.js --symbols BTCUSDT --tf 4h --from 2021-01-01
//   node tools/run-s7.js --symbols <9 majors> --tf 1h --from 2021-01-01 --label S7R1
//
// S7 is veto-only; the run measures whether taking every eligible signal
// clears zero. The shared runner does the work; this file names S7's geometry
// and the labels specific to an exhaustion fade (exhaustion-extreme stop,
// mean target). See tools/harness/run-veto-scenario.js and docs/S7-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import { runVetoScenario } from './harness/run-veto-scenario.js';
import { S7 } from '../src/scenarios/s7-exhaustion-reversal.js';
import { s7Geometry, MIN_REWARD_R } from '../src/scenarios/s7-geometry.js';

await runVetoScenario({
  code: 'S7',
  scenario: S7,
  geometry: s7Geometry,
  minRewardR: MIN_REWARD_R,
  entryLimitDesc: 'LIMIT rested toward the exhaustion extreme — a further push (maker)',
  exitFixedDesc: 'mean-reversion target (POC/mid/e50) + beyond-exhaustion-extreme stop',
  perSymbolSplit: false,
});
