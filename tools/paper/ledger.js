// ══════════════════════════════════════════════════════════════════
// PAPER · LEDGER   (pure — no I/O, no network)
//
// The forward paper book is recomputed from scratch on every run (same code +
// newer bars ⇒ same signals), then MERGED into the committed ledger. The merge
// is where the integrity lives:
//
//   • a signal, once logged, never disappears — signals are a function of the
//     bars up to the signal bar only, so a recompute that loses one means the
//     code or the data changed underneath the book;
//   • a signal's PLAN (dir / stop / target) is frozen at the signal bar;
//   • a FINAL outcome (closed, expired, rejected) is immutable.
//
// Any violation is recorded as DRIFT and the logged record is KEPT, never
// overwritten. A quiet rewrite of forward history is the one failure a paper
// test cannot survive — it turns a pre-registered test back into a backtest.
//
// The decision rule (GO / WATCH / KILL / INSUFFICIENT) is in src/paper/book-state.js, which the panel uses too.
// ══════════════════════════════════════════════════════════════════

import { FINAL } from '../../src/paper/book-state.js';

export { FINAL, PAPER_RULE, STATUS, WINDOW_DAYS, asTrade, bookState, classifyWindow } from '../../src/paper/book-state.js';

// ── Merge ─────────────────────────────────────────────────────────
const num = (v) => (Number.isFinite(v) ? v : null);
function same(a, b) {
  a = num(a); b = num(b);
  if (a === null || b === null) return a === b;
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
}

function planChanged(p, c) {
  return p.dir !== c.dir || !same(p.plan?.sl, c.plan?.sl) || !same(p.plan?.tp2, c.plan?.tp2);
}

function sameOutcome(p, c) {
  return p.status === c.status
    && (p.note ?? null) === (c.note ?? null)
    && same(p.trade?.R, c.trade?.R)
    && same(p.trade?.exitTime, c.trade?.exitTime);
}

const brief = (e) => ({ status: e.status, note: e.note ?? null, R: e.trade?.R ?? null, exitTime: e.trade?.exitTime ?? null });

/**
 * mergeLedger(prevEntries, computed, now) → { entries, events, drift }
 *
 * prevEntries — { [id]: entry } from the committed ledger ({} on the first run)
 * computed    — entries from this run's recompute (tools/paper/engine.js)
 * now         — ISO timestamp of this run
 *
 * events are status transitions (null → X for a new signal); drift lists every
 * integrity violation, with the logged record kept.
 */
export function mergeLedger(prevEntries = {}, computed, now) {
  const entries = {};
  const events = [];
  const drift = [];
  const seen = new Set();

  for (const c of computed) {
    seen.add(c.id);
    const p = prevEntries[c.id];

    if (!p) {
      entries[c.id] = { ...c, firstSeenAt: now, updatedAt: now };
      events.push({ at: now, id: c.id, from: null, to: c.status });
      continue;
    }

    if (planChanged(p, c)) {
      entries[c.id] = p;
      drift.push({ at: now, id: c.id, kind: 'plan-changed', was: { dir: p.dir, ...p.plan }, now: { dir: c.dir, ...c.plan } });
      continue;
    }

    if (FINAL.has(p.status)) {
      if (!sameOutcome(p, c)) {
        drift.push({ at: now, id: c.id, kind: 'final-changed', was: brief(p), now: brief(c) });
        entries[c.id] = p;
      } else if (p.trade && p.trade.fundingR == null && c.trade?.fundingR != null) {
        // Funding rows arrived after the close was logged: fill the charge in.
        // The fee-only outcome is unchanged (checked above), so this is not drift.
        entries[c.id] = { ...p, trade: c.trade, updatedAt: now };
      } else {
        entries[c.id] = p;
      }
      continue;
    }

    entries[c.id] = { ...c, firstSeenAt: p.firstSeenAt, updatedAt: now };
    if (p.status !== c.status) events.push({ at: now, id: c.id, from: p.status, to: c.status });
  }

  for (const [id, p] of Object.entries(prevEntries)) {
    if (seen.has(id)) continue;
    entries[id] = p;
    drift.push({ at: now, id, kind: 'vanished', was: brief(p) });
  }

  return { entries, events, drift };
}
