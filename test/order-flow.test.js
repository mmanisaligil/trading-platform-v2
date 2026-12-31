// ══════════════════════════════════════════════════════════════════
// TEST · from a plan to the quantities typed into Binance
//
// Side, entry, stop and targets go in; the quantity of each leg comes out and
// a human types it into a live exchange. So the whole chain is pinned with
// hand-computed numbers — levelsFromR → planSize → ticket → ticketText — for
// both sides, odd and even splits, and every way a plan must be refused.
//
// The rule (src/stocks/sizing.js): $10 margin × 3x = $30 per position,
// quantity rounded DOWN to the step, half off at TP1, the rest at TP2.
// ══════════════════════════════════════════════════════════════════

import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { planSize, roundTo, ticket, ACCOUNT } from '../src/stocks/sizing.js';
import { ticketText, mountOrderTicket } from '../src/ui/screens/order-ticket.js';
import { levelsFromR, fundingExposure } from '../src/ui/stocks/in-js.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const NVDA = { symbol: 'NVDAUSDT', stepSize: 0.01, tickSize: 0.01, minNotional: 5, maintPct: 0.025 };

/** What the Order Ticket does with a contract and the operator's inputs. */
function plan({ side, entry, slPct = 1, tp1R = 1, tp2R = 2, contract = NVDA, levels = {} }) {
  const lv = { ...levelsFromR({ side, entry, slPct, tp1R, tp2R, tick: contract.tickSize }), ...levels };
  const size = planSize({ price: entry, stepSize: contract.stepSize, minNotional: contract.minNotional });
  return { lv, size, t: ticket({ side, entry, ...lv, size, maintPct: contract.maintPct }) };
}
/** Every order in the copied text as [action, quantity], in the order it is typed. */
const orders = (text) => [...text.matchAll(/\b(BUY|SELL) (\d+(?:\.\d+)?)/g)].map(m => [m[1], Number(m[2])]);

test('LONG, even split: levels, legs and dollars by hand', () => {
  const { lv, t } = plan({ side: 'LONG', entry: 230.78 });
  assert.deepEqual(lv, { sl: 228.47, tp1: 233.09, tp2: 235.4 });
  assert.ok(t.ok);
  assert.deepEqual([t.qty, t.tp1Qty, t.tp2Qty], [0.12, 0.06, 0.06]);       // $30 / 230.78 = 0.1299…
  near(t.notional, 27.6936);
  near(t.margin, 9.2312);
  // stop:  −2.31×0.12 − 228.47×0.12×0.05% − entry fee 230.78×0.12×0.05%
  near(t.usd.stop, -0.2772 - 0.0137082 - 0.0138468);
  // TP1: +2.31×0.06 less 0.02% maker; the rest out at entry (taker)
  near(t.usd.tp1ThenBE, 0.1386 - 0.00279708 - 0.0069234 - 0.0138468);
  near(t.usd.tp1ThenTp2, 0.1386 - 0.00279708 + 0.2772 - 0.0028248 - 0.0138468);
  near(t.r.tp1ThenTp2, 0.39633132 / 0.304755);
  near(t.riskPctOfAccount, 0.60951);
});

test('SHORT, odd split: the extra step goes to TP1, and the dollars follow it', () => {
  const { lv, size, t } = plan({ side: 'SHORT', entry: 780 });
  assert.deepEqual(lv, { sl: 787.8, tp1: 772.2, tp2: 764.4 });
  assert.ok(t.ok);
  assert.equal(size.splitExact, false);
  assert.deepEqual([t.qty, t.tp1Qty, t.tp2Qty], [0.03, 0.02, 0.01]);
  near(t.usd.stop, -0.234 - 0.011817 - 0.0117);
  near(t.usd.tp1ThenBE, 0.156 - 0.0030888 - 0.0039 - 0.0117);
  near(t.usd.tp1ThenTp2, 0.156 - 0.0030888 + 0.156 - 0.0015288 - 0.0117);
});

test('the copied text carries the ticket: entry one way, all three exits the other', () => {
  for (const [side, entry, open, close] of [['LONG', 230.78, 'BUY', 'SELL'], ['SHORT', 780, 'SELL', 'BUY']]) {
    const { t } = plan({ side, entry });
    const text = ticketText(t, NVDA, null);
    assert.deepEqual(orders(text), [[open, t.qty], [close, t.qty], [close, t.tp1Qty], [close, t.tp2Qty]]);
    const lines = text.split('\n').filter(l => /\b(BUY|SELL) \d/.test(l));
    [t.entry, t.sl, t.tp1, t.tp2].forEach((price, i) => assert.ok(lines[i].includes(String(price)), `order ${i + 1} is missing its price ${price}`));
    assert.ok(text.includes('NVDAUSDT') && text.includes(side));
    // Every exit must be reduce-only: a leg that isn't can open a new position.
    assert.ok(lines.slice(1).every(l => /reduce-only/i.test(l)));
  }
});

test('at any price: never above $30, never a step wasted, and the legs add up', () => {
  for (const stepSize of [1, 0.1, 0.01, 0.001]) {
    for (let cents = 500; cents < 400_000; cents += 137) {
      const price = cents / 100, s = planSize({ price, stepSize });
      const at = `price ${price}, step ${stepSize}`;
      assert.ok(s.notional <= 30 + 1e-9, `${at}: $${s.notional}`);
      assert.ok((s.steps + 1) * stepSize * price > 30 - 1e-6, `${at}: room for another step`);
      near(s.tp1Qty + s.tp2Qty, s.qty);
      if (!s.feasible) continue;
      assert.ok(s.tp1Qty > 0 && s.tp2Qty > 0, at);
      const extra = Math.round((s.tp1Qty - s.tp2Qty) / stepSize);
      assert.equal(extra, s.steps % 2, `${at}: TP1 may lead by the odd step only`);
      assert.equal(s.splitExact, extra === 0);
    }
  }
});

test('a price too high to split is refused, exactly from the first cent over', () => {
  const edge = plan({ side: 'LONG', entry: 1500 });                        // $30 buys exactly 2 steps
  assert.deepEqual([edge.t.ok, edge.t.qty, edge.t.tp1Qty, edge.t.tp2Qty], [true, 0.02, 0.01, 0.01]);

  const one = plan({ side: 'LONG', entry: 1500.01 });                      // one step: nothing left for TP2
  assert.equal(one.size.steps, 1);
  const none = plan({ side: 'SHORT', entry: 3000.01 });                    // not even one step
  assert.equal(none.size.qty, 0);
  for (const { size, t } of [one, none]) {
    assert.equal(size.feasible, false);
    assert.equal(t.ok, false);
    assert.ok(t.errors.length > 0);
    assert.equal(t.qty, undefined, 'a refused ticket must not carry a quantity');
  }
});

test('whole-share contracts and the exchange minimum', () => {
  assert.deepEqual((({ qty, tp1Qty, tp2Qty }) => [qty, tp1Qty, tp2Qty])(planSize({ price: 7, stepSize: 1 })), [4, 2, 2]);
  assert.deepEqual((({ qty, tp1Qty, tp2Qty }) => [qty, tp1Qty, tp2Qty])(planSize({ price: 8, stepSize: 1 })), [3, 2, 1]);
  assert.equal(planSize({ price: 780, minNotional: 23.4 }).feasible, true);   // 0.03 × 780 = exactly the minimum
  assert.equal(planSize({ price: 780, minNotional: 23.41 }).feasible, false);
  const small = plan({ side: 'LONG', entry: 780, contract: { ...NVDA, minNotional: 25 } });
  assert.equal(small.t.ok, false);
});

test('no price, no size', () => {
  for (const price of [null, undefined, NaN, 0, -5]) {
    const s = planSize({ price });
    assert.deepEqual([s.feasible, s.qty, s.tp1Qty, s.tp2Qty], [false, 0, 0, 0]);
  }
  assert.equal(ticket({ side: 'LONG', entry: 100, sl: 99, tp1: 101, tp2: 102, size: undefined }).ok, false);
});

test('levels on the wrong side, touching, out of order or missing are refused for both sides', () => {
  const size = planSize({ price: 100 });
  const good = { LONG: { sl: 99, tp1: 101, tp2: 102 }, SHORT: { sl: 101, tp1: 99, tp2: 98 } };
  const bad = {
    LONG:  [{ sl: 100 }, { sl: 100.5 }, { tp1: 100 }, { tp1: 99.5 }, { tp2: 100.99 }, { sl: NaN }, { tp1: NaN }, { tp2: NaN }, { tp2: undefined }],
    SHORT: [{ sl: 100 }, { sl: 99.5 }, { tp1: 100 }, { tp1: 100.5 }, { tp2: 99.01 }, { sl: NaN }, { tp1: NaN }, { tp2: NaN }, { tp2: undefined }],
  };
  for (const side of ['LONG', 'SHORT']) {
    const make = (over) => ticket({ side, entry: 100, ...good[side], ...over, size });
    assert.equal(make({}).ok, true);
    assert.equal(make({ tp2: good[side].tp1 }).ok, true, 'both targets at one price is a valid plan');
    for (const over of bad[side]) {
      const t = make(over);
      assert.equal(t.ok, false, `${side} ${JSON.stringify(over)} was accepted`);
      assert.equal(t.qty, undefined);
    }
    // A plan drawn for the other side never survives a change of side.
    assert.equal(make(good[side === 'LONG' ? 'SHORT' : 'LONG']).ok, false);
  }
  for (const side of ['BUY', 'long', '', undefined]) assert.equal(ticket({ side, entry: 100, ...good.SHORT, size }).ok, false);
});

test('levels from R mirror between the sides and scale with the multiples', () => {
  const long = levelsFromR({ side: 'LONG', entry: 200, slPct: 1.5, tp1R: 1.5, tp2R: 3 });
  const short = levelsFromR({ side: 'SHORT', entry: 200, slPct: 1.5, tp1R: 1.5, tp2R: 3 });
  assert.deepEqual(long, { sl: 197, tp1: 204.5, tp2: 209 });
  assert.deepEqual(short, { sl: 203, tp1: 195.5, tp2: 191 });
  assert.deepEqual(levelsFromR({ side: 'LONG', entry: 200.3, slPct: 1, tp1R: 1, tp2R: 2, tick: 0.05 }), { sl: 198.3, tp1: 202.3, tp2: 204.3 });
});

test('a stop closer than one tick collapses onto the entry and is refused, not sized', () => {
  const { lv, t } = plan({ side: 'LONG', entry: 100, slPct: 0.05, contract: { ...NVDA, tickSize: 0.5 } });
  assert.equal(lv.sl, 100);
  assert.equal(t.ok, false);
});

test('a stop past the liquidation price is flagged on both sides', () => {
  // 3x isolated, 2.5% maintenance: LONG liquidates near 68.38, SHORT near 130.08.
  const flag = (side, sl) => plan({ side, entry: 100, levels: { sl } }).t.stopInsideLiquidation;
  assert.equal(flag('LONG', 68.5), true);
  assert.equal(flag('LONG', 68.3), false);
  assert.equal(flag('SHORT', 130), true);
  assert.equal(flag('SHORT', 130.2), false);
  // A higher maintenance margin liquidates sooner.
  assert.equal(plan({ side: 'LONG', entry: 100, contract: { ...NVDA, maintPct: 0.05 }, levels: { sl: 69 } }).t.stopInsideLiquidation, false);
});

test('the plan is always the $10 × 3x account, and R is measured against the stop', () => {
  assert.deepEqual([ACCOUNT.marginPerPositionUsd, ACCOUNT.leverage, ACCOUNT.maxPositions, ACCOUNT.tp1Fraction], [10, 3, 5, 0.5]);
  for (const side of ['LONG', 'SHORT']) {
    const { t } = plan({ side, entry: 100, slPct: 2 });
    assert.ok(t.margin <= 10);
    assert.ok(t.usd.stop < 0 && t.usd.tp1ThenBE > 0 && t.usd.tp1ThenTp2 > t.usd.tp1ThenBE);
    near(t.r.tp1ThenBE, t.usd.tp1ThenBE / -t.usd.stop);
    near(t.stopDistPct, 2);
  }
});

test('funding: a settlement at the bell counts, and an unknown close counts as inside the hold', () => {
  const base = { side: 'LONG', qty: 0.3, entry: 100, rate: 0.001, nextAt: 2000 };
  assert.equal(fundingExposure({ ...base, closeAt: 2000 }).crosses, true);
  assert.equal(fundingExposure({ ...base, closeAt: 1999 }).crosses, false);
  const unknown = fundingExposure({ ...base, closeAt: null });
  assert.equal(unknown.crosses, true);
  near(unknown.usd, -0.03);
  near(fundingExposure({ ...base, closeAt: 2000, rate: -0.001 }).usd, 0.03);      // a negative rate pays the long
});

// ── Regressions: four bugs found by these tests, fixed 2026-12-28 ──

test('a level at or below zero is not a price', () => {
  const size = planSize({ price: 100 });
  const accepted = [
    { side: 'SHORT', sl: 101, tp1: 99, tp2: 0 }, { side: 'SHORT', sl: 101, tp1: 99, tp2: -10 },
    { side: 'LONG', sl: 0, tp1: 101, tp2: 102 }, { side: 'LONG', sl: null, tp1: 101, tp2: 102 },
  ].filter(l => ticket({ entry: 100, ...l, size }).ok);
  assert.deepEqual(accepted, []);
});

test('a step or tick that is not a power of ten keeps its own grid', () => {
  assert.equal(levelsFromR({ side: 'LONG', entry: 100.25, slPct: 1, tp1R: 1, tp2R: 2, tick: 0.25 }).sl, 99.25);
  assert.equal(planSize({ price: 24, stepSize: 0.25 }).qty, 1.25);
  assert.deepEqual([roundTo(3.7e-7, 1e-7), roundTo(1.125, 0.125), roundTo(17, 5), roundTo(0.29, 0.01)], [4e-7, 1.125, 15, 0.29]);
});

// The tests below drive the mounted form through the smallest stand-in for the
// DOM it needs. They rely on its data-f / data-act hooks; if those are renamed,
// update `form()` — the behaviour asserted is about prices, not markup.
function form() {
  const els = new Map(), on = {};
  const el = (sel) => {
    if (!els.has(sel)) els.set(sel, { value: '', innerHTML: '', textContent: '', dataset: {}, contains: () => false, listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; }, querySelector: () => null });
    return els.get(sel);
  };
  const root = { querySelector: el, querySelectorAll: () => [], addEventListener(t, fn) { on[t] = fn; } };
  const field = (k) => el(`[data-f="${k}"]`);
  return {
    root, value: (k) => field(k).value, out: () => el('[data-out]').innerHTML,
    choose: (symbol) => field('symbol').listeners.change({ target: { value: symbol } }),
    press: (act) => on.click({ target: { closest: (s) => (s === '[data-act]' ? { dataset: { act } } : null) } }),
  };
}
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };

/** Mount the form over a stubbed exchange; prices may change, and a price poll may be held back. */
async function mounted(t, run) {
  const prices = { NVDAUSDT: 200, AAPLUSDT: 300 };
  const held = [];
  const heldLoads = [];
  let hold = false, holdLoads = false, failLoads = null, loads = 0;
  const reply = (body) => ({ ok: true, status: 200, json: async () => body, headers: { get: () => null } });
  const realFetch = globalThis.fetch;
  globalThis.document ??= { activeElement: null };   // repaint() asks who has the focus
  globalThis.fetch = async (url) => {
    const u = new URL(url), all = (f) => Object.entries(prices).map(([symbol, p]) => ({ symbol, ...f(String(p)) }));
    switch (u.pathname) {
      case '/fapi/v1/exchangeInfo': return reply({ symbols: Object.keys(prices).map(symbol => ({ symbol, baseAsset: symbol.replace('USDT', ''), quoteAsset: 'USDT', status: 'TRADING', contractType: 'TRADIFI_PERPETUAL', underlyingType: 'EQUITY', filters: [] })) });
      case '/fapi/v1/ticker/24hr': {
        loads++;
        if (failLoads === 'offline') throw new TypeError('Failed to fetch');
        if (failLoads) return { ok: false, status: failLoads, headers: { get: (h) => (h === 'retry-after' ? '0' : null) } };
        const body = all(lastPrice => ({ lastPrice }));
        if (holdLoads) await new Promise(r => heldLoads.push(r));
        return reply(body);
      }
      case '/fapi/v1/premiumIndex': return reply(all(markPrice => ({ markPrice, lastFundingRate: '0' })));
      case '/fapi/v1/ticker/bookTicker': return reply(all(bidPrice => ({ bidPrice, askPrice: bidPrice })));
      case '/fapi/v1/ticker/price': {
        const body = { price: String(prices[u.searchParams.get('symbol')]) };
        if (hold) await new Promise(r => held.push(r));
        return reply(body);
      }
    }
    throw new Error(`unexpected request ${u.pathname}`);
  };
  mock.timers.enable({ apis: ['setInterval'] });
  const f = form();
  const unmount = mountOrderTicket(f.root, { params: ['NVDAUSDT'] });
  t.after(() => { unmount(); mock.timers.reset(); globalThis.fetch = realFetch; });
  await flush();
  assert.equal(f.value('entry'), '200', 'the form should open on the contract price');
  await run({ ...f, prices, loads: () => loads, failLoads: (how) => { failLoads = how; }, holdLoads: () => { holdLoads = true; },
    releaseLoads: async () => { holdLoads = false; for (const r of heldLoads.splice(0).reverse()) { r(); await flush(); } },
    holdPolls: () => { hold = true; }, release: async () => { hold = false; held.splice(0).forEach(r => r()); await flush(); }, poll: async () => { mock.timers.tick(5000); await flush(); } });
}

test('switching ticker while a price poll is out does not price it with the old ticker', (t) => mounted(t, async (f) => {
  f.holdPolls();
  await f.poll();                                       // the NVDA price is requested…
  f.choose('AAPLUSDT'); await flush();
  assert.equal(f.value('entry'), '300');
  await f.release();                                    // …and arrives after the switch to AAPL
  f.press('last');
  assert.equal(f.value('entry'), '300', 'USE LAST put another ticker\'s price into the entry');
}));

test('switching ticker prefills the entry from the price now, not when the screen opened', (t) => mounted(t, async (f) => {
  f.prices.AAPLUSDT = 306;                              // an hour later AAPL is 2% higher
  f.choose('AAPLUSDT'); await flush();
  assert.equal(f.value('entry'), '306');
}));

test('while a new ticker loads, the old contract is gone and its answers are dropped', (t) => mounted(t, async (f) => {
  f.holdLoads();
  f.choose('AAPLUSDT'); await flush();
  assert.match(f.out(), /Loading the contract/);
  assert.doesNotMatch(f.out(), /NVDAUSDT/, 'the old ticker\'s ticket is still on screen');
  f.press('last'); f.press('fill');
  assert.deepEqual([f.value('entry'), f.value('sl')], ['', '']);

  f.prices.NVDAUSDT = 210;
  f.choose('NVDAUSDT'); await flush();                  // back again before AAPL has answered
  await f.releaseLoads();                               // newest first: AAPL's late answer must not win
  assert.equal(f.value('entry'), '210');
  assert.match(f.out(), /NVDAUSDT/);
}));

test('a lost connection shows the error instead of the previous ticket, then recovers by itself', (t) => mounted(t, async (f) => {
  f.failLoads('offline');
  f.choose('AAPLUSDT'); await flush();
  assert.match(f.out(), /Failed to fetch — retrying/);
  assert.doesNotMatch(f.out(), /NVDAUSDT/, 'the previous ticket is still on screen');
  f.failLoads(null);
  await f.poll();
  assert.equal(f.value('entry'), '300');
  assert.match(f.out(), /AAPLUSDT/);
}));

test('a refusal by Binance is not retried by the poll', (t) => mounted(t, async (f) => {
  f.failLoads(418);                                     // 429 takes the same path after getJSON's own backoff
  f.choose('AAPLUSDT');
  for (let i = 0; i < 40 && !/HTTP 418/.test(f.out()); i++) await new Promise(r => setTimeout(r, 10));
  assert.match(f.out(), /HTTP 418/);
  const before = f.loads();
  await f.poll(); await f.poll();
  assert.equal(f.loads(), before, 'the all-market calls were repeated while Binance was refusing');
}));
