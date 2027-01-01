// ══════════════════════════════════════════════════════════════════
// RECON · RESULT — what a scan says about one bar, in one line
//
// Pure. TradeRecon is opened to ask "is there a paper signal on this bar, and
// will the book take it?", or while no book runs "is there an S1 or S2 setup?".
// The Predictive Engine is asked "is anything squeezed or releasing?". Both answers rest on the same thing: how many pairs were read on
// this bar, how many still show an older one, and which failed.
//
// Only records of the newest closed bar count. A negative is claimed only when
// every pair in the scope was read; until then it is "so far".
// ══════════════════════════════════════════════════════════════════

import { BOOK_RUNS } from '../../paper/book-end.js';
import { isRefused, isSetup } from './pips.js';
import { isBeyondStop } from './min-risk.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * readScope({ … }) → { fresh[], scanned, total, old, failed[], partial, read, action, blocked }
 *   symbols    the scope, in display order
 *   recOf      symbol → newest scan record or null
 *   isFresh    record → is it the newest closed bar?
 *   failedOf   symbol → error text of its last failed scan, or null
 *   run        { done, total } while a scan is running, else null
 *   read       the coverage sentence
 *   action     'reload' | 'retry' | null — the way out of a failed state
 *   blocked    { kind, head, detail } when nothing can be said about the bar yet, else null
 */
export function readScope({ loaded, loadError = null, symbols, recOf, isFresh, failedOf, run = null, tf, bookTf, bookRuns = BOOK_RUNS, bar }) {
  const s = { fresh: [], scanned: 0, total: symbols.length, old: 0, failed: [], partial: true, read: '', action: null, blocked: null };
  if (!loaded) {
    return loadError
      ? { ...s, action: 'reload', blocked: { kind: 'error', head: 'BINANCE NOT REACHABLE', detail: `The pair list did not load (${loadError}). Trying again every 20 s.` } }
      : { ...s, blocked: { kind: 'loading', head: 'LOADING THE PAIR LIST', detail: '' } };
  }
  if (!symbols.length) return { ...s, blocked: { kind: 'empty', head: 'NO PAIRS IN THIS SCOPE', detail: 'Choose another scope.' } };

  for (const symbol of symbols) {
    const rec = recOf(symbol);
    if (rec && isFresh(rec)) s.fresh.push({ symbol, rec });
    else if (failedOf(symbol)) s.failed.push(symbol);
    else if (rec) s.old++;
  }
  s.scanned = s.fresh.length;
  s.partial = !!run || s.scanned < s.total;
  s.action = s.failed.length && !run ? 'retry' : null;
  const missing = [
    s.old && `${s.old} still on an older bar`,
    s.failed.length && `${s.failed.length} failed: ${s.failed.slice(0, 3).join(', ')}${s.failed.length > 3 ? ` and ${s.failed.length - 3} more` : ''}`,
  ].filter(Boolean).join(' · ');
  const untested = tf !== bookTf ? ` · untested: ${bookRuns ? `the paper book trades ${bookTf} only` : `only ${bookTf} was ever on a paper book`}` : '';
  s.read = `${s.scanned} of ${plural(s.total, 'pair')} read on the ${bar} bar${missing ? ` · ${missing}` : ''}${untested}`;

  if (!s.scanned && !run) {
    s.blocked = s.failed.length ? { kind: 'error', head: 'SCAN FAILED', detail: s.read }
      : s.old ? { kind: 'stale', head: 'NEW BAR CLOSED', detail: `Nothing read on the ${bar} bar yet · ${plural(s.old, 'pair')} still on an older bar${untested}` }
      : { kind: 'unscanned', head: 'NOT SCANNED YET', detail: s.read };
  }
  return s;
}

/**
 * scanResult({ … readScope's input, inBook }) → { kind, head, detail, setups[], action, … }
 *   inBook     symbol → is it on the paper book?
 *   bookRuns   is there a running paper book? If not, a setup is research, on every pair and timeframe
 *   setups     { symbol, code, dir, kind: 'signal' | 'refused' | 'outside' | 'untested' | 'research' }
 *              with beyond: true when it is refused because its entry lies past its stop
 */
export function scanResult({ inBook, ...scope }) {
  const s = readScope(scope);
  const { run = null, tf, bookTf, bookRuns = BOOK_RUNS } = scope;
  if (s.blocked) return { ...s, ...s.blocked, setups: [] };

  const setups = [];
  for (const { symbol, rec } of s.fresh) {
    for (const p of rec.pips) {
      const at = { symbol, code: p.code, dir: p.dir };
      if (isSetup(p)) setups.push({ ...at, kind: tf !== bookTf ? 'untested' : !bookRuns ? 'research' : inBook(symbol) ? 'signal' : 'outside' });
      // A refusal is only named where setups were ever taken, and while a book runs only for its own pairs.
      else if (isRefused(p) && tf === bookTf && (!bookRuns || inBook(symbol))) setups.push({ ...at, kind: 'refused', ...(isBeyondStop(p) && { beyond: true }) });
    }
  }
  const count = (k) => setups.filter(x => x.kind === k).length;
  const beyond = setups.filter(x => x.beyond).length, below = count('refused') - beyond;
  const refusals = [below && `${plural(below, 'setup')} below the minimum risk`, beyond && `${plural(beyond, 'setup')} with the entry beyond the stop`].filter(Boolean).join(' · ');
  const out = (kind, head, detail = s.read) => ({ ...s, kind, head, detail, setups });

  function withoutBook() {
    const found = setups.length - count('refused');
    const detail = [s.read, refusals, 'no paper book is running'].filter(Boolean).join(' · ');
    if (found) return out('untested', `${plural(found, 'SETUP', 'SETUPS')} · RESEARCH ONLY`, detail);
    if (run && !s.scanned) return out('scanning', 'SCANNING');
    return out(count('refused') ? 'refused' : s.partial ? 'partial' : 'none', `NO S1 OR S2 SETUP${s.partial ? ' SO FAR' : ''}`, detail);
  }

  if (!bookRuns) return withoutBook();
  if (tf !== bookTf) return out('untested', setups.length ? `${plural(setups.length, 'SETUP', 'SETUPS')} · RESEARCH ONLY` : 'NO SETUP · RESEARCH ONLY');
  if (count('signal')) return out('signal', plural(count('signal'), 'PAPER SIGNAL', 'PAPER SIGNALS'));
  const head = s.partial ? 'NO PAPER SIGNAL SO FAR' : 'NO PAPER SIGNAL';
  if (count('refused')) return out('refused', head, `${s.read} · ${refusals}`);
  if (run && !s.scanned) return out('scanning', 'SCANNING');
  return out(s.partial ? 'partial' : 'none', head);
}

/**
 * watchResult({ … readScope's input }) → { kind, head, detail, released[], compressed[], action, … }
 * The Predictive Engine's answer. A squeeze is S2's precondition, so no kind here is a signal.
 */
export function watchResult(scope) {
  const s = readScope(scope);
  if (s.blocked) return { ...s, ...s.blocked, released: [], compressed: [] };
  const inState = (state) => s.fresh.filter(({ rec }) => rec.compression.state === state).map(({ symbol }) => symbol);
  const released = inState('released'), compressed = inState('compressed');
  const found = [released.length && `${released.length} RELEASED`, compressed.length && `${compressed.length} COMPRESSED`].filter(Boolean).join(' · ');
  const head = found || (scope.run && !s.scanned ? 'SCANNING' : s.partial ? 'NOTHING COMPRESSED SO FAR' : 'NOTHING COMPRESSED');
  return { ...s, kind: found ? 'watch' : s.partial ? 'partial' : 'none', head, detail: s.read, released, compressed };
}
