// ══════════════════════════════════════════════════════════════════
// TEST · TradeRecon logic — pips, scan pacing, bar freshness
//
// The pip is the scanner's whole claim about a pair, so its mapping from the
// contract result is pinned: a parked scenario never shows as a signal, a
// sub-floor geometry never shows as a trade, and vetoes carry their labels.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPip, PIP, pipTitle } from '../src/ui/recon/pips.js';
import { createQueue, CancelledError } from '../src/adapters/queue.js';
import { lastClosedOpen } from '../src/ui/recon/scanner.js';
import { INELIGIBLE } from '../src/scenarios/contract.js';

const paper = { code: 'S2', status: 'paper' };
const parked = { code: 'S4', status: 'parked' };
const geo = (tp2R, viable = true) => ({ dir: 'LONG', entry: 100, sl: 95, tp2: 100 + 5 * tp2R, tp2R, viable, zone: { anchor: 99 } });

test('eligible + viable on a PAPER scenario is a signal; on a parked one only research', () => {
  const r = { eligible: true, dir: 'LONG', vetoed: [], geo: geo(2.4) };
  assert.equal(classifyPip(r, paper).pip, PIP.SIGNAL);
  assert.equal(classifyPip(r, parked).pip, PIP.RESEARCH);
  assert.equal(classifyPip(r, paper).geo.anchor, 99);
});

test('eligible but below the reward floor is never a signal', () => {
  const p = classifyPip({ eligible: true, dir: 'SHORT', vetoed: [], geo: geo(1.1, false) }, paper);
  assert.equal(p.pip, PIP.SUBR);
  assert.match(p.summary, /below the reward floor/);
  assert.equal(classifyPip({ eligible: true, dir: 'LONG', vetoed: [], geo: null }, paper).pip, PIP.SUBR);
});

test('vetoes carry their labels into the pip and its title', () => {
  const r = { eligible: false, reason: INELIGIBLE.VETOED, dir: 'LONG', vetoed: [{ id: 'V1', label: 'no squeeze release' }, { id: 'V3' }], geo: null };
  const p = classifyPip(r, paper);
  assert.equal(p.pip, PIP.VETOED);
  assert.deepEqual(p.vetoes, ['no squeeze release', 'V3']);
  assert.match(pipTitle(p), /no squeeze release; V3/);
});

test('timeframe, missing data, direction-off and no-direction map to their own pips', () => {
  const r = (reason, dir = null) => ({ eligible: false, reason, dir, vetoed: [], geo: null });
  assert.equal(classifyPip(r(INELIGIBLE.TIMEFRAME), paper).pip, PIP.NA);
  assert.equal(classifyPip(r(INELIGIBLE.MISSING_DATA), paper).pip, PIP.MISSING);
  assert.equal(classifyPip(r(INELIGIBLE.DIRECTION_OFF, 'SHORT'), paper).pip, PIP.NODIR);
  assert.equal(classifyPip(r(INELIGIBLE.NO_DIRECTION), paper).pip, PIP.NODIR);
});

test('queue: never more than `concurrency` in flight, and clear() cancels the rest', async () => {
  const q = createQueue({ concurrency: 2, minGapMs: 0 });
  let inFlight = 0, peak = 0;
  const job = () => new Promise(res => { inFlight++; peak = Math.max(peak, inFlight); setTimeout(() => { inFlight--; res('ok'); }, 15); });
  const jobs = Array.from({ length: 6 }, () => q.push(job));
  const cancelled = q.clear();                         // 2 already started, 4 queued
  const results = await Promise.allSettled(jobs);
  assert.equal(peak, 2);
  assert.equal(cancelled, 4);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 2);
  assert.ok(results.filter(r => r.status === 'rejected').every(r => r.reason instanceof CancelledError));
});

test('queue: spaces job starts by minGapMs', async () => {
  const q = createQueue({ concurrency: 5, minGapMs: 30 });
  const starts = [];
  await Promise.all([0, 1, 2].map(() => q.push(async () => { starts.push(Date.now()); })));
  assert.ok(starts[1] - starts[0] >= 25 && starts[2] - starts[1] >= 25, `gaps ${starts[1] - starts[0]}, ${starts[2] - starts[1]}`);
});

test('lastClosedOpen: the newest fully closed bar on the UTC grid', () => {
  const H4 = 4 * 3_600_000;
  const t = Date.UTC(2026, 8, 13, 13, 30);            // 13:30 → 12:00 bar is still open, 08:00 is the last closed
  assert.equal(lastClosedOpen('4h', t), Date.UTC(2026, 8, 13, 8, 0));
  assert.equal(lastClosedOpen('4h', Date.UTC(2026, 8, 13, 12, 0)), Date.UTC(2026, 8, 13, 8, 0));
  assert.equal(lastClosedOpen('4h', t) % H4, 0);
});
