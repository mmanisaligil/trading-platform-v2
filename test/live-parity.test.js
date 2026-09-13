// ══════════════════════════════════════════════════════════════════
// TEST · live evaluator ≡ replay
//
// Every critical finding in the v0.8 audit was a seam where the panel fed the
// engine something the harness did not. This pins the v0.9 seam: for each
// bar, src/live/evaluate.js given ONLY what live would have (closed primary
// bars up to that bar, closed HTF bars up to its close) must produce the same
// eligibility, direction, vetoes, score and geometry as tools/harness/replay.js.
//
// Needs the local kline cache (data/ is git-ignored); skipped when absent —
// run `npm run fetch -- --symbols BTCUSDT --tfs 4h,1d --from 2025-01-01`.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { replay } from '../tools/harness/replay.js';
import { cachePath, readCache } from '../tools/lib/binance.js';
import { evaluate } from '../src/scenarios/contract.js';
import { analyzeBar, evaluateScenarios, AVAILABLE } from '../src/live/evaluate.js';
import { SCENARIOS } from '../src/scenarios/registry.js';

// Every contract scenario the panel can show — paper, parked and retired alike.
const ENTRIES = SCENARIOS.map(({ scenario, geometry }) => ({ scenario, geometry }));
const SYMBOL = 'BTCUSDT', TF = '4h', FROM = '2026-06-01', TO = '2026-09-01';
const haveCache = fs.existsSync(cachePath('perp', SYMBOL, TF)) && fs.existsSync(cachePath('perp', SYMBOL, '1d'));

const norm = (r) => ({
  eligible: r.eligible, reason: r.reason ?? null, dir: r.dir ?? null,
  vetoed: (r.vetoed ?? []).map(v => v.id), score: r.score ?? null,
  geo: r.geo ? { sl: r.geo.sl, tp1: r.geo.tp1 ?? null, tp2: r.geo.tp2, viable: r.geo.viable, anchor: r.geo.zone?.anchor ?? null } : null,
});

test('live evaluator reproduces replay bar for bar (BTCUSDT 4h, every registry scenario)', { skip: !haveCache && 'kline cache absent' }, async () => {
  // Reference: replay's own scoring seam, recording every scenario on every bar.
  const ref = [];
  const run = await replay({
    symbol: SYMBOL, tf: TF, from: FROM, to: TO, quiet: true,
    score: ({ d, cfg, htfData, regime, slice, funding, oi, ls }) => {
      const base = { d, cfg, tf: TF, regime, htfData, funding, oi, ls, assetClass: 'crypto_perp',
                     available: AVAILABLE, volumes: slice.map(k => parseFloat(k[7])) };
      return { perScenario: ENTRIES.map(({ scenario, geometry }) => {
        const r = evaluate(scenario, base, { score: true });
        return norm({ ...r, geo: r.eligible ? geometry(scenario.prepare(base, r.dir), cfg) : null });
      }) };
    },
    onRecord: (rec, { result }) => ref.push({ i: rec.i, perScenario: result.perScenario }),
  });
  assert.ok(ref.length > 400, `expected a full quarter of 4h bars, got ${ref.length}`);

  const htfAll = readCache('perp', SYMBOL, '1d');
  let eligibleSeen = 0;
  for (const { i, perScenario } of ref) {
    // Exactly what the live panel would hold at bar i's close.
    const klines = run.klines.slice(0, i + 1);
    const closeT = klines[i][6];
    const htfKlines = htfAll.filter(k => k[6] <= closeT);
    const state = { ...analyzeBar({ klines, tf: TF, htfKlines }), tf: TF };
    const live = evaluateScenarios(state, ENTRIES).map(norm);
    assert.deepEqual(live, perScenario, `divergence at bar ${new Date(run.klines[i][0]).toISOString()}`);
    eligibleSeen += live.filter(r => r.eligible).length;
  }
  assert.ok(eligibleSeen > 0, 'window should contain at least one eligible signal to make the geometry check meaningful');
});
