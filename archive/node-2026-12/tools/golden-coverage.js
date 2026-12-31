// Coverage report for the golden baseline.
// A baseline that only records "no direction / WAIT" would pass any refactor
// while proving nothing. This checks the fixture set actually reaches the
// interesting branches.

import fs from 'node:fs';

const { meta, records } = JSON.parse(fs.readFileSync('test/golden/baseline.json', 'utf8'));

const tally = (fn) => records.reduce((m, r) => {
  const k = String(fn(r)); m[k] = (m[k] || 0) + 1; return m;
}, {});

const pct = (n) => `${((n / records.length) * 100).toFixed(1)}%`;
const show = (label, obj) => {
  const rows = Object.entries(obj).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}=${v}`).join('  ');
  console.log(`${label.padEnd(22)} ${rows}`);
};

console.log(`engine v${meta.engineVersion} · ${records.length} records · ${meta.fixtures.length} fixtures\n`);

show('signalState',   tally(r => r.score.signalState));
show('direction',     tally(r => r.score.dir ?? 'null'));
show('regime',        tally(r => r.regime));
show('structurePasses', tally(r => r.score.scoreTiers?.structurePasses ?? 'n/a'));
show('setupType',     tally(r => r.score.setupType?.id ?? 'none'));
show('adxChop',       tally(r => r.score.adxChop));
show('extended',      tally(r => r.score.extended));

// Detector reach — how many records actually produced non-null module data
const nonNull = (f) => records.filter(r => r.analyze[f] !== null && r.analyze[f] !== undefined).length;
console.log('\ndetector reach (non-null):');
for (const f of ['swingStruct','choch','fvg','premDisc','rsiDiv','squeeze','crossEvents','wyckoff','cvd','absorption','vwap','macdDiv','e200']) {
  console.log(`  ${f.padEnd(14)} ${String(nonNull(f)).padStart(3)}/${records.length}  ${pct(nonNull(f))}`);
}

// Scoring bucket reach — a bucket that is 0 in every record is untested
console.log('\nscore bucket reach (non-zero in N records):');
const buckets = Object.keys(records[0].score.sc);
for (const b of buckets) {
  const hit = records.filter(r => (r.score.sc[b] || 0) !== 0).length;
  const neg = records.filter(r => (r.score.sc[b] || 0) < 0).length;
  const flag = hit === 0 ? '  ← NEVER EXERCISED' : '';
  console.log(`  ${b.padEnd(14)} ${String(hit).padStart(3)}/${records.length}  ${pct(hit).padStart(6)}  (neg: ${neg})${flag}`);
}

// Denominator spread — confirms the dynamic-denominator paths vary
const denoms = records.filter(r => r.score.scoreTiers).map(r => r.score.scoreTiers);
const uniq = (a) => [...new Set(a)].sort((x, y) => x - y);
console.log('\ndynamic denominators observed:');
console.log(`  t2Denom  ${uniq(denoms.map(d => d.t2Denom)).join(', ')}`);
console.log(`  t3Denom  ${uniq(denoms.map(d => d.t3Denom)).join(', ')}`);

const scores = records.map(r => r.score.score).sort((a, b) => a - b);
console.log(`\nscore range: min=${scores[0]} p50=${scores[scores.length >> 1]} max=${scores[scores.length - 1]}`);
