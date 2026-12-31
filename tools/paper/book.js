// ══════════════════════════════════════════════════════════════════
// PAPER · THE BOOK   (pre-registered — see docs/PAPER-TEST-PROTOCOL.md)
//
// Everything that decides what goes on the forward paper book is declared
// HERE, frozen, and fingerprinted. The forward window starts at `start`: the
// first bar after the scenario code and the protocol were committed
// (2026-09-03) — no bar from `start` onward was seen by any analysis in this
// project when these rules were fixed.
//
// ── Why a fingerprint ─────────────────────────────────────────────
// A paper test is only worth anything if the rules cannot move after the data
// arrives. The ledger stores a hash of every source file that can change a
// signal, a fill, or an R (engine, scenarios, geometry, simulator, replay,
// regime tagging, funding charge, this config). tools/paper-run.js refuses to
// update the ledger when it changes, unless the change is accepted with a
// written reason — the same discipline as the golden master, applied to the
// forward book.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { S1 } from '../../src/scenarios/s1-trend-continuation.js';
import { s1Geometry } from '../../src/scenarios/s1-geometry.js';
import { S2 } from '../../src/scenarios/s2-compression-breakout.js';
import { s2Geometry } from '../../src/scenarios/s2-geometry.js';
import { COST_DEFAULTS } from '../harness/simulator.js';
import { PAPER_RULE, WINDOW_DAYS } from './ledger.js';

export const ROOT = path.resolve(fileURLToPath(import.meta.url), '../../..');

export const PAPER_BOOK = Object.freeze({
  id: 'paper-v1',
  start: '2026-09-04',                      // first forward bar (UTC midnight)
  protocol: 'docs/PAPER-TEST-PROTOCOL.md',
  // The nine-major universe every WF run used.
  symbols: Object.freeze(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT',
                          'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'DOGEUSDT']),
  windowDays: WINDOW_DAYS,
  rule: PAPER_RULE,
  // Each sleeve is its WF-* backtest config verbatim. No regime gate on either:
  // the S1 trend gate was measured and HURT (docs/PORTFOLIO-FINDINGS.md), so
  // every trade is tagged with its regime and the lens is applied at review
  // time, never as a filter (Amendment 1 in the protocol).
  sleeves: Object.freeze([
    Object.freeze({
      code: 'S2', role: 'core', scenario: S2, geometry: s2Geometry,
      tf: '4h', entry: 'market', exit: 'fixed',
      reference: 0.23,
      referenceSource: 'WF-S2 full-sample E[R] 2021→2026-08 (docs/PAPER-TEST-PROTOCOL.md)',
    }),
    Object.freeze({
      code: 'S1', role: 'overlay', scenario: S1, geometry: s1Geometry,
      tf: '4h', entry: 'limit', exit: 'fixed',
      reference: 0.05,
      referenceSource: 'WF-S1 E[R] after funding, 0.073 → 0.051 (docs/COST-MODELING-FINDINGS.md)',
    }),
  ]),
});

/** Every file whose change could alter a signal, a fill, or an R on the book. */
export function frozenSources() {
  const core = fs.readdirSync(path.join(ROOT, 'src/core'))
    .filter(f => f.endsWith('.js')).sort().map(f => `src/core/${f}`);
  return [
    ...core,
    'src/config/opts.js', 'src/config/tfc.js', 'src/config/costs.js',
    'src/scenarios/contract.js',
    'src/scenarios/s1-trend-continuation.js', 'src/scenarios/s1-geometry.js',
    'src/scenarios/s2-compression-breakout.js', 'src/scenarios/s2-geometry.js',
    'tools/harness/replay.js', 'tools/harness/simulator.js',
    'tools/harness/htf-align.js', 'tools/harness/regime-layer.js',
    'tools/lib/funding.js', 'src/live/regime-tag.js', 'src/paper/book-state.js', 'src/paper/summary.js',
    'tools/paper/book.js', 'tools/paper/engine.js', 'tools/paper/ledger.js',
  ];
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

/**
 * bookFingerprint() → { hash, sources: { path: sha256 } }
 * Line endings are normalised so a CRLF checkout does not read as a change.
 */
export function bookFingerprint(book = PAPER_BOOK) {
  const sources = {};
  for (const rel of frozenSources()) {
    sources[rel] = sha(fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n'));
  }
  const config = {
    id: book.id, start: book.start, symbols: book.symbols, windowDays: book.windowDays, rule: book.rule,
    costs: COST_DEFAULTS,
    sleeves: book.sleeves.map(s => ({ code: s.code, scenario: s.scenario.id, tf: s.tf, entry: s.entry, exit: s.exit, reference: s.reference })),
  };
  const hash = sha(JSON.stringify({ config, sources }));
  return { hash, sources };
}
