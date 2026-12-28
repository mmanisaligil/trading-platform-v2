// ══════════════════════════════════════════════════════════════════
// RECON · RESULT — what the scan says about one bar, in one line
//
// Pure. The question TradeRecon is opened with is "is there a paper signal on
// this bar, and will the book take it?". This turns the scan cache into that
// answer and says what it rests on: how many pairs were read on this bar, how
// many still show an older one, and which failed.
//
// Only records of the newest closed bar count. "No paper signal" is claimed
// only when every pair in the scope was read; until then it is "so far".
// ══════════════════════════════════════════════════════════════════

import { STATUS } from '../../scenarios/registry.js';
import { PIP } from './pips.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * scanResult({ … }) → { kind, head, detail, setups[], scanned, total, old, failed[], action }
 *   symbols    the scope, in display order
 *   recOf      symbol → newest scan record or null
 *   isFresh    record → is it the newest closed bar?
 *   inBook     symbol → is it on the paper book?
 *   failedOf   symbol → error text of its last failed scan, or null
 *   run        { done, total } while a scan is running, else null
 *   setups     { symbol, code, dir, kind: 'signal' | 'refused' | 'outside' | 'untested' }
 *   action     'reload' | 'retry' | null — the way out of a failed state
 */
export function scanResult({ loaded, loadError = null, symbols, recOf, isFresh, inBook, failedOf, run = null, tf, bookTf, bar }) {
  const base = { setups: [], scanned: 0, total: symbols.length, old: 0, failed: [], action: null };
  if (!loaded) {
    return loadError
      ? { ...base, kind: 'error', head: 'BINANCE NOT REACHABLE', detail: `The pair list did not load (${loadError}). Trying again every 20 s.`, action: 'reload' }
      : { ...base, kind: 'loading', head: 'LOADING THE PAIR LIST', detail: '' };
  }
  if (!symbols.length) return { ...base, kind: 'empty', head: 'NO PAIRS IN THIS SCOPE', detail: 'Choose another scope.' };

  for (const symbol of symbols) {
    const rec = recOf(symbol);
    if (!rec || !isFresh(rec)) {
      if (failedOf(symbol)) base.failed.push(symbol);
      else if (rec) base.old++;
      continue;
    }
    base.scanned++;
    for (const p of rec.pips) {
      const at = { symbol, code: p.code, dir: p.dir };
      if (p.pip === PIP.SIGNAL) base.setups.push({ ...at, kind: tf !== bookTf ? 'untested' : inBook(symbol) ? 'signal' : 'outside' });
      // A refusal is only a fact about the book where the book actually trades.
      else if (p.pip === PIP.LOWRISK && p.status === STATUS.PAPER && tf === bookTf && inBook(symbol)) base.setups.push({ ...at, kind: 'refused' });
    }
  }

  const { scanned, total, old, failed, setups } = base;
  const count = (k) => setups.filter(s => s.kind === k).length;
  const missing = [
    old && `${old} still on an older bar`,
    failed.length && `${failed.length} failed: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? ` and ${failed.length - 3} more` : ''}`,
  ].filter(Boolean).join(' · ');
  const read = `${scanned} of ${plural(total, 'pair')} read on the ${bar} bar${missing ? ` · ${missing}` : ''}`;
  const action = failed.length && !run ? 'retry' : null;
  const untested = tf !== bookTf ? ` · untested: the paper book trades ${bookTf} only` : '';
  const out = (kind, head, detail = read) => ({ ...base, kind, head, detail: detail + untested, action });

  if (!scanned && !run) {
    if (failed.length) return out('error', 'SCAN FAILED');
    if (old) return out('stale', 'NEW BAR CLOSED', `Nothing read on the ${bar} bar yet · ${plural(old, 'pair')} still on an older bar`);
    return out('unscanned', 'NOT SCANNED YET', `0 of ${plural(total, 'pair')} read on the ${bar} bar`);
  }
  if (tf !== bookTf) {
    return out('untested', setups.length ? `${plural(setups.length, 'SETUP', 'SETUPS')} · RESEARCH ONLY` : 'NO SETUP · RESEARCH ONLY');
  }
  if (count('signal')) return out('signal', plural(count('signal'), 'PAPER SIGNAL', 'PAPER SIGNALS'));
  const partial = run || scanned < total;
  const head = partial ? 'NO PAPER SIGNAL SO FAR' : 'NO PAPER SIGNAL';
  if (count('refused')) return out('refused', head, `${read} · ${plural(count('refused'), 'setup')} below the minimum risk`);
  if (run && !scanned) return out('scanning', 'SCANNING');
  return out(partial ? 'partial' : 'none', head);
}
