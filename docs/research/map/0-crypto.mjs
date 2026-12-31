// Study 0, crypto: what S1 to S10 earned before any costs, from their saved results (results/, not in git).
//   node docs/research/map/0-crypto.mjs
// Costs are taken back out the way tools/harness/simulator.js put them in. A trade that took half its profit at a first
// target is off by 1 to 2 bp, because the file doesn't say what each half paid.
// "Same coin, side and length" is the average over every start in the same quarter: what simply being in the market gave.
import fs from 'node:fs';
const DAY = 86_400_000, END = Date.UTC(2026, 8, 1), STEP = { '4h': 4 * 3_600_000, '1h': 3_600_000 };
const RUNS = { S1: 's1_R4-4h-limit', S2: 's2_S2R2', S3: 's3_S3R1', S4: 's4_S4R4', S5: 's5_S5R1', S6: 's6_S6R1', S7: 's7_S7R1', S10: 's10_S10R3' };
const files = fs.readdirSync('results'), bars = new Map();
const closes = (coin, tf) => {
  const name = `${coin}_${tf}`;
  if (!bars.has(name)) {
    const raw = JSON.parse(fs.readFileSync(`data/perp/${name}.json`, 'utf8')), rows = raw.rows ?? raw.bars ?? raw;
    bars.set(name, rows.map(r => Array.isArray(r) ? [Number(r[0]), Number(r[1]), Number(r[4])] : [r.t ?? r.time ?? r.openTime, Number(r.o ?? r.open), Number(r.c ?? r.close)]).filter(r => r[0] < END));
  }
  return bars.get(name);
};
const quarter = (t) => { const d = new Date(t); return d.getUTCFullYear() * 4 + (d.getUTCMonth() / 3 | 0); }, memo = new Map();
/** Average return in bp from the open of one bar to the close `n` bars later, over all starts in the quarter of `t`. */
function usual(coin, tf, n, t) {
  const key = `${coin}|${tf}|${n}|${quarter(t)}`;
  if (!memo.has(key)) {
    const b = closes(coin, tf), q = quarter(t); let sum = 0, count = 0;
    for (let i = 0; i + n < b.length; i++) if (quarter(b[i][0]) === q) { sum += (b[i + n][2] / b[i][1] - 1) * 1e4; count++; }
    memo.set(key, count ? sum / count : NaN);
  }
  return memo.get(key);
}
/** Mean and its error, with trades that start in the same week counted as one lump. */
function lumped(rows) {
  const mean = rows.reduce((s, r) => s + r.v, 0) / rows.length, weeks = new Map();
  for (const r of rows) weeks.set(r.t / (7 * DAY) | 0, (weeks.get(r.t / (7 * DAY) | 0) ?? 0) + r.v - mean);
  return { mean, error: Math.sqrt([...weeks.values()].reduce((s, x) => s + x * x, 0)) / rows.length };
}
const show = ({ mean, error }) => `${mean.toFixed(1)} ± ${error.toFixed(1)}`;
console.log('| Rule | Trades | Before costs | Same coin, side and length | Difference | Cost charged | By year |\n|---|---:|---:|---:|---:|---:|---|');
for (const [rule, start] of Object.entries(RUNS)) {
  const run = JSON.parse(fs.readFileSync(`results/${files.find(f => f.startsWith(start))}`, 'utf8')), c = run.costs, rows = [];
  for (const t of run.trades) {
    const limit = (t.entryMode ?? run.entryMode) === 'limit', target = /^TP/.test(t.reason);
    const cost = 1e4 * ((limit ? c.makerFeePct : c.takerFeePct + c.slippagePct) + (target ? c.makerFeePct : c.takerFeePct + c.slippagePct));
    const gross = t.R * Math.abs(t.entry - t.sl) / t.entry * 1e4 + cost, side = t.dir === 'LONG' ? 1 : -1;
    rows.push({ t: t.entryTime, gross, cost, market: side * usual(t.symbol, run.tf, t.bars, t.entryTime) });
  }
  const of = (f) => lumped(rows.map(r => ({ t: r.t, v: f(r) })).filter(r => Number.isFinite(r.v))), years = {};
  for (const r of rows) (years[new Date(r.t).getUTCFullYear()] ??= []).push(r.gross);
  const byYear = Object.entries(years).map(([y, v]) => `${y}: ${(v.reduce((a, b) => a + b) / v.length).toFixed(0)}`).join(', ');
  console.log(`| ${rule} (${run.tf}) | ${rows.length} | ${show(of(r => r.gross))} | ${show(of(r => r.market))} | **${show(of(r => r.gross - r.market))}** | ${of(r => r.cost).mean.toFixed(1)} | ${byYear} |`);
}
