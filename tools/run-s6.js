// ══════════════════════════════════════════════════════════════════
// TOOL · S6 structure-break-&-retest run
//
//   node tools/run-s6.js --symbols BTCUSDT --tf 1h --from 2021-01-01
//   node tools/run-s6.js --symbols <9 majors> --tf 4h --from 2021-01-01 --entry limit --label S6R1
//
// S6 is veto-only; the run measures whether taking every eligible signal
// clears zero. The shared runner does the work; this file names S6's geometry
// and the labels specific to a break-retest (flipped-level stop, measured
// move). See tools/harness/run-veto-scenario.js and docs/S6-FINDINGS.md.
// ══════════════════════════════════════════════════════════════════

import { runVetoScenario } from './harness/run-veto-scenario.js';
import { S6 } from '../src/scenarios/s6-break-retest.js';
import { s6Geometry, MIN_REWARD_R } from '../src/scenarios/s6-geometry.js';

await runVetoScenario({
  code: 'S6',
  scenario: S6,
  geometry: s6Geometry,
  minRewardR: MIN_REWARD_R,
  entryLimitDesc: 'LIMIT rested at the flipped level — a passive retest (maker)',
  exitFixedDesc: 'measured-move target + beyond-flipped-level stop',
  perSymbolSplit: false,
});
