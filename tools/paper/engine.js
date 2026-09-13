// ══════════════════════════════════════════════════════════════════
// PAPER · FORWARD ENGINE
//
// The paper book is NOT a second implementation of the strategies. It is the
// backtest, pointed at bars that had not printed when the rules were fixed:
//
//   signals   — replay() + evaluate() + the scenario's geometry, exactly as
//               tools/harness/run-veto-scenario.js drives them
//   fills     — simulateTrade(), the same simulator and cost model
//   blocking  — one position per sleeve per symbol (the runners' freeFrom rule)
//   funding   — tools/lib/funding.js, the same charge the cost overlay applied
//   regime    — tools/harness/regime-layer.js regimeAt(), tag only, never a gate
//
// The only thing added is the TAIL: a backtest can resolve every trade because
// its future is in the file; forward, the last few signals have not finished.
// resolveSignals() labels those honestly — PENDING (no entry bar yet, or a
// limit still resting inside its wait window) and OPEN (filled, marked to the
// last close) — instead of letting the simulator's end-of-data exit pass for a
// real close.
// ══════════════════════════════════════════════════════════════════

import { replay } from '../harness/replay.js';
import { simulateTrade, COST_DEFAULTS, EXIT } from '../harness/simulator.js';
import { regimeAt } from '../harness/regime-layer.js';
import { evaluate } from '../../src/scenarios/contract.js';
import { fundingForTrade } from '../lib/funding.js';
import { STATUS } from './ledger.js';

const AVAILABLE = new Set(['klines', 'htfKlines']);
const QV = 7;

/**
 * collectSignals(sleeve, symbol, { start, to }) → { klines, signals, meta }
 * Every bar from `start` that the scenario deems eligible AND for which its
 * geometry resolves. Mirrors run-veto-scenario.js's score/onRecord seam.
 */
export async function collectSignals(sleeve, symbol, { start, to = null }) {
  const signals = [];
  const run = await replay({
    symbol, tf: sleeve.tf, from: start, to, quiet: true,
    score: ({ d, cfg, htfData, regime, slice, funding, oi, ls }) => {
      const base = {
        d, cfg, tf: sleeve.tf, regime, htfData, funding, oi, ls,
        assetClass: 'crypto_perp',
        available: AVAILABLE,
        volumes: slice.map(k => parseFloat(k[QV])),
      };
      const r = evaluate(sleeve.scenario, base, { score: true });
      const geo = r.eligible ? sleeve.geometry(sleeve.scenario.prepare(base, r.dir), cfg) : null;
      return {
        score: r.score ?? null,
        signalState: r.eligible ? 'ELIGIBLE' : (r.reason ?? 'INELIGIBLE'),
        dir: r.dir ?? null,
        geo,
      };
    },
    onRecord: (rec, { result }) => {
      if (result?.geo) signals.push({ index: rec.i, openTime: rec.openTime, score: rec.score, dir: rec.dir, geo: result.geo });
    },
  });
  return { klines: run.klines, signals, meta: run.meta };
}

/**
 * resolveSignals(klines, signals, opts) → ledger entries (pure)
 *
 * opts: { code, symbol, entryMode, exitMode, fundingRows, costs }
 *   costs — simulator overrides (tests zero them to isolate mechanics)
 */
export function resolveSignals(klines, signals, { code, symbol, entryMode, exitMode, fundingRows = null, costs = {} }) {
  const cfg = { ...COST_DEFAULTS, ...costs };
  const simOpts = { entryMode, exitMode, ...costs };
  const lastIdx = klines.length - 1;
  const out = [];
  let freeFrom = -1;

  for (const s of signals) {
    const g = s.geo;
    const e = {
      id: `${code}:${symbol}:${s.openTime}`,
      sleeve: code, symbol,
      dir: g.dir ?? s.dir,
      signalTime: s.openTime,
      score: s.score ?? null,
      plan: {
        entryMode,
        anchor: Number.isFinite(g.zone?.anchor) ? g.zone.anchor : null,
        sl: g.sl, tp1: g.tp1 ?? null, tp2: g.tp2,
        rewardR: g.tp2R ?? null,
      },
      regime: regimeAt(klines, s.index),
      status: null, note: null, trade: null,
    };

    if (!g.viable) { e.status = STATUS.REJECTED; e.note = 'reward-below-floor'; out.push(e); continue; }
    if (s.index <= freeFrom) { e.status = STATUS.SKIPPED; e.note = 'position-open'; out.push(e); continue; }

    const t = simulateTrade(klines, s.index, g, simOpts);
    if (!t) {
      // null = no entry bar yet (signal on the newest closed bar) or zero risk.
      if (s.index >= lastIdx) { e.status = STATUS.PENDING; e.note = 'awaiting-next-bar-open'; }
      else { e.status = STATUS.NO_TRADE; e.note = 'degenerate-risk'; }
      out.push(e); continue;
    }

    if (t.expired) {
      // A limit order whose wait window runs past the newest bar has not
      // expired — it is still resting. Only a full window without a fill is final.
      const resting = entryMode === 'limit' && t.reason === 'no-fill'
        && lastIdx < s.index + 1 + cfg.entryWaitBars;
      e.status = resting ? STATUS.PENDING : STATUS.EXPIRED;
      e.note = resting ? 'limit-resting' : t.reason;
      out.push(e); continue;
    }

    // END_OF_DATA before the timeout = still running; the simulator's exit
    // there is a mark at the last close (with exit costs), not a real close.
    const open = t.reason === EXIT.EOD && t.bars < cfg.timeoutBars;
    const fc = fundingForTrade(t, fundingRows);
    e.status = open ? STATUS.OPEN : STATUS.CLOSED;
    e.trade = {
      entryTime: t.entryTime, entry: t.entry,
      exitTime: t.exitTime, exit: t.exit,
      reason: open ? 'MARK' : t.reason,
      bars: t.bars,
      R: t.R,
      fundingR: fc?.fundingR ?? null,
      settlements: fc?.settlements ?? null,
      netR: fc ? +(t.R + fc.fundingR).toFixed(4) : null,
    };
    out.push(e);
    freeFrom = t.exitIdx;
  }
  return out;
}

/**
 * runBook(book, { to, fundingBySymbol, onSymbol }) → { entries, asOf, perSymbol }
 * Recomputes every sleeve × symbol from the book's start. asOf = the newest
 * closed primary bar seen across the universe.
 */
export async function runBook(book, { to = null, fundingBySymbol = {}, onSymbol = null } = {}) {
  const entries = [];
  const perSymbol = {};
  let asOf = 0;

  for (const sleeve of book.sleeves) {
    for (const symbol of book.symbols) {
      const key = `${sleeve.code}:${symbol}`;
      try {
        const { klines, signals, meta } = await collectSignals(sleeve, symbol, { start: book.start, to });
        const rows = resolveSignals(klines, signals, {
          code: sleeve.code, symbol, entryMode: sleeve.entry, exitMode: sleeve.exit,
          fundingRows: fundingBySymbol[symbol] ?? null,
        });
        entries.push(...rows);
        const lastBar = klines.length ? klines[klines.length - 1][0] : null;
        if (lastBar > asOf) asOf = lastBar;
        perSymbol[key] = { bars: meta.bars, lastBar, signals: signals.length, errors: meta.errors };
      } catch (e) {
        perSymbol[key] = { error: e.message };
      }
      onSymbol?.(key, perSymbol[key]);
    }
  }
  return { entries, asOf, perSymbol };
}
