// ══════════════════════════════════════════════════════════════════
// TEST · Minimum risk — the panel's mark agrees with the simulator's refusal
//
// The simulator refuses a fill closer to its stop than minRiskAtr, so the paper
// book never holds one. The panel's check is only honest if it says "below"
// exactly when simulateTrade says 'risk-below-floor' for a fill at the planned
// price, in both entry modes, and if such a setup is never called a signal.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import { bookAnswer, barsBehind } from '../src/ui/paper/book-model.js';
import { sessionAnswer } from '../src/ui/stocks/session-answer.js';
import assert from 'node:assert/strict';
import { minRiskCheck, minRiskText, entryModeOf, isBeyondStop, roomText, MIN_RISK_ATR } from '../src/ui/recon/min-risk.js';
import { classifyPip, pipTitle, PIP, PIP_GLYPH } from '../src/ui/recon/pips.js';
import { scanResult, watchResult } from '../src/ui/recon/result.js';
import { buildBoard, focusOf, verdictOf, noSetupReasons } from '../src/ui/watchdog/board.js';
import { compressionView } from '../src/ui/predictive/compression.js';
import { simulateTrade, COST_DEFAULTS } from '../tools/harness/simulator.js';
import { SL_BUFFER_ATR } from '../src/scenarios/s2-geometry.js';

// ATR 10, stop at 1000. `room` is the ATR distance from the ENTRY PRICE to the stop.
const ATR = 10, SL = 1000;
const geoAt = ({ room, mode = 'market', dir = 'LONG', closeRoom = 2 }) => {
  const s = dir === 'LONG' ? 1 : -1;
  const at = (r) => SL + s * r * ATR;
  return {
    dir, sl: SL, atr: ATR, entry: mode === 'limit' ? at(closeRoom) : at(room),
    tp1: null, tp2: at(20), tp2R: 9, viable: true, riskAtr: mode === 'limit' ? closeRoom : room,
    zone: { anchor: mode === 'limit' ? at(room) : SL },
  };
};
const bar = (t, o, h, l, c) => [t, String(o), String(h), String(l), String(c), '1', t + 1, '1'];

/** What the simulator does when the fill lands exactly on the planned price. */
function refused(geo, mode, reason = 'risk-below-floor') {
  const open = geo.entry;
  const touch = mode === 'limit' ? geo.zone.anchor : open;      // the entry bar trades down (or up) to the limit
  const bars = [bar(0, open, open, open, open), bar(1, open, Math.max(open, touch), Math.min(open, touch), open), bar(2, open, open, open, open)];
  const t = simulateTrade(bars, 0, geo, { entryMode: mode, slippagePct: 0 });
  return t?.expired === true && t.reason === reason;
}

test('the threshold is the simulator’s own default', () => {
  assert.equal(MIN_RISK_ATR, COST_DEFAULTS.minRiskAtr);
  assert.equal(minRiskCheck(geoAt({ room: 1 })).minAtr, COST_DEFAULTS.minRiskAtr);
});

test('entry modes are the ones paper-v1 traded with: S1 by limit, S2 at market', () => {
  assert.equal(entryModeOf('S1'), 'limit');
  assert.equal(entryModeOf('S2'), 'market');
});

test('agrees with simulateTrade below, at and above the threshold, both modes and sides', () => {
  for (const mode of ['market', 'limit']) for (const dir of ['LONG', 'SHORT']) {
    for (const room of [0.05, 0.2, 0.299, MIN_RISK_ATR, 0.301, 0.5, 1.5]) {
      const geo = geoAt({ room, mode, dir });
      assert.equal(minRiskCheck(geo, mode).state === 'below', refused(geo, mode), `${mode} ${dir} ${room}`);
    }
  }
});

test('a limit entry is measured from the limit, not from the close (riskAtr)', () => {
  const geo = geoAt({ room: 0.1, mode: 'limit', closeRoom: 1.8 });
  assert.ok(geo.riskAtr > MIN_RISK_ATR);                       // riskAtr alone would pass it
  assert.equal(minRiskCheck(geo, 'limit').state, 'below');
  assert.ok(refused(geo, 'limit'));
});

test('a limit at or past the stop is refused, exactly when simulateTrade says anchor-beyond-stop', () => {
  for (const dir of ['LONG', 'SHORT']) for (const room of [-3, -0.1, 0, 0.1, 1]) {
    const geo = geoAt({ room, mode: 'limit', dir }), check = minRiskCheck(geo, 'limit');
    assert.equal(check.state === 'beyond', refused(geo, 'limit', 'anchor-beyond-stop'), `${dir} ${room}`);
    assert.equal(check.state === 'beyond', room <= 0);
  }
  assert.match(minRiskText(minRiskCheck(geoAt({ room: -1, mode: 'limit' }), 'limit')), /limit entry lies below the stop → the paper book refuses it/);
  assert.match(minRiskText(minRiskCheck(geoAt({ room: -1, mode: 'limit', dir: 'SHORT' }), 'limit'), { onBook: false }), /above the stop → the simulator refuses it/);
  assert.equal(minRiskCheck({ ...geoAt({ room: -1, mode: 'limit' }), atr: undefined }, 'limit').state, 'beyond');
  assert.equal(minRiskCheck(geoAt({ room: -1 })).state, 'unknown');      // a market entry has no such case: its geometry is never built
});

test('no ATR, or no price, is unknown rather than a pass or a refusal', () => {
  assert.equal(minRiskCheck({ ...geoAt({ room: 0.1 }), atr: undefined }).state, 'unknown');
  assert.equal(minRiskCheck({ ...geoAt({ room: 0.1, mode: 'limit' }), zone: {} }, 'limit').state, 'unknown');
  assert.equal(minRiskCheck(null).state, 'unknown');
  assert.equal(minRiskText(minRiskCheck(null)), null);
});

test('the shown room never rounds up to the minimum', () => {
  assert.equal(roomText(0.2999), '0.29');
  assert.equal(roomText(0.3), '0.30');
});

test('the words claim a refusal for a limit, and only a planned risk for a market entry', () => {
  const limit = minRiskText(minRiskCheck(geoAt({ room: 0.1, mode: 'limit' }), 'limit'));
  const market = minRiskText(minRiskCheck(geoAt({ room: 0.1 })));
  assert.match(limit, /limit entry only 0\.10 ATR from the stop.*the paper book refuses it/);
  assert.match(market, /planned risk 0\.10 ATR.*refuses a fill this close/);
  assert.match(minRiskText(minRiskCheck(geoAt({ room: 0.1 })), { onBook: false }), /the simulator refuses/);
});

const S1 = { code: 'S1', status: 'paper' }, S2 = { code: 'S2', status: 'paper' }, S6 = { code: 'S6', status: 'parked' };
const eligible = (geo) => ({ eligible: true, reason: null, dir: geo.dir, vetoed: [], geo });

test('pips: a setup below the minimum risk is never a signal, whatever its reward', () => {
  const p = classifyPip(eligible({ ...geoAt({ room: 0.02 }), tp2R: 1223 }), S2);
  assert.equal(p.pip, PIP.LOWRISK);
  assert.ok(PIP_GLYPH[p.pip]);
  assert.match(pipTitle(p), /below the 0\.30 ATR minimum/);
  assert.equal(classifyPip(eligible(geoAt({ room: 0.1, mode: 'limit' })), S1).pip, PIP.LOWRISK);
  assert.equal(classifyPip(eligible(geoAt({ room: 0.1 })), S6).pip, PIP.LOWRISK);
  assert.equal(classifyPip(eligible(geoAt({ room: 1 })), S2).pip, PIP.SIGNAL);
  assert.equal(classifyPip(eligible({ ...geoAt({ room: 0.1 }), viable: false }), S2).pip, PIP.SUBR);
});

test('pips: an entry past the stop is refused on both screens, whatever its reward', () => {
  const p = classifyPip(eligible({ ...geoAt({ room: -1.4, mode: 'limit' }), tp2R: 4 }), S1);
  assert.equal(p.pip, PIP.LOWRISK);
  assert.ok(isBeyondStop(p));
  assert.match(pipTitle(p), /limit entry lies below the stop/);
  assert.ok(!isBeyondStop(classifyPip(eligible(geoAt({ room: 0.1, mode: 'limit' })), S1)));
  const r = answer({ ZEC: { pips: [p] }, BTC: { pips: [setup('S2', PIP.LOWRISK)] } }, { bookRuns: false });
  assert.equal(r.head, 'NO S1 OR S2 SETUP');
  assert.equal(r.kind, 'refused');
  assert.match(r.detail, /1 setup below the minimum risk · 1 setup with the entry beyond the stop/);
  assert.deepEqual(r.setups[0], { symbol: 'ZEC', code: 'S1', dir: 'LONG', kind: 'refused', beyond: true });
  assert.doesNotMatch(answer({ ZEC: { pips: [p] } }).detail, /minimum risk/);
});

test('watchdog: the verdict names the refusal, and the levels follow the same scenario', () => {
  const entry = (e, label) => ({ ...e, scenario: { label, vetoes: [] } });
  const entries = [entry(S6, 'Break & Retest'), entry(S2, 'Compression Breakout')];
  const board = buildBoard([eligible(geoAt({ room: 1 })), eligible(geoAt({ room: 0.1, dir: 'SHORT' }))], entries);
  const v = verdictOf(board, { tf: '4h', inBook: true, bookRuns: true });
  assert.equal(v.kind, 'lowrisk');
  assert.match(v.headline, /BELOW THE MINIMUM RISK · S2 SHORT/);
  assert.deepEqual(v.signals, []);
  assert.equal(focusOf(board).code, 'S2');
  assert.match(noSetupReasons(board)[0], /planned risk 0\.10 ATR/);
});

test('predictive: the nearest release close that leaves the minimum risk comes from both constants', () => {
  const c = compressionView({ highs: [104, 104], lows: [100, 100], price: 102, atr: 2, volRatio: 1, squeeze: null });
  assert.equal(c.minRiskAtr, COST_DEFAULTS.minRiskAtr);
  assert.ok(Math.abs(c.minBeyondAtr - (COST_DEFAULTS.minRiskAtr - SL_BUFFER_ATR)) < 1e-12);
});

// ── TradeRecon's answer line (src/ui/recon/result.js) ─────────────
const setup = (code, pip, status = 'paper') => ({ code, pip, status, dir: 'LONG' });
const answer = (pairs, over = {}) => scanResult({
  loaded: true, symbols: Object.keys(pairs), tf: '4h', bookTf: '4h', bookRuns: true, bar: '12-28 12:00',
  recOf: (s) => pairs[s]?.pips ? pairs[s] : null, isFresh: (r) => !r.old,
  inBook: (s) => !s.startsWith('X'), failedOf: (s) => pairs[s]?.failed ?? null, ...over,
});

test('answer: a refused setup is named, and never makes a paper signal', () => {
  const r = answer({ AVAX: { pips: [setup('S2', PIP.LOWRISK)] }, BTC: { pips: [] } });
  assert.equal(r.kind, 'refused');
  assert.equal(r.head, 'NO PAPER SIGNAL');
  assert.match(r.detail, /1 setup below the minimum risk/);
  assert.deepEqual(r.setups, [{ symbol: 'AVAX', code: 'S2', dir: 'LONG', kind: 'refused' }]);
});

test('answer: only a book pair on the book timeframe, read on this bar, is a paper signal', () => {
  const sig = { pips: [setup('S1', PIP.SIGNAL)] };
  assert.equal(answer({ BTC: sig }).head, '1 PAPER SIGNAL');
  assert.equal(answer({ BTC: sig, ETH: sig }).head, '2 PAPER SIGNALS');
  assert.equal(answer({ XBTC: sig }).head, 'NO PAPER SIGNAL');
  assert.equal(answer({ XBTC: sig }).setups[0].kind, 'outside');
  assert.equal(answer({ BTC: sig }, { tf: '1h' }).head, '1 SETUP · RESEARCH ONLY');
  const old = answer({ BTC: { ...sig, old: true } });
  assert.equal(old.kind, 'stale');
  assert.deepEqual(old.setups, []);
});

test('answer: "no paper signal" is claimed outright only when every pair was read', () => {
  const none = { pips: [] };
  assert.equal(answer({ A: none, B: none }).head, 'NO PAPER SIGNAL');
  for (const other of [{}, { failed: 'Failed to fetch' }, { pips: [], old: true }]) {
    assert.equal(answer({ A: none, B: other }).head, 'NO PAPER SIGNAL SO FAR');
  }
  assert.equal(answer({ A: none, B: none }, { run: { done: 2, total: 5 } }).head, 'NO PAPER SIGNAL SO FAR');
  const part = answer({ A: none, B: { failed: 'Failed to fetch' } });
  assert.match(part.detail, /1 of 2 pairs read .* 1 failed: B/);
  assert.equal(part.action, 'retry');
});

test('answer: a squeeze is counted on this bar only, and is never a signal', () => {
  const rec = (state, old = false) => ({ pips: [], old, compression: { state } });
  const watch = (pairs, over = {}) => watchResult({
    loaded: true, symbols: Object.keys(pairs), tf: '4h', bookTf: '4h', bookRuns: true, bar: '12-28 12:00',
    recOf: (s) => pairs[s], isFresh: (r) => !r.old, failedOf: () => null, ...over,
  });
  const r = watch({ A: rec('compressed'), B: rec('released'), C: rec('none'), D: rec('compressed', true) });
  assert.equal(r.head, '1 RELEASED · 1 COMPRESSED');
  assert.deepEqual([r.released, r.compressed], [['B'], ['A']]);
  assert.notEqual(r.kind, 'signal');
  assert.equal(watch({ C: rec('none') }).head, 'NOTHING COMPRESSED');
  assert.equal(watch({ C: rec('none'), D: rec('none', true) }).head, 'NOTHING COMPRESSED SO FAR');
});

test('answer: nothing read is a fault or an open question, never "none"', () => {
  assert.equal(answer({ A: {} }).kind, 'unscanned');
  assert.equal(answer({ A: { failed: 'x' } }).kind, 'error');
  assert.equal(answer({}, { loaded: false }).kind, 'loading');
  assert.equal(answer({}, { loaded: false, loadError: 'Failed to fetch' }).action, 'reload');
});

// ── the Paper Book's and the stock screens' answer lines ──────────
const H4 = 4 * 3_600_000;
const bookLedger = (over = {}, status = 'ready') => {
  const asOf = Date.parse('2026-12-28T12:00:00Z');
  const sleeve = (code) => ({ code, role: 'core', tf: '4h', reference: 0.2 });
  const trade = (i, sleeveCode) => [`${sleeveCode}${i}`, { sleeve: sleeveCode, status: 'CLOSED', signalTime: asOf - (i + 2) * H4, dir: 'LONG', trade: { R: 1, bars: 1, reason: 'TP', exitTime: asOf - i * H4 } }];
  return { status, error: status === 'stale' ? 'ledger HTTP 500' : null, data: {
    book: { start: '2026-09-04', windowDays: 180, rule: { minTrades: 20, killBelowR: 0, watchBelowFrac: 0.5 }, sleeves: [sleeve('S2'), sleeve('S1')] },
    asOf, drift: [], entries: Object.fromEntries([...Array.from({ length: 8 }, (_, i) => trade(i, 'S2')), ...Array.from({ length: 28 }, (_, i) => trade(i, 'S1'))]), ...over } };
};

test('book answer: collecting, with what each sleeve still needs and the first verdict date', () => {
  const now = Date.parse('2026-12-28T19:16:00Z');   // the 16:00 bar is still open
  const a = bookAnswer(bookLedger(), now);
  assert.equal(a.head, 'COLLECTING · DAY 115 OF 180');
  assert.equal(a.kind, 'plain');
  assert.match(a.detail, /S2 8 of 20; S1 28, enough\. First possible verdict 2027-03-03/);
});

test('book answer: a ledger behind the last closed bar says so, exactly at the close', () => {
  const l = bookLedger();
  assert.equal(barsBehind(l.data, Date.parse('2026-12-28T19:59:59Z')), 0);
  assert.equal(barsBehind(l.data, Date.parse('2026-12-28T20:00:00Z')), 1);
  const a = bookAnswer(l, Date.parse('2026-12-29T00:00:01Z'));
  assert.equal(a.kind, 'stale');
  assert.match(a.detail, /2 closed bars behind/);
});

test('book answer: drift leads, an unreadable ledger offers a reload, a failed reload keeps the data', () => {
  const now = Date.parse('2026-12-28T19:16:00Z');
  assert.match(bookAnswer(bookLedger({ drift: [{}, {}] }), now).head, /^2 DRIFT RECORDS · COLLECTING/);
  assert.deepEqual([bookAnswer({ status: 'error', data: null, error: 'x' }).kind, bookAnswer({ status: 'error', data: null, error: 'x' }).action], ['error', 'reload']);
  const s = bookAnswer(bookLedger({}, 'stale'), now);
  assert.equal(s.action, 'reload');
  assert.match(s.head, /^COLLECTING/);
});

test('session answer: open, shut and unknown are three different things', () => {
  assert.equal(sessionAnswer({ ready: true, state: 'RTH', text: 'MARKET OPEN' }).head, 'MARKET OPEN');
  assert.equal(sessionAnswer({ ready: true, state: 'CLOSED', text: 'MARKET CLOSED' }).head, 'MARKET CLOSED');
  for (const [state, text] of [['PRE', 'PRE-MARKET'], ['POST', 'AFTER-HOURS']]) {
    const a = sessionAnswer({ ready: true, state, text });
    assert.equal(a.head, text);
    assert.match(String(a.detail), /regular hours only/);
  }
  assert.equal(sessionAnswer({ ready: false, error: 'HTTP 503' }).head, 'SESSION UNKNOWN');
  assert.equal(sessionAnswer({ ready: false, error: null }).kind, 'loading');
});
