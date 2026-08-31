// ══════════════════════════════════════════════════════════════════
// TOOL · measure the live-vs-harness divergence  (audit H-01 / C-06)
//
//   node tools/measure-divergence.js --symbol BTCUSDT --tf 1h --from 2025-01-01
//
// Runs the SAME bars under the v0.9 live-faithful configuration and
// under each v0.8 harness deviation in turn, one factor at a time, then
// reports how often the two disagree on the thing the trader acts on:
// `signalState`.
//
// One factor at a time matters. The audit measured the combined gap at
// 25.8% and could not say which change was responsible — so it could not
// say which fix to prioritise, or whether any of them mattered alone.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { replay } from './harness/replay.js';
import { ANALYZE_OPTS } from '../src/config/opts.js';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const symbol = arg('symbol', 'BTCUSDT').toUpperCase();
const tf     = arg('tf', '1h');
const from   = arg('from', '2025-01-01');
const to     = arg('to', null);
const out    = arg('out', null);

// The v0.8 harness's analyze profile — crossEvents and wyckoff disabled.
const V08_OPTS = { ...ANALYZE_OPTS, useCrossEvents: false, useWyckoff: false };

// Each variant changes exactly ONE thing from the reference.
const VARIANTS = [
  { id: 'market',    label: 'spot klines (api/v3)',         patch: { market: 'spot' } },
  { id: 'opts',      label: 'crossEvents+wyckoff off',      patch: { opts: V08_OPTS } },
  { id: 'window',    label: 'growing slice(0, i+1)',        patch: { growingWindow: true } },
  { id: 'htfTime',   label: 'completed HTF bar (lookahead)',patch: { htfForming: false } },
  { id: 'htfShape',  label: 'raw analyze() as htfData',     patch: { htfShape: 'raw' } },
  { id: 'combined',  label: 'all five (the v0.8 harness)',  patch: { market: 'spot', opts: V08_OPTS, growingWindow: true, htfForming: false } },
];

const base = { symbol, tf, from, to, quiet: true };

console.log(`\n⬡ DIVERGENCE · ${symbol} ${tf} · ${from} → ${to ?? 'now'}\n`);
console.log('Reference = v0.9 live-faithful (perp · unified opts · live window · keyed+forming HTF)\n');

const ref = await replay(base);
console.log(`reference: ${ref.records.length} bars in ${(ref.meta.elapsedMs / 1000).toFixed(1)}s`);
const refByTime = new Map(ref.records.map(r => [r.openTime, r]));

const stateDist = {};
for (const r of ref.records) stateDist[r.signalState] = (stateDist[r.signalState] ?? 0) + 1;
console.log(`reference states: ${Object.entries(stateDist).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
console.log(`reference regimes: ${Object.entries(ref.meta.regimeCounts).map(([k, v]) => `${k} ${v}`).join(' · ')}\n`);

const rows = [];
for (const v of VARIANTS) {
  const run = await replay({ ...base, ...v.patch });

  let compared = 0, stateDiff = 0, dirDiff = 0, scoreDiffSum = 0, scoreAbsSum = 0;
  let maxDown = 0, maxUp = 0, htfFired = 0, refHtfFired = 0;
  const deltas = [];

  for (const r of run.records) {
    const a = refByTime.get(r.openTime);
    if (!a) continue;
    compared++;
    if (a.signalState !== r.signalState) stateDiff++;
    if ((a.dir ?? null) !== (r.dir ?? null)) dirDiff++;
    const dScore = (r.score ?? 0) - (a.score ?? 0);
    deltas.push(dScore);
    scoreDiffSum += dScore;
    scoreAbsSum  += Math.abs(dScore);
    if (dScore < maxDown) maxDown = dScore;
    if (dScore > maxUp)   maxUp = dScore;
    if (r.htfBucket) htfFired++;
    if (a.htfBucket) refHtfFired++;
  }

  deltas.sort((x, y) => x - y);
  const median = deltas.length ? deltas[deltas.length >> 1] : 0;

  const row = {
    id: v.id, label: v.label, compared,
    statePct: compared ? (stateDiff / compared) * 100 : 0,
    stateDiff, dirDiff,
    meanDelta: compared ? scoreDiffSum / compared : 0,
    meanAbsDelta: compared ? scoreAbsSum / compared : 0,
    median, range: [maxDown, maxUp],
    htfFired, refHtfFired,
    elapsedMs: run.meta.elapsedMs,
  };
  rows.push(row);

  console.log(
    `${v.id.padEnd(10)} ${v.label.padEnd(38)} ` +
    `state ${row.statePct.toFixed(1).padStart(5)}%  ` +
    `dir ${String(row.dirDiff).padStart(5)}  ` +
    `Δscore med ${String(row.median).padStart(3)} mean ${row.meanDelta.toFixed(2).padStart(6)} ` +
    `|mean| ${row.meanAbsDelta.toFixed(2).padStart(5)} range ${row.range[0]}…+${row.range[1]}`
  );
}

console.log(`\nHTF bucket fired: reference ${rows[0].refHtfFired}/${rows[0].compared} bars` +
            ` · raw-shape variant ${rows.find(r => r.id === 'htfShape').htfFired}/${rows[0].compared} (audit C-06)\n`);

const report = {
  generatedAt: new Date().toISOString(),
  symbol, tf, from, to: to ?? 'now',
  referenceBars: ref.records.length,
  referenceMeta: ref.meta,
  referenceStates: stateDist,
  variants: rows,
};

const outPath = out ?? path.join('results', `divergence_${symbol}_${tf}_${from}.json`);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(`→ ${outPath}\n`);
