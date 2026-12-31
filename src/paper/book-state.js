// ══════════════════════════════════════════════════════════════════
// PAPER · BOOK STATE — the decision rule, and a sleeve read against it   (pure)
//
// The rule (GO / WATCH / KILL / INSUFFICIENT) is the one fixed in
// docs/PAPER-TEST-PROTOCOL.md. The panel uses this one copy; so did the programs of
// paper-v1, now in archive/node-2026-12/.
// ══════════════════════════════════════════════════════════════════

import { summarize } from './summary.js';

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
