// ══════════════════════════════════════════════════════════════════
// TOOL · S5 positioning-unwind run
//
//   node tools/fetch-funding.js --symbols BTCUSDT --from 2021-01-01   # first
//   node tools/run-s5.js --symbols BTCUSDT --tf 4h --from 2021-01-01
//   node tools/run-s5.js --symbols <9 majors> --tf 1h --from 2021-01-01 --label S5R1
//
// S5 needs funding, which lives OUTSIDE analyze() — so this wrapper hands the
// shared runner a per-symbol funding provider (loaded from the funding cache
// tools/fetch-funding.js writes). A symbol with no funding cache is skipped
// LOUDLY: a positioning scenario without positioning data is no signal (the
// doc's note #2). See docs/S5-FINDINGS.md and tools/harness/run-veto-scenario.js.
// ══════════════════════════════════════════════════════════════════

import { runVetoScenario } from './harness/run-veto-scenario.js';
import { loadFunding } from './harness/positioning.js';
import { S5 } from '../src/scenarios/s5-positioning-unwind.js';
import { s5Geometry, MIN_REWARD_R } from '../src/scenarios/s5-geometry.js';

await runVetoScenario({
  code: 'S5',
  scenario: S5,
  geometry: s5Geometry,
  minRewardR: MIN_REWARD_R,
  entryLimitDesc: 'LIMIT rested toward the crowd’s extreme — a further push (maker)',
  exitFixedDesc: 'mean-reversion target (POC/mid/e50) + beyond-crowd-extreme stop',
  perSymbolSplit: true,
  providers: (symbol) => {
    const f = loadFunding(symbol);
    return f ? { funding: f.provider } : null;   // null ⇒ skip (no positioning data)
  },
});
