// ══════════════════════════════════════════════════════════════════
// PAPER · LEDGER + DECISION RULE   (pure — no I/O, no network)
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
// The decision rule (GO / WATCH / KILL / INSUFFICIENT) is the one fixed in
// docs/PAPER-TEST-PROTOCOL.md; tools/paper-monitor.js imports it from here so
// there is exactly one copy.
// ══════════════════════════════════════════════════════════════════

import { summarize } from '../harness/simulator.js';

// ── Pre-committed decision rule (fixed before live data) ──────────
// KILL floor is 0 (the edge must not be negative over a window); WATCH floor
// is half the reference (a soft edge is tolerated, an inverted one is not);
// minimum n guards against declaring anything on a handful of trades.
export const PAPER_RULE = Object.freeze({
  minTrades: 20,                 // below this: INSUFFICIENT, keep paper-trading
  killBelowR: 0.0,               // window E[R] < 0 over a full window ⇒ KILL
  watchBelowFrac: 0.5,           // < 50% of reference ⇒ WATCH (soft, not dead)
});

/** 6 months × 30 days — the same span paper-monitor's `--months 6` reads. */
export const WINDOW_DAYS = 180;
const DAY = 86_400_000;

export const STATUS = Object.freeze({
  PENDING:  'PENDING',    // signal printed; entry not yet resolved (next bar / resting limit)
  OPEN:     'OPEN',       // filled, still running — marked to the last close
  CLOSED:   'CLOSED',     // exited — final
  EXPIRED:  'EXPIRED',    // limit never filled / invalidated before fill — final
  SKIPPED:  'SKIPPED',    // sleeve already had a position on the symbol (one at a time)
  REJECTED: 'REJECTED',   // geometry below the reward floor — final
  NO_TRADE: 'NO_TRADE',   // degenerate geometry (zero risk) — final
});
export const FINAL = new Set([STATUS.CLOSED, STATUS.EXPIRED, STATUS.REJECTED, STATUS.NO_TRADE]);

/**
 * classifyWindow(stats, reference, rule) → 'INSUFFICIENT' | 'KILL' | 'WATCH' | 'GO'
 * stats is a summarize() result over the window's trades.
 */
export function classifyWindow(stats, reference, rule = PAPER_RULE) {
  if (!stats || !(stats.n >= rule.minTrades)) return 'INSUFFICIENT';
  if (stats.expectancyR < rule.killBelowR) return 'KILL';
  if (stats.expectancyR < rule.watchBelowFrac * reference) return 'WATCH';
  return 'GO';
}

/** A CLOSED ledger entry as a simulator-shaped trade, R net of funding when charged. */
export function asTrade(e) {
  return {
    R: e.trade.netR ?? e.trade.R,
    bars: e.trade.bars,
    reason: e.trade.reason,
    openTime: e.signalTime,
    dir: e.dir,
  };
}

/**
 * bookState(entries, { start, asOf, reference, rule, windowDays }) → state
 *
 * Reads ONE sleeve's forward entries against the protocol:
 *   reading   — the rule applied to the trailing window (never earlier than start)
 *   windows   — completed, non-overlapping windows since start, each classified
 *   retire    — two consecutive completed KILLs, or a completed window whose CI
 *               upper bound is below zero (significantly negative, not just noisy)
 *   state     — RETIRE | COLLECTING (horizon not met: ≥ windowDays elapsed AND
 *               ≥ minTrades closed) | the reading
 */
export function bookState(entries, { start, asOf, reference, rule = PAPER_RULE, windowDays = WINDOW_DAYS }) {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const W = windowDays * DAY;
  const closed = entries.filter(e => e.status === STATUS.CLOSED && e.trade).map(asTrade)
    .sort((a, b) => a.openTime - b.openTime);

  const trailFrom = Math.max(startMs, asOf - W);
  const trailing = summarize(closed.filter(t => t.openTime >= trailFrom));
  const reading = classifyWindow(trailing, reference, rule);

  const windows = [];
  for (let k = 0; startMs + (k + 1) * W <= asOf; k++) {
    const a = startMs + k * W, b = a + W;
    const stats = summarize(closed.filter(t => t.openTime >= a && t.openTime < b));
    windows.push({ from: a, to: b, stats, state: classifyWindow(stats, reference, rule) });
  }

  const last2 = windows.slice(-2);
  const retire = (last2.length === 2 && last2.every(w => w.state === 'KILL'))
    || windows.some(w => w.stats.n >= rule.minTrades && w.stats.ci95 && w.stats.ci95.hi < 0);

  const daysElapsed = Math.max(0, Math.floor((asOf - startMs) / DAY));
  const horizonMet = asOf - startMs >= W && closed.length >= rule.minTrades;
  const state = retire ? 'RETIRE' : horizonMet ? reading : 'COLLECTING';

  return { all: summarize(closed), trailing, trailFrom, reading, windows, retire, horizonMet, daysElapsed, state };
}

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
