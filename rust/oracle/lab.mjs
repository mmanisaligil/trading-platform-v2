// ══════════════════════════════════════════════════════════════════
// ORACLE · FINISHED TESTS     node rust/oracle/lab.mjs T14 T18b T19 T27 T29 [--check] [--dump]
//
// Runs a finished test with the JavaScript lab, on the counts the test list had at the time, and saves
// every bet and every day as one hash per year, with the final row as text. T27 uses powers, whose last
// digit may differ, so its days are saved in full. `terms` is all of a bet but its return. --dump also writes all bets and days as lines to
// rust/oracle/out/, where the Rust test looks for the first difference.
//
// T1 to T27 run under the lab/core of their time (then.mjs), T29 under today's. T29 also saves its lists and its fills.
//
// T14 never opened its second period, so it isn't opened here either: that costs the theory its one look. The same holds
// for T30, which isn't here.
// ══════════════════════════════════════════════════════════════════

import { DATA } from './market.mjs';
import fs from 'node:fs';
import { Buffer } from 'node:buffer';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { URL } from 'node:url';
import { PERIODS, SEALED } from '../../lab/core/sealed.js';
import { NODE, bits, hash, say, save, sources, today } from './compare.mjs';
import { asItWas, isCore } from './then.mjs';

const TESTS = {
  T14: { from: 'stocks/weekly.js', crate: 'lab-stocks', files: ['lab/stocks/weekly.js', 'lab/stocks/model.js', 'lab/stocks/panel.js', 'lab/stocks/not-stocks.js'], then: true, never: 'confirm' },
  T18b: { from: 'stocks/index.js', crate: 'lab-stocks', files: ['lab/stocks/index.js'], then: true },
  T27: { from: 'stocks/bonds.js', crate: 'lab-stocks', files: ['lab/stocks/bonds.js'], then: true, full: true },
  T19: { from: 'crypto/rollout.js', crate: 'lab-crypto', files: ['lab/crypto/rollout.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js'], then: true },
  T29: { from: 'crypto/dips.js', crate: 'lab-crypto', files: ['lab/crypto/dips.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js'], more: books },
};

/** T29's list of every day, with yesterday's, and every fill: what the book of a day is made of. */
async function books({ world, times }, decide, [from, to]) {
  const { day } = await import('../../lab/crypto/dips.js'), lists = [], fills = [];
  for (const t of times.filter(t => t >= from && t < to)) for (const bet of decide(world.at(t))) {
    lists.push({ t, line: `${t} ${Object.entries(bet.now).map(([sym, fee]) => `${sym}:${bits(fee)}`).join(',')} ${Object.keys(bet.before).join(',')}` });
    for (const f of day(world, t, bet).fills) fills.push({ t, line: `${t} ${f.sym} ${bits(f.fee)} ${f.i} ${f.b} ${bits(f.ret)}` });
  }
  return { lists, fills };
}

/** How many tests and survivors the list held when this stage of a test was judged. */
function countsAt(id, stage) {
  const list = fs.readFileSync('lab/tests.jsonl', 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l)), end = list.findIndex(r => r.id === id && r.event === stage), before = list.slice(0, end);
  return { line: end + 1, tests: before.filter(r => r.event === 'lock').length, confirms: before.filter(r => r.event === 'find' && r.pass).length, recorded: list[end].result };
}

const year = (t) => new Date(t).getUTCFullYear(), text = (x) => (x === null || x === undefined ? '-' : bits(x));
const betLine = (b) => [b.t, b.key, bits(b.side), bits(b.ret), bits(b.cost), b.start, b.end, text(b.skill)].join(' ');
const termsLine = (b) => [b.t, b.key, bits(b.side), bits(b.cost), b.start, b.end].join(' ');
const dayLine = (d) => [d.t, d.n, bits(d.gross), bits(d.net), text(d.skill)].join(' ');
function byYear(rows, line) {
  const groups = {};
  for (const r of rows) (groups[year(r.t)] ??= []).push(line(r));
  return Object.fromEntries(Object.entries(groups).map(([y, lines]) => [y, hash(lines.join('\n'))]));
}

/** What the loaded market data is, so a difference in the data isn't taken for one in the rules. */
function dataOf(world) {
  const zero = world.coins && world.until - Math.max(...world.coins.map(c => c.first + c.n)) * 36e5;
  if (world.coins?.some(c => zero + c.first * 36e5 >= SEALED.crypto)) throw new Error('a contract that was first listed in the sealed period');
  if (world.coins) return { coins: world.coins.length, hash: hash(world.coins.map(c => `${c.sym} ${c.first} ${c.n}`).join('\n')) };
  if (!world.days) return undefined;
  const parts = [Buffer.from(world.names.map(n => n.sym).join('\n'))];
  for (const n of world.names) for (const k of ['o', 'h', 'l', 'c', 'v', 'dv']) parts.push(Buffer.from(n[k].buffer, n[k].byteOffset, n[k].byteLength));
  return { days: world.days.length, names: world.names.length, hash: hash(Buffer.concat(parts)) };
}

for (const id of process.argv.slice(2).filter(a => !a.startsWith('--'))) {
  const test = TESTS[id], start = performance.now(), took = (from) => `${((performance.now() - from) / 1000).toFixed(1)} s`;
  const lab = (file) => import(`../../lab/${file}${test.then ? '?then' : ''}`), { betsIn, brief, leakCheck, rulesOf, years } = await lab('core/run.js'), { byDate, verdict } = await lab('core/judge.js');
  const theory = (await lab(test.from)).theories.find(t => t.id === id), periods = theory.periods ?? PERIODS[theory.market], seal = SEALED[theory.market === 'crypto' ? 'crypto' : 'stocks'];
  const loaded = theory.load(), t1 = performance.now();
  const leaks = leakCheck(loaded, periods.find), t2 = performance.now();
  const decide = loaded.make(loaded.world), stages = {}, bets = {};
  for (const stage of ['find', 'confirm']) {
    if (test.never === stage) continue;
    const { line, tests, confirms, recorded } = countsAt(id, stage);
    bets[stage] = betsIn(loaded, decide, periods[stage]);
    if (bets[stage].some(b => b.end > seal)) throw new Error(`${id} has a bet that ends after the sealed date`);
    const v = verdict({ find: bets.find, confirm: bets.confirm ?? null }, { tests, confirms: Math.max(1, confirms), block: theory.block, sided: theory.sided }), days = byDate(bets[stage]);
    const result = stage === 'find' ? { flip: 1, ...brief(v.find), years: years(bets.find) } : { confirm: brief(v.confirm), pooled: brief(v.pooled), years: years(bets.confirm) };
    const same = JSON.stringify(result) === JSON.stringify(recorded);
    say(`${id} ${stage}: ${JSON.stringify({ ...result, years: undefined })} ${same ? 'as recorded' : `RECORDED ${JSON.stringify({ ...recorded, years: undefined })}`}`);
    const last = bets[stage].reduce((m, b) => Math.max(m, b.end), -Infinity);
    stages[stage] = { line, tests, confirms, asRecorded: same, last, pass: stage === 'find' ? v.find.pass : v.pass, result: JSON.stringify(result), terms: byYear(bets[stage], termsLine), bets: byYear(bets[stage], betLine), days: byYear(days, dayLine), ...(test.full ? { full: JSON.stringify(days.map(d => [d.t, d.n, d.gross, d.net, d.skill])) } : {}) };
    if (test.more) {
      const more = await test.more(loaded, decide, periods[stage]), line = (r) => r.line;
      say(`${id} ${stage}: ${more.fills.length} fills`);
      Object.assign(stages[stage], { lists: byYear(more.lists, line), fills: byYear(more.fills, line), fillCount: more.fills.length });
      if (process.argv.includes('--dump')) fs.writeFileSync(new URL(`out/${id}-${stage}-fills.txt`, import.meta.url), `${more.fills.map(line).join('\n')}\n`);
    }
    if (process.argv.includes('--dump')) fs.writeFileSync(new URL(`out/${id}-${stage}.txt`, import.meta.url), `${bets[stage].map(betLine).join('\n')}\n\n${days.map(dayLine).join('\n')}\n`);
  }
  say(`${id}: ${leaks.length} leaks · load ${((t1 - start) / 1000).toFixed(1)} s, leak check ${((t2 - t1) / 1000).toFixed(1)} s, all ${took(start)}`);
  const data = dataOf(loaded.world), rules = rulesOf(test.files);
  // A core file as it was then; no file that is newer than the test.
  const files = test.then ? sources(rules.filter(f => asItWas(f) !== null), f => (isCore(f) ? asItWas(f) : today(f))) : sources(rules);
  save(new URL(`../crates/${test.crate}/tests/${id}.json`, import.meta.url), { node: NODE, sources: files, id, moments: loaded.times.length, leaks: leaks.length, data, stages });
}
say(`data: ${DATA}`);
