// The paper book ended on 2026-12-31 without a verdict (src/paper/book-end.js). The panel says so everywhere, asks nobody
// to continue it, and never shows S1 or S2 as being on a running book. The ledger itself is not edited.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BOOK, BOOK_RUNS, endOf } from '../src/paper/book-end.js';
import { SCENARIOS, STATUS } from '../src/scenarios/registry.js';
import { bookAnswer, bookModel, barsBehind } from '../src/ui/paper/book-model.js';
import { classifyPip, followed, isRefused, isSetup, PIP, STATUS_TEXT } from '../src/ui/recon/pips.js';
import { scanResult, watchResult } from '../src/ui/recon/result.js';
import { buildBoard, focusOf, noSetupReasons, verdictOf } from '../src/ui/watchdog/board.js';
import { HUBS, MODULES } from '../src/ui/modules.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ledger = () => ({ status: 'ready', error: null, data: JSON.parse(fs.readFileSync(path.join(ROOT, 'paper/ledger.json'), 'utf8')) });
const LATER = Date.parse('2027-06-01T00:00:00Z');

test('the end is the one of the protocol, and belongs to paper-v1 only', () => {
  assert.deepEqual([BOOK.id, BOOK.endedOn, BOOK_RUNS], ['paper-v1', '2026-12-31', false]);
  assert.equal(endOf('paper-v1'), '2026-12-31');
  assert.equal(endOf('paper-v2'), null);
  assert.match(fs.readFileSync(path.join(ROOT, 'docs/PAPER-TEST-PROTOCOL.md'), 'utf8'), /Amendment 2 \(2026-12-31\): the book is ended early/);
});

test('the real ledger reads as an ended book, however long ago that was', () => {
  const l = ledger(), a = bookAnswer(l, LATER);
  assert.equal(a.head, 'ENDED 2026-12-31 · NO VERDICT');
  assert.equal(a.kind, 'plain');
  assert.equal(barsBehind(l.data, LATER), 0);
  assert.equal(bookModel(l.data).endedOn, '2026-12-31');
  assert.match(a.detail, /ended early by the user, on day 117 of 180\. S1 and S2 neither passed nor failed\. Last bar in the ledger: 2026-12-30 12:00 UTC/);
  assert.doesNotMatch(a.detail, /behind|npm|possible verdict/);
});

test('drift and a failed reload still show on an ended book', () => {
  const l = ledger();
  assert.match(bookAnswer({ ...l, data: { ...l.data, drift: [{}] } }, LATER).head, /^1 DRIFT RECORD · ENDED/);
  const stale = bookAnswer({ ...l, status: 'stale', error: 'HTTP 500' }, LATER);
  assert.deepEqual([stale.kind, stale.action], ['stale', 'reload']);
  assert.match(stale.detail, /Last reload failed \(HTTP 500\)/);
});

test('a book with another name is not ended by this', () => {
  const l = ledger(), a = bookAnswer({ ...l, data: { ...l.data, book: { ...l.data.book, id: 'paper-v2' } } }, Date.parse('2026-12-31T08:00:00Z'));
  assert.match(a.head, /^COLLECTING · DAY 117/);
  assert.match(a.detail, /4 closed bars behind/);
});

test('no scenario is on the paper book, and S1 and S2 say what became of theirs', () => {
  assert.deepEqual(SCENARIOS.filter(s => s.status === STATUS.PAPER), []);
  assert.deepEqual(SCENARIOS.filter(s => s.status === STATUS.ENDED).map(s => s.code), ['S1', 'S2']);
  assert.equal(STATUS_TEXT[STATUS.ENDED], 'paper book ended 2026-12-31 · no verdict');
  for (const s of SCENARIOS) assert.ok(STATUS_TEXT[s.status], s.code);
});

// ATR 10, stop at 1000, `room` in ATR from the entry to the stop.
const geo = (room, dir = 'LONG') => { const s = dir === 'LONG' ? 1 : -1; return { dir, sl: 1000, atr: 10, entry: 1000 + s * room * 10, tp1: null, tp2: 1000 + s * 200, tp2R: 9, viable: true, zone: { anchor: 1000 + s * room * 10 } }; };
const eligible = (g) => ({ eligible: true, reason: null, dir: g.dir, vetoed: [], geo: g }), nothing = { eligible: false, reason: 'no-direction', dir: null, vetoed: [] };
const S1 = SCENARIOS.find(s => s.code === 'S1'), S2 = SCENARIOS.find(s => s.code === 'S2'), S6 = SCENARIOS.find(s => s.code === 'S6');

test('pips: S1 and S2 are research now, and still told apart from the other scenarios', () => {
  const setup = classifyPip(eligible(geo(1)), S2), refused = classifyPip(eligible(geo(0.1)), S2), other = classifyPip(eligible(geo(1)), S6);
  assert.deepEqual([setup.pip, refused.pip, other.pip], [PIP.RESEARCH, PIP.LOWRISK, PIP.RESEARCH]);
  assert.deepEqual([setup, refused, other].map(isSetup), [true, false, false]);
  assert.deepEqual([setup, refused, other].map(isRefused), [false, true, false]);
  assert.deepEqual([setup, refused, other].map(followed), [true, true, false]);
  assert.match(refused.summary, /the simulator refuses/);
});

const answer = (pairs, over = {}) => scanResult({
  loaded: true, symbols: Object.keys(pairs), tf: '4h', bookTf: '4h', bar: '12-31 04:00',
  recOf: (s) => pairs[s], isFresh: () => true, inBook: (s) => !s.startsWith('X'), failedOf: () => null, ...over,
});
const rec = (...pips) => ({ pips, compression: { state: 'none' } });

test('the scanner names S1 and S2 setups as research on every pair, never as a paper signal', () => {
  const setup = rec(classifyPip(eligible(geo(1)), S2)), refused = rec(classifyPip(eligible(geo(0.1)), S2)), none = rec(classifyPip(nothing, S2)), other = rec(classifyPip(eligible(geo(1)), S6));
  const a = answer({ BTC: setup, XYZ: setup, ETH: none });
  assert.deepEqual([a.head, a.kind], ['2 SETUPS · RESEARCH ONLY', 'untested']);
  assert.deepEqual(a.setups.map(s => s.kind), ['research', 'research']);
  assert.match(a.detail, /no paper book is running/);
  assert.equal(answer({ BTC: setup }).head, '1 SETUP · RESEARCH ONLY');
  assert.equal(answer({ BTC: none, ETH: other }).head, 'NO S1 OR S2 SETUP');
  assert.equal(answer({ BTC: none }, { run: { done: 1, total: 3 } }).head, 'NO S1 OR S2 SETUP SO FAR');
  const r = answer({ XYZ: refused });
  assert.deepEqual([r.head, r.kind, r.setups[0].kind], ['NO S1 OR S2 SETUP', 'refused', 'refused']);
  assert.match(r.detail, /1 setup below the minimum risk/);
  const hour = answer({ BTC: setup, ETH: refused }, { tf: '1h' });
  assert.equal(hour.setups.length, 1, 'the list holds what the head counts');
  assert.equal(hour.setups[0].kind, 'untested');
  assert.match(hour.detail, /untested: only 4h was ever on a paper book/);
  for (const x of [a, r, hour, answer({ BTC: none })]) assert.doesNotMatch(`${x.head} ${x.detail}`, /PAPER SIGNAL|the paper book trades/);
  assert.doesNotMatch(watchResult({ loaded: true, symbols: ['BTC'], tf: '1h', bookTf: '4h', bar: '', recOf: () => none, isFresh: () => true, failedOf: () => null }).detail, /the paper book trades/);
});

test('the deep view: a setup is research, S1 and S2 come before the others, and nothing is called a paper signal', () => {
  const board = (a, b, c) => buildBoard([a, b, c], [S1, S2, S6]), ask = (b) => verdictOf(b, { tf: '4h', inBook: true });
  const both = board(eligible(geo(1)), eligible(geo(0.1, 'SHORT')), eligible(geo(1)));
  assert.deepEqual([ask(both).kind, ask(both).headline], ['untested', 'SETUP, RESEARCH ONLY · S1 LONG · no paper book is running']);
  assert.equal(focusOf(both).code, 'S1');
  assert.deepEqual(ask(both).research.map(b => b.code), ['S6']);
  assert.match(noSetupReasons(both)[0], /^S2: eligible SHORT/);
  const refused = board(nothing, eligible(geo(0.1)), eligible(geo(1)));
  assert.match(ask(refused).headline, /^BELOW THE MINIMUM RISK · S2 LONG · the simulator refuses/);
  assert.equal(focusOf(refused).code, 'S2');
  const other = board(nothing, nothing, eligible(geo(1)));
  assert.equal(ask(other).headline, 'NO S1 OR S2 SETUP · research-only eligible: S6 LONG');
  assert.equal(noSetupReasons(other).length, 2);
  assert.equal(ask(board(nothing, nothing, nothing)).headline, 'NO S1 OR S2 SETUP ON THIS BAR');
});

test('the hubs name the end, and no text asks anyone to run the book again', () => {
  const crypto = HUBS.find(h => h.id === 'crypto'), paper = MODULES.find(m => m.id === 'paper');
  assert.match(crypto.desc, /ended 2026-12-31/);
  assert.match(crypto.tag, /NO PAPER BOOK RUNNING/);
  assert.match(paper.desc, /ended 2026-12-31 without a verdict/);
  assert.match(paper.tag, /^ENDED/);
  const files = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).filter(f => f.endsWith('.js'));
  assert.deepEqual(files.filter(f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').includes('npm run paper')), []);
});
