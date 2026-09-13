// ══════════════════════════════════════════════════════════════════
// TOOL · forward paper book — run / update / report
//
//   npm run paper                         refresh bars + funding, recompute, update ledger
//   npm run paper -- --dry                recompute and print; write nothing
//   npm run paper -- --accept-change "why"   after a deliberate change to a frozen source
//
// Run it after any 4h close (00/04/08/12/16/20 UTC); running less often loses
// nothing — the book is recomputed from its start every time, so a week-late
// run produces the same trades (only `firstSeenAt` shows the lag).
//
// Writes:
//   paper/ledger.json   append-only record: every signal, its frozen plan, its
//                       outcome, every status transition, every drift. COMMIT IT
//                       — the history is the evidence.
//   paper/REPORT.md     human-readable status, regenerated each run.
//
// Paper only: simulated fills, no orders, no capital. See
// docs/PAPER-TEST-PROTOCOL.md for the pre-registered rules this enforces.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';

import { PAPER_BOOK, ROOT, bookFingerprint } from './paper/book.js';
import { runBook } from './paper/engine.js';
import { mergeLedger, bookState, STATUS } from './paper/ledger.js';
import { readFunding, updateFunding } from './lib/funding.js';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const dry = process.argv.includes('--dry');
const to = arg('to', null);                       // diagnostic: stop at a past date (implies --dry)
const acceptReason = arg('accept-change', null);
const ledgerPath = path.join(ROOT, arg('ledger', 'paper/ledger.json'));
const reportPath = path.join(path.dirname(ledgerPath), 'REPORT.md');
const writeOut = !dry && !to;

const book = PAPER_BOOK;
const now = new Date().toISOString();

// ── 1. Fingerprint gate ───────────────────────────────────────────
const fp = bookFingerprint(book);
const prev = fs.existsSync(ledgerPath) ? JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) : null;

if (prev && prev.book.id !== book.id) {
  console.error(`✗ ledger ${path.relative(ROOT, ledgerPath)} belongs to book "${prev.book.id}", config is "${book.id}".`);
  console.error(`  A new book needs its own ledger (--ledger paper/<id>.json) — never continue one book's history under another's rules.`);
  process.exit(2);
}

const accepted = [...(prev?.book.acceptedChanges ?? [])];
if (prev && prev.book.hash !== fp.hash) {
  const changed = Object.keys({ ...prev.book.sources, ...fp.sources })
    .filter(f => prev.book.sources[f] !== fp.sources[f]);
  if (!acceptReason) {
    console.error(`✗ FROZEN SOURCES CHANGED since the ledger was last written:`);
    for (const f of changed) console.error(`    ${f}`);
    console.error(`\n  The paper book's rules are pre-registered. If this change is deliberate`);
    console.error(`  (a bug fix, a documented amendment), re-run with:`);
    console.error(`    npm run paper -- --accept-change "<what changed and why>"`);
    console.error(`  and record it in docs/PAPER-TEST-PROTOCOL.md. Any trade whose logged outcome`);
    console.error(`  the change would alter is kept as logged and reported as DRIFT.`);
    process.exit(2);
  }
  accepted.push({ at: now, reason: acceptReason, changed, fromHash: prev.book.hash, toHash: fp.hash });
}

console.log(`\n⬡ PAPER BOOK ${book.id} · start ${book.start} · ${book.sleeves.map(s => s.code).join(' + ')} · ${book.symbols.length} symbols${to ? ` · to ${to} (diagnostic)` : ''}${dry ? ' · DRY' : ''}`);

// ── 2. Funding (best effort — a network failure falls back to the cache) ─
const startMs = Date.parse(`${book.start}T00:00:00Z`);
const fundingBySymbol = {};
for (const symbol of book.symbols) {
  try {
    fundingBySymbol[symbol] = to ? readFunding(symbol) : await updateFunding(symbol, startMs - 30 * 86_400_000);
  } catch (e) {
    console.warn(`  ⚠ funding ${symbol}: ${e.message} — using cache`);
    fundingBySymbol[symbol] = readFunding(symbol);
  }
}

// ── 3. Recompute the book (replay refreshes the kline cache tail) ─
const result = await runBook(book, {
  to, fundingBySymbol,
  onSymbol: (key, ps) => {
    if (ps.error) console.log(`  ${key.padEnd(14)} ✗ ${ps.error}`);
    else console.log(`  ${key.padEnd(14)} ${String(ps.bars).padStart(4)} bars · ${String(ps.signals).padStart(3)} signals · last bar ${iso(ps.lastBar)}` +
      (ps.errors?.analyze || ps.errors?.score ? ` · ⚠ errors analyze ${ps.errors.analyze} score ${ps.errors.score}` : ''));
  },
});

const failed = Object.entries(result.perSymbol).filter(([, ps]) => ps.error);
if (failed.length && writeOut) {
  console.error(`\n✗ ${failed.length} sleeve×symbol run(s) failed — ledger NOT updated (a partial recompute would read as vanished signals).`);
  process.exit(1);
}

// ── 4. Merge into the ledger ──────────────────────────────────────
const merged = mergeLedger(prev?.entries ?? {}, result.entries, now);
const ledger = {
  // Self-describing: the panel reads the book's rule and references from here
  // (it cannot import book.js, which needs node's fs/crypto).
  book: {
    id: book.id, start: book.start, protocol: book.protocol,
    symbols: book.symbols, windowDays: book.windowDays, rule: book.rule,
    sleeves: book.sleeves.map(s => ({ code: s.code, role: s.role, scenario: s.scenario.id, tf: s.tf, entry: s.entry, exit: s.exit, reference: s.reference, referenceSource: s.referenceSource })),
    hash: fp.hash, sources: fp.sources, acceptedChanges: accepted,
  },
  updatedAt: now,
  asOf: result.asOf,
  runs: [...(prev?.runs ?? []), { at: now, asOf: result.asOf, events: merged.events.length, drift: merged.drift.length }],
  entries: merged.entries,
  events: [...(prev?.events ?? []), ...merged.events],
  drift: [...(prev?.drift ?? []), ...merged.drift],
};

// ── 5. Report ─────────────────────────────────────────────────────
const report = renderReport(ledger, merged, result);
console.log('\n' + report);

if (writeOut) {
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1));
  fs.writeFileSync(reportPath, report);
  console.log(`→ ${path.relative(ROOT, ledgerPath)} · ${path.relative(ROOT, reportPath)}\n`);
} else {
  console.log(`(nothing written — ${to ? '--to is a diagnostic' : '--dry'})\n`);
}
if (merged.drift.length) process.exitCode = 3;

// ══════════════════════════════════════════════════════════════════
function iso(ms) { return ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : '—'; }
function px(v) { return Number.isFinite(v) ? String(+v.toPrecision(6)) : '—'; }
function r(v, d = 2) { return Number.isFinite(v) ? (v >= 0 ? '+' : '') + v.toFixed(d) : '—'; }

function renderReport(ledger, merged, result) {
  const all = Object.values(ledger.entries);
  const asOf = ledger.asOf;
  const L = [];
  const day = Math.max(0, Math.floor((asOf - Date.parse(`${book.start}T00:00:00Z`)) / 86_400_000));

  L.push(`# Paper book \`${book.id}\` — status`, '');
  L.push(`_Generated by \`npm run paper\` at ${ledger.updatedAt}. Do not edit by hand._`, '');
  L.push(`As of **${iso(asOf)} UTC** (newest closed bar) · forward start **${book.start}** · day ${day} of ${book.windowDays} · frozen-source hash \`${ledger.book.hash.slice(0, 12)}\``, '');
  L.push(`> **Paper only**: simulated fills, no orders, no capital. Not investment advice. Rules: \`${book.protocol}\`.`);
  L.push(`> A GO lets you keep collecting forward evidence. It is never permission to trade live.`, '');

  // Sleeves
  L.push(`## Sleeves`, '');
  L.push(`| sleeve | role | closed | open | pending | E[R] net | 95% CI | WR | total R | trailing reading | **state** |`);
  L.push(`|---|---|--:|--:|--:|--:|---|--:|--:|---|---|`);
  const states = {};
  for (const s of book.sleeves) {
    const es = all.filter(e => e.sleeve === s.code);
    const st = bookState(es, { start: book.start, asOf, reference: s.reference, rule: book.rule, windowDays: book.windowDays });
    states[s.code] = st;
    const a = st.all;
    const cnt = (x) => es.filter(e => e.status === x).length;
    L.push(`| ${s.code} | ${s.role} | ${cnt(STATUS.CLOSED)} | ${cnt(STATUS.OPEN)} | ${cnt(STATUS.PENDING)} | ${a.n ? r(a.expectancyR, 3) : '—'} | ${a.ci95 ? `[${a.ci95.lo}, ${a.ci95.hi}]` : '—'} | ${a.n ? a.winRate + '%' : '—'} | ${a.n ? r(a.totalR, 1) : '—'} | ${st.reading} (ref ${s.reference}) | **${st.state}** |`);
  }
  L.push('');
  L.push(`States: **COLLECTING** until ≥${book.windowDays} days *and* ≥${book.rule.minTrades} closed trades (the reading is shown but decides nothing yet) · **GO** trailing E[R] ≥ reference · **WATCH** positive but < ${book.rule.watchBelowFrac}× reference · **KILL** trailing E[R] < 0 (circuit-breaker, halt and review) · **RETIRE** two consecutive completed-window KILLs, or a completed window with CI upper bound < 0.`, '');

  // Open
  const open = all.filter(e => e.status === STATUS.OPEN).sort((a, b) => a.trade.entryTime - b.trade.entryTime);
  L.push(`## Open positions (${open.length})`, '');
  if (open.length) {
    L.push(`Marked at the last close, after exit costs and funding to date.`, '');
    L.push(`| sleeve | symbol | dir | entered | entry | stop | target | bars | MTM R (net) | trend |`);
    L.push(`|---|---|---|---|--:|--:|--:|--:|--:|---|`);
    for (const e of open) L.push(`| ${e.sleeve} | ${e.symbol} | ${e.dir} | ${iso(e.trade.entryTime)} | ${px(e.trade.entry)} | ${px(e.plan.sl)} | ${px(e.plan.tp2)} | ${e.trade.bars} | ${r(e.trade.netR ?? e.trade.R)} | ${e.regime?.trend ?? '—'} |`);
  } else L.push(`None.`);
  L.push('');

  // Pending
  const pending = all.filter(e => e.status === STATUS.PENDING).sort((a, b) => a.signalTime - b.signalTime);
  L.push(`## Pending entries (${pending.length})`, '');
  if (pending.length) {
    L.push(`| sleeve | symbol | dir | signal bar | entry | stop | target | note |`);
    L.push(`|---|---|---|---|--:|--:|--:|---|`);
    for (const e of pending) L.push(`| ${e.sleeve} | ${e.symbol} | ${e.dir} | ${iso(e.signalTime)} | ${e.plan.entryMode === 'limit' ? 'limit ' + px(e.plan.anchor) : 'market @ next open'} | ${px(e.plan.sl)} | ${px(e.plan.tp2)} | ${e.note} |`);
  } else L.push(`None.`);
  L.push('');

  // This run
  // Only trade-relevant transitions are listed; signals that never became a
  // position (rejected / expired / skipped) are counted, not itemised.
  L.push(`## This run`, '');
  const TRADE = new Set([STATUS.PENDING, STATUS.OPEN, STATUS.CLOSED]);
  const shown = merged.events.filter(ev => TRADE.has(ev.to) || TRADE.has(ev.from));
  if (!merged.events.length) L.push(`No new signals or status changes.`);
  for (const ev of shown) {
    const e = ledger.entries[ev.id];
    L.push(`- ${e.sleeve} ${e.symbol} ${e.dir} · signal ${iso(e.signalTime)} · ${ev.from ?? 'new'} → **${ev.to}**${e.trade && ev.to === STATUS.CLOSED ? ` · ${e.trade.reason} ${r(e.trade.netR ?? e.trade.R)}R net` : ''}`);
  }
  const quiet = {};
  for (const ev of merged.events) if (!shown.includes(ev)) quiet[ev.to] = (quiet[ev.to] ?? 0) + 1;
  if (Object.keys(quiet).length) {
    L.push(`- plus non-trade signals: ${Object.entries(quiet).map(([k, v]) => `${k} ${v}`).join(' · ')} (itemised in ledger.json → events)`);
  }
  L.push('');

  // Closed
  const closed = all.filter(e => e.status === STATUS.CLOSED).sort((a, b) => b.trade.exitTime - a.trade.exitTime);
  L.push(`## Closed trades (${closed.length}${closed.length > 20 ? ', newest 20' : ''})`, '');
  if (closed.length) {
    L.push(`| exit bar | sleeve | symbol | dir | exit | R (fees) | funding R | **net R** | vol | trend |`);
    L.push(`|---|---|---|---|---|--:|--:|--:|---|---|`);
    for (const e of closed.slice(0, 20)) L.push(`| ${iso(e.trade.exitTime)} | ${e.sleeve} | ${e.symbol} | ${e.dir} | ${e.trade.reason} | ${r(e.trade.R)} | ${r(e.trade.fundingR, 3)} | **${r(e.trade.netR ?? e.trade.R)}** | ${e.regime?.vol ?? '—'} | ${e.regime?.trend ?? '—'} |`);
  } else L.push(`None yet.`);
  L.push('');

  // Regime lens
  L.push(`## By trend regime (closed, net R) — a lens, never a gate`, '');
  L.push(`| sleeve | BULL | BEAR | CHOP |`);
  L.push(`|---|---|---|---|`);
  for (const s of book.sleeves) {
    const cell = (tr) => {
      const xs = closed.filter(e => e.sleeve === s.code && e.regime?.trend === tr).map(e => e.trade.netR ?? e.trade.R);
      return xs.length ? `n ${xs.length} · E ${r(xs.reduce((a, b) => a + b, 0) / xs.length, 3)}` : '—';
    };
    L.push(`| ${s.code} | ${cell('BULL')} | ${cell('BEAR')} | ${cell('CHOP')} |`);
  }
  L.push('');

  // Completed windows
  const anyWindows = book.sleeves.some(s => states[s.code].windows.length);
  if (anyWindows) {
    L.push(`## Completed ${book.windowDays}-day windows`, '');
    L.push(`| sleeve | window | n | E[R] | CI | verdict |`);
    L.push(`|---|---|--:|--:|---|---|`);
    for (const s of book.sleeves) for (const w of states[s.code].windows) {
      L.push(`| ${s.code} | ${iso(w.from).slice(0, 10)} → ${iso(w.to).slice(0, 10)} | ${w.stats.n} | ${w.stats.n ? r(w.stats.expectancyR, 3) : '—'} | ${w.stats.ci95 ? `[${w.stats.ci95.lo}, ${w.stats.ci95.hi}]` : '—'} | ${w.state} |`);
    }
    L.push('');
  }

  // Integrity
  L.push(`## Integrity`, '');
  const acc = {};
  for (const e of all) { acc[e.sleeve] ??= {}; acc[e.sleeve][e.status] = (acc[e.sleeve][e.status] ?? 0) + 1; }
  for (const s of book.sleeves) L.push(`- ${s.code} signal accounting: ${Object.entries(acc[s.code] ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ') || 'no signals yet'}`);
  const noFunding = closed.filter(e => e.trade.fundingR == null).length;
  if (noFunding) L.push(`- ⚠ ${noFunding} closed trade(s) have no funding charge (funding cache missing): read as fees-only.`);
  const errs = Object.entries(result.perSymbol).filter(([, ps]) => ps.errors?.analyze || ps.errors?.score);
  for (const [k, ps] of errs) L.push(`- ⚠ ${k}: replay skipped bars (analyze ${ps.errors.analyze}, score ${ps.errors.score}${ps.errors.firstScoreError ? `: ${ps.errors.firstScoreError}` : ''})`);
  L.push(merged.drift.length
    ? `- ✗ **DRIFT this run: ${merged.drift.length}.** Logged records were kept. Investigate before trusting the book:`
    : `- Drift this run: none (every logged signal, plan and final outcome reproduced).`);
  for (const d of merged.drift) L.push(`  - \`${d.id}\` ${d.kind}: was ${JSON.stringify(d.was)} · now ${JSON.stringify(d.now ?? null)}`);
  if (ledger.drift.length > merged.drift.length) L.push(`- Earlier drift on record: ${ledger.drift.length - merged.drift.length} (see ledger.json → drift).`);
  if (ledger.book.acceptedChanges.length) L.push(`- Accepted source changes on record: ${ledger.book.acceptedChanges.length} (latest: "${ledger.book.acceptedChanges.at(-1).reason}").`);
  L.push('');
  return L.join('\n');
}
