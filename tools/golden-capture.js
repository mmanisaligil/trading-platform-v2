// ══════════════════════════════════════════════════════════════════
// GOLDEN MASTER — capture
//
// Loads the LEGACY v8.2.0 engine.js (browser-global script, no exports)
// through a vm sandbox and records its output over the fixture set.
//
// This is the reference the ESM extraction must reproduce byte for byte.
// Run BEFORE moving a single line of engine code.
//
//   node tools/golden-capture.js
//     → test/golden/baseline.json
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {
  DATA_DIR, LEGACY_ENGINE, FIXTURES, OPT_SETS, SCORE_INPUTS,
  sampleIndices, runSample,
} from './golden-fixtures.js';

const OUT = path.resolve('test/golden/baseline.json');

// ── Load the legacy engine into a sandbox ─────────────────────────
// engine.js declares everything as top-level const/function with no
// exports, so we execute it and then lift the names we need.
function loadLegacyEngine(enginePath) {
  const src = fs.readFileSync(enginePath, 'utf8');
  const exported = {};
  const sandbox = {
    console,
    __exports__: exported,
    // engine.js is DOM-free since v5.2, but keep harmless shims so an
    // accidental reference fails loudly here rather than silently in a browser.
    document: { getElementById: () => null },
    window: {},
  };
  vm.createContext(sandbox);

  const NAMES = ['analyze', 'scoreSignal', 'TFC', 'computeRegime', 'resolveParams', 'ENGINE_VERSION'];
  vm.runInContext(
    `${src}\n;(function(){${NAMES.map(n => `try{__exports__.${n}=${n}}catch(e){}`).join(';')}})();`,
    sandbox,
    { filename: enginePath }
  );

  const missing = NAMES.filter(n => exported[n] === undefined);
  if (missing.length) throw new Error(`Legacy engine did not expose: ${missing.join(', ')}`);
  return exported;
}

// ── Run ───────────────────────────────────────────────────────────
const engine = loadLegacyEngine(LEGACY_ENGINE);
console.log(`[GOLDEN] legacy engine loaded — ENGINE_VERSION=${engine.ENGINE_VERSION}`);
console.log(`[GOLDEN] source: ${LEGACY_ENGINE}`);

const engineSha = crypto
  .createHash('sha256')
  .update(fs.readFileSync(LEGACY_ENGINE))
  .digest('hex');

const records = [];
const fixtureMeta = [];
let skipped = 0;

for (const fx of FIXTURES) {
  const file = path.join(DATA_DIR, fx.file);
  if (!fs.existsSync(file)) {
    console.warn(`[GOLDEN] SKIP ${fx.id} — missing ${fx.file}`);
    skipped++;
    continue;
  }

  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const klines = Array.isArray(raw) ? raw : (raw.klines || raw.data);

  let htfKlines = null;
  if (fx.htfFile) {
    const htfPath = path.join(DATA_DIR, fx.htfFile);
    if (fs.existsSync(htfPath)) {
      const htfRaw = JSON.parse(fs.readFileSync(htfPath, 'utf8'));
      htfKlines = Array.isArray(htfRaw) ? htfRaw : (htfRaw.klines || htfRaw.data);
    } else {
      console.warn(`[GOLDEN] ${fx.id} — HTF file missing (${fx.htfFile}), sc.htf branch will not be covered`);
    }
  }

  const cfg = engine.TFC[fx.tf];
  const idxs = sampleIndices(klines.length, cfg.candles, fx.samples);

  if (idxs.length === 0) {
    console.warn(`[GOLDEN] SKIP ${fx.id} — not enough bars (${klines.length} < ${cfg.candles})`);
    skipped++;
    continue;
  }

  const opts = OPT_SETS[fx.opts];
  const inputs = SCORE_INPUTS[fx.inputs];

  for (const barIdx of idxs) {
    records.push({
      fixture: fx.id,
      ...runSample(engine, { klines, barIdx, tf: fx.tf, opts, inputs, htfKlines }),
    });
  }

  fixtureMeta.push({
    id: fx.id, tf: fx.tf, opts: fx.opts, inputs: fx.inputs,
    htf: fx.htfFile ? engine.TFC[fx.tf].htfReq : null,
    records: idxs.length, bars: klines.length,
  });
  console.log(`[GOLDEN] ${fx.id.padEnd(18)} ${String(idxs.length).padStart(3)} records${fx.htfFile ? `  +HTF ${engine.TFC[fx.tf].htfReq}` : ''}`);
}

const payload = {
  meta: {
    engineVersion: engine.ENGINE_VERSION,
    engineSha256: engineSha,
    engineSource: path.basename(LEGACY_ENGINE),
    fixtures: fixtureMeta,
    totalRecords: records.length,
    // NOTE: deliberately no capture timestamp — the baseline must be
    // byte-reproducible so re-running capture proves determinism.
  },
  records,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload, null, 0));

const outSha = crypto.createHash('sha256').update(fs.readFileSync(OUT)).digest('hex');

console.log(`\n[GOLDEN] ${records.length} records from ${fixtureMeta.length} fixtures${skipped ? ` (${skipped} skipped)` : ''}`);
console.log(`[GOLDEN] engine  sha256: ${engineSha.slice(0, 32)}…`);
console.log(`[GOLDEN] baseline sha256: ${outSha}`);
console.log(`[GOLDEN] written: ${OUT} (${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MB)`);
