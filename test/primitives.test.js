// ══════════════════════════════════════════════════════════════════
// TEST · scenario primitives (S1 spec §6)
//
//   node --test test/
//
// Unit cases pin the contracts; the last block runs the primitives over
// real cached perp bars, because a primitive that satisfies a synthetic
// fixture and returns null on 90% of live bars is still useless.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  impulseLeg, retracementDepth, pullbackExtreme, volumeSignature,
  atrDistance, rsiBandScore, crossAge, chochAge,
} from '../src/core/primitives.js';
import { analyze } from '../src/core/analyze.js';
import { ANALYZE_OPTS } from '../src/config/opts.js';
import { cachePath } from '../tools/lib/binance.js';

// ── P1 · impulseLeg ───────────────────────────────────────────────
test('P1 builds an up-leg from a low that precedes the high', () => {
  const ss = { pivotL: [{ price: 100, idx: 10 }], pivotH: [{ price: 120, idx: 20 }] };
  const leg = impulseLeg(ss, 'LONG');
  assert.equal(leg.from.idx, 10);
  assert.equal(leg.to.idx, 20);
  assert.equal(leg.range, 20);
  assert.equal(leg.bars, 10);
});

test('P1 rejects an inverted pair instead of inventing a leg', () => {
  // The newest pivot low posted AFTER the newest pivot high: (low → high)
  // would run backwards through time. This is the case detectSwingStructure
  // hands you as lastSwingL/lastSwingH with no ordering guarantee.
  const ss = { pivotL: [{ price: 100, idx: 30 }], pivotH: [{ price: 120, idx: 20 }] };
  assert.equal(impulseLeg(ss, 'LONG'), null);
});

test('P1 walks back to the newest low that precedes the high', () => {
  const ss = {
    pivotL: [{ price: 90, idx: 5 }, { price: 100, idx: 12 }, { price: 110, idx: 25 }],
    pivotH: [{ price: 130, idx: 20 }],
  };
  assert.equal(impulseLeg(ss, 'LONG').from.idx, 12);   // not idx 25, not idx 5
});

test('P1 requires the leg to actually move in its direction', () => {
  const ss = { pivotL: [{ price: 130, idx: 10 }], pivotH: [{ price: 120, idx: 20 }] };
  assert.equal(impulseLeg(ss, 'LONG'), null);          // "up-leg" that fell
});

test('P1 short legs mirror exactly', () => {
  const ss = { pivotH: [{ price: 120, idx: 10 }], pivotL: [{ price: 100, idx: 20 }] };
  const leg = impulseLeg(ss, 'SHORT');
  assert.equal(leg.range, 20);
  assert.equal(leg.from.idx, 10);
});

// ── P2 · retracementDepth ─────────────────────────────────────────
test('P2 measures depth against the leg, both directions', () => {
  const up = { from: { price: 100, idx: 0 }, to: { price: 200, idx: 10 }, range: 100, dir: 'LONG' };
  assert.equal(retracementDepth(200, up), 0);      // at the high
  assert.equal(retracementDepth(150, up), 0.5);    // half back
  assert.equal(retracementDepth(100, up), 1);      // full round trip

  const dn = { from: { price: 200, idx: 0 }, to: { price: 100, idx: 10 }, range: 100, dir: 'SHORT' };
  assert.equal(retracementDepth(150, dn), 0.5);
});

test('P2 never reports negative depth on a new extreme', () => {
  const up = { from: { price: 100, idx: 0 }, to: { price: 200, idx: 10 }, range: 100, dir: 'LONG' };
  assert.equal(retracementDepth(220, up), 0);
});

// ── P4 · pullbackExtreme ──────────────────────────────────────────
test('P4 finds the deepest point and its age', () => {
  const highs = [10, 11, 12, 11, 10];
  const lows  = [ 9,  8,  7,  6,  7];
  const e = pullbackExtreme(highs, lows, 1, 'LONG');
  assert.equal(e.price, 6);
  assert.equal(e.idx, 3);
  assert.equal(e.barsSince, 1);
});

// ── P3 · volumeSignature ──────────────────────────────────────────
test('P3 reads a drying-up pullback as healthy', () => {
  const volumes = [100, 100, 100, 100, 30, 30, 30];
  const leg = { from: { idx: 0 }, to: { idx: 3 }, range: 1, dir: 'LONG' };
  const sig = volumeSignature(volumes, leg, 4);
  assert.equal(sig.dryUp, true);
  assert.ok(sig.ratio < 1);
  assert.equal(sig.expansion, false);
});

test('P3 flags participation returning on the current bar', () => {
  const volumes = [100, 100, 100, 100, 30, 30, 90];
  const leg = { from: { idx: 0 }, to: { idx: 3 }, range: 1, dir: 'LONG' };
  assert.equal(volumeSignature(volumes, leg, 4).expansion, true);
});

// ── P5 · atrDistance ──────────────────────────────────────────────
test('P5 is signed and ATR-normalised', () => {
  assert.equal(atrDistance(110, 100, 5), 2);
  assert.equal(atrDistance(95, 100, 5), -1);
  assert.equal(atrDistance(110, 100, 0), null);
});

// ── P6 · rsiBandScore ─────────────────────────────────────────────
test('P6 peaks in the reset band and decays to zero at both ends', () => {
  assert.equal(rsiBandScore(47, 'LONG'), 15);
  assert.equal(rsiBandScore(37, 'LONG'), 9);
  assert.equal(rsiBandScore(67, 'LONG'), 4);
  assert.equal(rsiBandScore(25, 'LONG'), 0);
  assert.equal(rsiBandScore(75, 'LONG'), 0);
});

test('P6 never returns a negative — the v0.8 inversion stays fixed', () => {
  for (let r = 0; r <= 100; r++) {
    assert.ok(rsiBandScore(r, 'LONG')  >= 0, `LONG ${r}`);
    assert.ok(rsiBandScore(r, 'SHORT') >= 0, `SHORT ${r}`);
  }
});

test('P6 SHORT band sits above LONG, per spec §5.1', () => {
  assert.equal(rsiBandScore(58, 'SHORT'), 15);
  assert.equal(rsiBandScore(58, 'LONG'), 9);
});

// ── P7 · crossAge / chochAge ──────────────────────────────────────
test('P7 dates the FIRST close through the level, not the latest', () => {
  const closes = [10, 10, 12, 13, 14];      // crossed above 11 at index 2
  assert.equal(crossAge(closes, 11, 'above'), 2);
  assert.equal(crossAge(closes, 99, 'above'), null);
});

test('P7 honours the search start so old crosses are not re-dated', () => {
  const closes = [12, 9, 9, 12, 12];
  assert.equal(crossAge(closes, 11, 'above', 1), 1);   // ignores the index-0 cross
});

test('P7 chochAge reports no change of character as null age', () => {
  assert.deepEqual(
    chochAge({ swings: [], trend: 'bull' }, [1, 2, 3]),
    { chochBull: false, chochBear: false, chochPrice: null, barsSince: null },
  );
});

// ── Live-data behaviour ───────────────────────────────────────────
// Skipped rather than failed when the cache is absent: the unit contracts
// above must hold on any machine, but this block needs fetched data.
const LIVE = cachePath('perp', 'BTCUSDT', '1h');
const haveLive = fs.existsSync(LIVE);

test('P1 resolves a real leg on live bars, and the naive pair does not', { skip: !haveLive && 'no cached perp data' }, () => {
  const klines = JSON.parse(fs.readFileSync(LIVE, 'utf8')).slice(-4000);
  const WINDOW = 300;

  let evaluated = 0, resolved = 0, naiveInverted = 0, depthSane = 0;

  for (let i = WINDOW; i < klines.length; i += 7) {
    const d = analyze(klines.slice(i - WINDOW, i), ANALYZE_OPTS);
    const ss = d.swingStruct;
    if (!ss?.pivotH?.length || !ss?.pivotL?.length) continue;
    evaluated++;

    // What v0.8 would pair up: the two independent "last" pivots.
    const lastH = ss.pivotH[ss.pivotH.length - 1];
    const lastL = ss.pivotL[ss.pivotL.length - 1];
    if (lastL.idx > lastH.idx) naiveInverted++;

    const leg = impulseLeg(ss, 'LONG');
    if (!leg) continue;
    resolved++;

    assert.ok(leg.from.idx < leg.to.idx, 'leg must run forward in time');
    assert.ok(leg.range > 0, 'leg must have positive range');

    const depth = retracementDepth(d.price, leg);
    assert.ok(depth === null || depth >= 0, 'depth is never negative');
    if (depth !== null && depth <= 1.5) depthSane++;
  }

  console.log(
    `    [live] ${evaluated} bars · leg resolved ${resolved} (${(resolved / evaluated * 100).toFixed(1)}%)` +
    ` · naive pair inverted ${naiveInverted} (${(naiveInverted / evaluated * 100).toFixed(1)}%)` +
    ` · depth ≤ 1.5 on ${depthSane}/${resolved}`
  );

  assert.ok(evaluated > 100, 'expected a usable sample');
  assert.ok(resolved / evaluated > 0.3, 'P1 should resolve a leg on a healthy share of bars');
});
