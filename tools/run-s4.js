// ══════════════════════════════════════════════════════════════════
// TOOL · S4 liquidity-sweep-reversal run
//
//   node tools/run-s4.js --symbols BTCUSDT --tf 15m --from 2021-01-01
//   node tools/run-s4.js --symbols BTCUSDT,ETHUSDT,SOLUSDT --tf 1h --from 2020-01-01 --entry limit --label S4R1
//
// S4 is veto-only, so the run measures whether taking every eligible signal
// clears zero. The shared runner does the work; this file names S4's
// geometry and the labels specific to a sweep reversal (sweep-wick stop,
// opposite-pool target). Per-symbol split is on: absorption/order-flow edges
// plausibly differ by liquidity, so keep the by-symbol read visible. See
// tools/harness/run-veto-scenario.js and docs (S4-FINDINGS.md when it lands).
// ══════════════════════════════════════════════════════════════════

import { runVetoScenario } from './harness/run-veto-scenario.js';
import { S4 } from '../src/scenarios/s4-liquidity-sweep.js';
import { s4Geometry, MIN_REWARD_R } from '../src/scenarios/s4-geometry.js';

await runVetoScenario({
  code: 'S4',
  scenario: S4,
  geometry: s4Geometry,
  minRewardR: MIN_REWARD_R,
  entryLimitDesc: 'LIMIT rested at the reclaimed level — a retest (maker)',
  exitFixedDesc: 'opposite-pool target + beyond-sweep-wick stop',
  perSymbolSplit: true,
});
