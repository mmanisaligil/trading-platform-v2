// ══════════════════════════════════════════════════════════════════
// GOLDEN MASTER — shared fixture definitions
//
// Imported by BOTH golden-capture.js (runs the legacy v8.2.0 engine
// through a vm sandbox) and golden-verify.js (runs the new ESM core).
// Whatever differs between those two runs is a behaviour change.
//
// Everything here MUST be deterministic. No Date.now(), no Math.random(),
// no network. Same inputs → same bytes, forever.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// The older versions sit beside the main checkout, in trading-platform/legacy/.
// Walk up to find them, so this also works in a worktree (.claude/worktrees/*),
// which sits deeper than the main checkout.
function findLegacyDir() {
  const start = path.dirname(fileURLToPath(import.meta.url));
  for (let dir = start; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'legacy');
    if (fs.existsSync(path.join(candidate, 'v0.8/v8.2.0/engine.js'))) return candidate;
    if (path.dirname(dir) === dir) return path.resolve(start, '../../legacy');
  }
}
const LEGACY_DIR = findLegacyDir();

// Cached kline archive lives outside this repo (it is large and regenerable).
// Override with GOLDEN_DATA_DIR if it moves.
export const DATA_DIR = process.env.GOLDEN_DATA_DIR
  || path.join(LEGACY_DIR, '01 - Engine Backtesting v2/historical-data');

// Legacy engine under test during capture.
export const LEGACY_ENGINE = process.env.GOLDEN_LEGACY_ENGINE
  || path.join(LEGACY_DIR, 'v0.8/v8.2.0/engine.js');

// ── ANALYZE OPTION SETS ───────────────────────────────────────────
// Three profiles, so the conditional/null detector paths are all locked in.
export const OPT_SETS = {
  // What panel.js actually runs (PANEL_OPTS)
  panel: {
    useEMA200: true, useStructure: true, useDivergence: true, useSqueeze: true,
    useCrossEvents: true, useWyckoff: true, useCVD: true, useAbsorption: true, useVWAP: true,
  },
  // What backtest.js runs (ANALYZE_OPTS) — crossEvents + wyckoff off
  backtest: {
    useEMA200: true, useStructure: true, useDivergence: true, useSqueeze: true,
    useCrossEvents: false, useWyckoff: false, useCVD: true, useAbsorption: true, useVWAP: true,
  },
  // ANALYZE_DEFAULTS — every optional module off. Locks the null branches.
  bare: {
    useEMA200: false, useStructure: false, useDivergence: false, useSqueeze: false,
    useCrossEvents: false, useWyckoff: false, useCVD: false, useAbsorption: false, useVWAP: false,
  },
};

// ── SCORE INPUT SETS ──────────────────────────────────────────────
// Fixed values — never fetched. Exercises the dynamic-denominator paths
// (data present vs null) and the funding / liquidity-pressure branches.
export const SCORE_INPUTS = {
  full:      { funding:  0.0002, oi: { current: 1000, prev: 980 }, ls: { longRatio: 0.72 } },
  crowded:   { funding:  0.0012, oi: { current: 1200, prev: 1000 }, ls: { longRatio: 0.81 } },
  negfund:   { funding: -0.0011, oi: { current: 900,  prev: 850 },  ls: { longRatio: 0.19 } },
  nodata:    { funding: null,    oi: null,                          ls: null },
  fundonly:  { funding:  0.0002, oi: null,                          ls: null },
};

// ── FIXTURES ──────────────────────────────────────────────────────
// Each entry produces `samples` records at a fixed stride, so the set is
// reproducible and spread across differing market conditions.
//
// `htfFile` supplies higher-timeframe klines so the sc.htf bucket (+15/+5/+2/-20)
// is actually exercised. Fixtures WITHOUT htfFile keep the htfData===null branch
// covered. Both paths matter.
//
// NOTE: htfData is built in the shape engine.js actually reads —
// { [htfInterval]: { bullEMA, bearEMA, aboveE200 } } — which is what
// backtest.js builds and what panel.js does NOT. See C-06 in the audit.
export const FIXTURES = [
  { id: 'btc-1h-panel',    file: 'BTCUSDT_1h_1767225600000_1775865600000.json', tf: '1h',  opts: 'panel',    inputs: 'full',     samples: 40, htfFile: 'BTCUSDT_4h_1735689600000_1775865600000.json' },
  { id: 'btc-1h-crowded',  file: 'BTCUSDT_1h_1767225600000_1775865600000.json', tf: '1h',  opts: 'panel',    inputs: 'crowded',  samples: 15, htfFile: 'BTCUSDT_4h_1735689600000_1775865600000.json' },
  { id: 'btc-1h-negfund',  file: 'BTCUSDT_1h_1767225600000_1775865600000.json', tf: '1h',  opts: 'panel',    inputs: 'negfund',  samples: 15, htfFile: 'BTCUSDT_4h_1735689600000_1775865600000.json' },
  { id: 'btc-1h-nohtf',    file: 'BTCUSDT_1h_1767225600000_1775865600000.json', tf: '1h',  opts: 'panel',    inputs: 'full',     samples: 15 },
  { id: 'btc-1h-backtest', file: 'BTCUSDT_1h_1767225600000_1775865600000.json', tf: '1h',  opts: 'backtest', inputs: 'nodata',   samples: 20, htfFile: 'BTCUSDT_4h_1735689600000_1775865600000.json' },
  { id: 'btc-1h-bare',     file: 'BTCUSDT_1h_1767225600000_1775865600000.json', tf: '1h',  opts: 'bare',     inputs: 'nodata',   samples: 20 },
  { id: 'btc-4h-panel',    file: 'BTCUSDT_4h_1735689600000_1775865600000.json', tf: '4h',  opts: 'panel',    inputs: 'full',     samples: 25, htfFile: 'BTCUSDT_1d_1609459200000_1775865600000.json' },
  { id: 'btc-15m-panel',   file: 'BTCUSDT_15m_1767225600000_1775865600000.json', tf: '15m', opts: 'panel',   inputs: 'fundonly', samples: 25, htfFile: 'BTCUSDT_1h_1767225600000_1775865600000.json' },
  { id: 'eth-1h-panel',    file: 'ETHUSDT_1h_1767225600000_1775865600000.json',  tf: '1h',  opts: 'panel',   inputs: 'full',     samples: 25, htfFile: 'ETHUSDT_4h_1735689600000_1775865600000.json' },
  { id: 'sol-1h-panel',    file: 'SOLUSDT_1h_1767225600000_1775865600000.json',  tf: '1h',  opts: 'panel',   inputs: 'crowded',  samples: 25, htfFile: 'SOLUSDT_4h_1735689600000_1775865600000.json' },
  { id: 'btc-1d-panel',    file: 'BTCUSDT_1d_1609459200000_1775865600000.json',  tf: '1d',  opts: 'panel',   inputs: 'full',     samples: 20 },
];

/**
 * Deterministic sample indices: the last `samples` windows at a fixed
 * stride, walking backwards from the end of the series. No randomness.
 * Returns ascending bar indices, each with `lookback` bars behind it.
 */
export function sampleIndices(total, lookback, samples) {
  const usable = total - lookback;
  if (usable <= 0) return [];
  const n = Math.min(samples, usable);
  const stride = Math.max(1, Math.floor(usable / n));
  const out = [];
  for (let k = 0; k < n; k++) {
    const idx = total - 1 - k * stride;
    if (idx - lookback < 0) break;
    out.push(idx);
  }
  return out.reverse();
}

// ── NORMALISATION ─────────────────────────────────────────────────
// Long arrays (closes/opens/highs/lows/histArr) are echoes of the input —
// hashed rather than inlined, so the baseline stays small but any change
// in slicing or windowing is still caught. Short arrays (events, pivots,
// S/R levels, FVGs) are kept verbatim because they carry real signal.
const LONG_ARRAY_THRESHOLD = 50;

function sha(v) {
  return crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
}

/**
 * Recursively normalise a value for comparison:
 *   - long arrays  → { __arr: length, __sha: hash }
 *   - object keys  → sorted, so a refactor that reorders a return object
 *                    does not fail the test but any value change does
 *   - -0           → 0   (JSON renders these differently; not a behaviour change)
 *   - NaN/Infinity → tagged strings (JSON.stringify would emit null and hide them)
 */
export function normalise(value) {
  if (value === null || value === undefined) return value ?? null;

  if (typeof value === 'number') {
    if (Number.isNaN(value)) return '__NaN__';
    if (value === Infinity) return '__Infinity__';
    if (value === -Infinity) return '__-Infinity__';
    if (Object.is(value, -0)) return 0;
    return value;
  }

  if (Array.isArray(value)) {
    if (value.length > LONG_ARRAY_THRESHOLD) {
      return { __arr: value.length, __sha: sha(value) };
    }
    return value.map(normalise);
  }

  if (typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = normalise(value[key]);
    return out;
  }

  return value;
}

/**
 * Index of the last HTF bar that had CLOSED at or before `primaryOpenTime`.
 * Walking backwards from the end guarantees no lookahead — the same
 * discipline backtest.js applies via getHTFBarIndex().
 * Returns -1 if no HTF bar qualifies.
 */
export function htfBarIndex(htfKlines, primaryOpenTime) {
  for (let i = htfKlines.length - 1; i >= 0; i--) {
    if (htfKlines[i][0] <= primaryOpenTime) return i;
  }
  return -1;
}

/**
 * Build htfData in the shape engine.js reads: keyed by interval string.
 *
 *   { '4h': { bullEMA, bearEMA, aboveE200 } }
 *
 * engine.js:2304 looks up htfData[cfg.htfReq]. panel.js passes the raw
 * analyze() result instead, so that lookup is undefined and sc.htf is
 * permanently 0 in the live panel — audit finding C-06.
 */
export function buildHtfData(analyzeFn, htfKlines, htfInterval, primaryOpenTime, htfCandles) {
  const idx = htfBarIndex(htfKlines, primaryOpenTime);
  if (idx < 0) return null;
  const start = Math.max(0, idx - htfCandles + 1);
  const slice = htfKlines.slice(start, idx + 1);
  if (slice.length < 60) return null;

  const htfD = analyzeFn(slice, { useEMA200: true });
  return {
    [htfInterval]: {
      bullEMA:   htfD.bullEMA,
      bearEMA:   htfD.bearEMA,
      aboveE200: htfD.aboveE200,
      score:     null,
    },
  };
}

/**
 * The single unit of work under test. Both capture and verify call this
 * with their own engine binding, so the sequence of engine calls is
 * defined in exactly one place.
 *
 * engine: { analyze, scoreSignal, computeRegime, resolveParams, TFC }
 */
export function runSample(engine, { klines, barIdx, tf, opts, inputs, htfKlines }) {
  const cfg = engine.TFC[tf];
  const slice = klines.slice(barIdx - cfg.candles + 1, barIdx + 1);

  let htfData = null;
  if (htfKlines && cfg.htfReq) {
    const htfCfg = engine.TFC[cfg.htfReq];
    htfData = buildHtfData(
      engine.analyze, htfKlines, cfg.htfReq, klines[barIdx][0], htfCfg.candles
    );
  }

  const regime = engine.computeRegime(slice);
  const resolved = engine.resolveParams(cfg, regime);
  const d = engine.analyze(slice, opts);
  const res = engine.scoreSignal(d, resolved, htfData, inputs.funding, inputs.oi, inputs.ls);

  return normalise({
    barIdx,
    barOpenTime: klines[barIdx][0],
    regime,
    htfPresent: htfData !== null,
    resolvedCfg: resolved,
    analyze: d,
    score: res,
  });
}
