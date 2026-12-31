// ══════════════════════════════════════════════════════════════════
// PAPER · BOOK MODEL — the ledger as the panel reads it (pure)
//
// The sleeve states come from the same code the CLI uses
// (src/paper/book-state.js), so the panel cannot disagree with the
// record. bookAnswer() turns them into the one line that the Paper Book and the
// crypto hub open with: the verdict so far, what it still waits for, and which
// bar the ledger was written to, or that the book has ended (src/paper/book-end.js).
// ══════════════════════════════════════════════════════════════════

import { bookState, STATUS } from '../../paper/book-state.js';
import { BOOK, endOf } from '../../paper/book-end.js';
import { INTERVAL_MS } from '../../config/intervals.js';
import { utc, utcDate } from '../lib/format.js';

const DAY = 86_400_000;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function bookModel(data) {
  const book = data.book;
  const asOf = data.asOf;
  const entries = Object.values(data.entries);
  const startMs = Date.parse(`${book.start}T00:00:00Z`);
  const sleeves = book.sleeves.map(s => {
    const es = entries.filter(e => e.sleeve === s.code);
    const st = bookState(es, { start: book.start, asOf, reference: s.reference, rule: book.rule, windowDays: book.windowDays });
    const count = (k) => es.filter(e => e.status === k).length;
    const accounting = {};
    for (const e of es) accounting[e.status] = (accounting[e.status] ?? 0) + 1;
    return { ...s, es, st, accounting, closed: count(STATUS.CLOSED), open: count(STATUS.OPEN), pending: count(STATUS.PENDING) };
  });
  const byExitDesc = (a, b) => b.trade.exitTime - a.trade.exitTime;
  return {
    data, book, asOf, entries, startMs, sleeves, endedOn: endOf(book.id),
    day: Math.max(0, Math.floor((asOf - startMs) / DAY)),
    decisionAt: startMs + book.windowDays * DAY,
    closed: entries.filter(e => e.status === STATUS.CLOSED).sort(byExitDesc),
    open: entries.filter(e => e.status === STATUS.OPEN).sort((a, b) => a.trade.entryTime - b.trade.entryTime),
    pending: entries.filter(e => e.status === STATUS.PENDING).sort((a, b) => a.signalTime - b.signalTime),
  };
}

/** Closed bars the ledger does not hold yet. asOf is the open time of its newest closed bar. A finished book waits for none. */
export function barsBehind(data, now) {
  if (endOf(data.book.id)) return 0;
  const step = Math.min(...data.book.sleeves.map(s => INTERVAL_MS[s.tf]).filter(Number.isFinite));
  if (!Number.isFinite(step)) return 0;
  const newestClosed = Math.floor(now / step) * step - step;
  return Math.max(0, Math.round((newestClosed - data.asOf) / step));
}

/** bookAnswer(ledger, now) → { kind, head, detail, action: 'reload' | null } */
export function bookAnswer(ledger, now = Date.now()) {
  if (!ledger.data) {
    return ledger.status === 'error'
      ? { kind: 'error', head: 'LEDGER NOT READ', detail: `${ledger.error}.`, action: 'reload' }
      : { kind: 'loading', head: 'READING THE LEDGER', detail: '', action: null };
  }
  const vm = bookModel(ledger.data);
  const { rule, windowDays } = vm.book;
  const collecting = vm.sleeves.every(s => s.st.state === 'COLLECTING');
  const waiting = vm.sleeves.filter(s => s.st.state === 'COLLECTING');
  const drift = ledger.data.drift?.length ?? 0;
  const behind = barsBehind(ledger.data, now);
  const ended = vm.endedOn;

  const parts = [];
  if (ended) parts.push(`${BOOK.id} was ended early by ${BOOK.endedBy}, on day ${vm.day} of ${windowDays}. S1 and S2 neither passed nor failed.`);
  else if (waiting.length) {
    const trades = waiting.map(s => `${s.code} ${s.closed}${s.closed >= rule.minTrades ? ', enough' : ` of ${rule.minTrades}`}`).join('; ');
    parts.push(vm.asOf < vm.decisionAt
      ? `Closed trades: ${trades}. First possible verdict ${utcDate(vm.decisionAt)}.`
      : `Waiting for closed trades: ${trades}.`);
  }
  parts.push(ended ? `Last bar in the ledger: ${utc(vm.asOf)} UTC.` : `Ledger holds bars to ${utc(vm.asOf).slice(5)} UTC${behind ? `, ${plural(behind, 'closed bar')} behind` : ''}.`);
  if (ledger.status === 'stale') parts.push(`Last reload failed (${ledger.error}).`);

  const verdict = ended ? `ENDED ${ended} · NO VERDICT` : collecting ? `COLLECTING · DAY ${vm.day} OF ${windowDays}` : vm.sleeves.map(s => `${s.code} ${s.st.state}`).join(' · ');
  return {
    kind: drift ? 'error' : behind || ledger.status === 'stale' ? 'stale' : 'plain',
    head: drift ? `${plural(drift, 'DRIFT RECORD', 'DRIFT RECORDS')} · ${verdict}` : verdict,
    detail: parts.join(' '),
    action: ledger.status === 'stale' ? 'reload' : null,
  };
}
