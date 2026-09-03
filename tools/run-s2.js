// ══════════════════════════════════════════════════════════════════
// TOOL · S2 compression-breakout run
//
//   node tools/run-s2.js --symbols BTCUSDT --tf 1h --from 2020-01-01
//   node tools/run-s2.js --symbols BTCUSDT,ETHUSDT,SOLUSDT --tf 4h --from 2020-01-01 --entry limit --label S2R2
//
// S2 is veto-only, so the run measures the one thing that decides a
// veto-only scenario: does taking every eligible signal clear zero? All the
// machinery lives in the shared runner; this file only names S2's geometry
// and the labels specific to a breakout (broken-level stop, measured move).
// See tools/harness/run-veto-scenario.js.
// ══════════════════════════════════════════════════════════════════

import { runVetoScenario } from './harness/run-veto-scenario.js';
import { S2 } from '../src/scenarios/s2-compression-breakout.js';
import { s2Geometry, MIN_REWARD_R } from '../src/scenarios/s2-geometry.js';

await runVetoScenario({
  code: 'S2',
  scenario: S2,
  geometry: s2Geometry,
  minRewardR: MIN_REWARD_R,
  entryLimitDesc: 'LIMIT rested at the broken level — a retest (maker)',
  exitFixedDesc: 'measured-move target + break-level stop',
  perSymbolSplit: false,
});
