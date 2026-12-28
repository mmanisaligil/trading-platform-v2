// ══════════════════════════════════════════════════════════════════
// TEST · Minimum risk — the panel's mark agrees with the simulator's refusal
//
// The simulator refuses a fill closer to its stop than minRiskAtr, so the paper
// book never holds one. The panel's check is only honest if it says "below"
// exactly when simulateTrade says 'risk-below-floor' for a fill at the planned
// price, in both entry modes, and if such a setup is never called a signal.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { minRiskCheck, minRiskText, entryModeOf, roomText, MIN_RISK_ATR } from '../src/ui/recon/min-risk.js';
import { classifyPip, pipTitle, PIP, PIP_GLYPH } from '../src/ui/recon/pips.js';
import { buildBoard, focusOf, verdictOf, paperReasons } from '../src/ui/watchdog/board.js';
import { compressionView } from '../src/ui/predictive/compression.js';
import { simulateTrade, COST_DEFAULTS } from '../tools/harness/simulator.js';
import { SL_BUFFER_ATR } from '../src/scenarios/s2-geometry.js';
import { PAPER_BOOK } from '../tools/paper/book.js';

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
function refused(geo, mode) {
  const open = geo.entry;
  const touch = mode === 'limit' ? geo.zone.anchor : open;      // the entry bar trades down (or up) to the limit
  const bars = [bar(0, open, open, open, open), bar(1, open, Math.max(open, touch), Math.min(open, touch), open), bar(2, open, open, open, open)];
  const t = simulateTrade(bars, 0, geo, { entryMode: mode, slippagePct: 0 });
  return t?.expired === true && t.reason === 'risk-below-floor';
}

test('the threshold is the simulator’s own default', () => {
  assert.equal(MIN_RISK_ATR, COST_DEFAULTS.minRiskAtr);
  assert.equal(minRiskCheck(geoAt({ room: 1 })).minAtr, COST_DEFAULTS.minRiskAtr);
});

test('entry modes match the sleeves of the paper book', () => {
  for (const s of PAPER_BOOK.sleeves) assert.equal(entryModeOf(s.code), s.entry, s.code);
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

test('no ATR, or a limit beyond the stop, is unknown rather than a pass or a refusal', () => {
  assert.equal(minRiskCheck({ ...geoAt({ room: 0.1 }), atr: undefined }).state, 'unknown');
  assert.equal(minRiskCheck(geoAt({ room: -0.1, mode: 'limit' }), 'limit').state, 'unknown');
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

test('watchdog: the verdict names the refusal, and the levels follow the same scenario', () => {
  const entry = (e, label) => ({ ...e, scenario: { label, vetoes: [] } });
  const entries = [entry(S6, 'Break & Retest'), entry(S2, 'Compression Breakout')];
  const board = buildBoard([eligible(geoAt({ room: 1 })), eligible(geoAt({ room: 0.1, dir: 'SHORT' }))], entries);
  const v = verdictOf(board, { tf: '4h', inBook: true });
  assert.equal(v.kind, 'lowrisk');
  assert.match(v.headline, /BELOW THE MINIMUM RISK · S2 SHORT/);
  assert.deepEqual(v.signals, []);
  assert.equal(focusOf(board).code, 'S2');
  assert.match(paperReasons(board)[0], /planned risk 0\.10 ATR/);
});

test('predictive: the nearest release close that leaves the minimum risk comes from both constants', () => {
  const c = compressionView({ highs: [104, 104], lows: [100, 100], price: 102, atr: 2, volRatio: 1, squeeze: null });
  assert.equal(c.minRiskAtr, COST_DEFAULTS.minRiskAtr);
  assert.ok(Math.abs(c.minBeyondAtr - (COST_DEFAULTS.minRiskAtr - SL_BUFFER_ATR)) < 1e-12);
});
