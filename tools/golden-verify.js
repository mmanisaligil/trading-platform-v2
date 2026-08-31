// ══════════════════════════════════════════════════════════════════
// GOLDEN MASTER — verify
//
// Runs the EXTRACTED ESM core over the same fixtures and diffs against
// test/golden/baseline.json (captured from the legacy v8.2.0 engine).
//
// Exit 0 = extraction is behaviour-neutral.
// Exit 1 = something changed. Every difference is reported with its path.
//
//   node tools/golden-verify.js
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import {
  DATA_DIR, FIXTURES, OPT_SETS, SCORE_INPUTS,
  sampleIndices, runSample,
} from './golden-fixtures.js';

// ── The extracted core under test ─────────────────────────────────
import { analyze } from '../src/core/analyze.js';
import { computeRegime, resolveParams } from '../src/core/regime.js';
import { scoreSignal } from '../src/legacy/scoring.js';
import { TFC } from '../src/config/tfc.js';

const engine = { analyze, computeRegime, resolveParams, scoreSignal, TFC };

// ── Which baseline is authoritative ───────────────────────────────
// baseline.json was captured from the LEGACY v8.2.0 engine and proved the
// ESM extraction behaviour-neutral. Once v0.9 makes a DELIBERATE fix to
// engine behaviour, that baseline can no longer be the target — it
// encodes the defect. So a fix is landed in two steps:
//
//   1. run verify against the legacy baseline and read the diff. Every
//      divergent field must be one the fix was supposed to touch. That
//      report is the evidence the change is contained.
//   2. re-run with --rebaseline to freeze the new behaviour into
//      baseline-v09.json, which every later refactor is checked against.
//
// The legacy baseline stays in the repo as the audit trail. --legacy
// forces a comparison against it.
const LEGACY_BASELINE = path.resolve('test/golden/baseline.json');
const V09_BASELINE    = path.resolve('test/golden/baseline-v09.json');
const REBASELINE = process.argv.includes('--rebaseline');
const FORCE_LEGACY = process.argv.includes('--legacy');

const useV09 = !FORCE_LEGACY && fs.existsSync(V09_BASELINE);
const BASELINE = useV09 ? V09_BASELINE : LEGACY_BASELINE;

if (!fs.existsSync(BASELINE)) {
  console.error('[VERIFY] No baseline. Run: node tools/golden-capture.js');
  process.exit(1);
}
const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
console.log(`[VERIFY] comparing against ${useV09 ? 'baseline-v09.json (v0.9 core)' : 'baseline.json (legacy v8.1)'}`);

// ── Deep diff, reporting paths ────────────────────────────────────
const EPS_REL = 1e-9;

function diff(a, b, p = '', out = []) {
  if (out.length >= 400) return out;

  if (a === b) return out;

  if (typeof a === 'number' && typeof b === 'number') {
    const scale = Math.max(Math.abs(a), Math.abs(b), 1);
    const rel = Math.abs(a - b) / scale;
    out.push({ path: p, expected: a, actual: b, kind: rel < EPS_REL ? 'float-drift' : 'value' });
    return out;
  }

  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    out.push({ path: p, expected: a, actual: b, kind: 'value' });
    return out;
  }

  if (Array.isArray(a) !== Array.isArray(b)) {
    out.push({ path: p, expected: `array:${Array.isArray(a)}`, actual: `array:${Array.isArray(b)}`, kind: 'shape' });
    return out;
  }

  if (Array.isArray(a)) {
    if (a.length !== b.length) {
      out.push({ path: `${p}.length`, expected: a.length, actual: b.length, kind: 'shape' });
    }
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], `${p}[${i}]`, out);
    return out;
  }

  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of [...keys].sort()) {
    if (!(k in a)) { out.push({ path: `${p}.${k}`, expected: '<absent>', actual: b[k], kind: 'shape' }); continue; }
    if (!(k in b)) { out.push({ path: `${p}.${k}`, expected: a[k], actual: '<absent>', kind: 'shape' }); continue; }
    diff(a[k], b[k], `${p}.${k}`, out);
  }
  return out;
}

// ── Re-run the fixtures against the extracted core ────────────────
const actual = [];
for (const fx of FIXTURES) {
  const file = path.join(DATA_DIR, fx.file);
  if (!fs.existsSync(file)) continue;

  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const klines = Array.isArray(raw) ? raw : (raw.klines || raw.data);

  let htfKlines = null;
  if (fx.htfFile) {
    const htfPath = path.join(DATA_DIR, fx.htfFile);
    if (fs.existsSync(htfPath)) {
      const htfRaw = JSON.parse(fs.readFileSync(htfPath, 'utf8'));
      htfKlines = Array.isArray(htfRaw) ? htfRaw : (htfRaw.klines || htfRaw.data);
    }
  }

  const cfg = engine.TFC[fx.tf];
  const idxs = sampleIndices(klines.length, cfg.candles, fx.samples);
  if (idxs.length === 0) continue;

  const opts = OPT_SETS[fx.opts];
  const inputs = SCORE_INPUTS[fx.inputs];

  for (const barIdx of idxs) {
    actual.push({
      fixture: fx.id,
      ...runSample(engine, { klines, barIdx, tf: fx.tf, opts, inputs, htfKlines }),
    });
  }
}

// ── Rebaseline ────────────────────────────────────────────────────
if (REBASELINE) {
  fs.writeFileSync(V09_BASELINE, JSON.stringify({
    meta: {
      engineVersion: '0.9.0',
      capturedFrom: 'src/core (v0.9 ESM core)',
      capturedAt: new Date().toISOString(),
      note: 'Freezes v0.9 behaviour INCLUDING deliberate divergences from v8.1. '
          + 'See docs/ENGINE-FIXES-v09.md for every intentional change and why. '
          + 'baseline.json remains the legacy record; verify --legacy compares to it.',
    },
    records: actual,
  }));
  console.log(`[VERIFY] → wrote ${actual.length} records to test/golden/baseline-v09.json`);
  process.exit(0);
}

// ── Compare ───────────────────────────────────────────────────────
console.log(`[VERIFY] baseline: ${baseline.records.length} records (engine v${baseline.meta.engineVersion})`);
console.log(`[VERIFY] extracted: ${actual.length} records\n`);

if (actual.length !== baseline.records.length) {
  console.error(`[VERIFY] ✗ RECORD COUNT MISMATCH — ${baseline.records.length} expected, ${actual.length} produced`);
  console.error('         Fixture data may be missing. Cannot compare.');
  process.exit(1);
}

let failed = 0, driftOnly = 0;
const byPath = new Map();

for (let i = 0; i < baseline.records.length; i++) {
  const d = diff(baseline.records[i], actual[i], '');
  if (d.length === 0) continue;

  const real = d.filter(x => x.kind !== 'float-drift');
  if (real.length === 0) { driftOnly++; continue; }

  failed++;
  for (const x of real) {
    const key = x.path.replace(/\[\d+\]/g, '[]');
    if (!byPath.has(key)) byPath.set(key, { count: 0, sample: x, fixture: baseline.records[i].fixture });
    byPath.get(key).count++;
  }
}

if (failed === 0 && driftOnly === 0) {
  console.log('[VERIFY] ✓ ALL 245 RECORDS IDENTICAL — extraction is behaviour-neutral.');
  process.exit(0);
}

if (failed === 0) {
  console.log(`[VERIFY] ✓ No behavioural changes. ${driftOnly} records differ only by sub-1e-9 float drift.`);
  process.exit(0);
}

console.error(`[VERIFY] ✗ ${failed}/${baseline.records.length} records differ behaviourally\n`);
console.error('Divergent fields (most frequent first):');
const rows = [...byPath.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 40);
for (const [p, info] of rows) {
  const s = info.sample;
  console.error(`  ${String(info.count).padStart(4)}×  ${p}`);
  console.error(`         expected ${JSON.stringify(s.expected)}  →  got ${JSON.stringify(s.actual)}   [${info.fixture}]`);
}
process.exit(1);
