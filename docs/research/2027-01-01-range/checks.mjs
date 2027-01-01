// Checks of range.mjs on made-up prices, run before the real ones: node docs/research/2027-01-01-range/checks.mjs
import assert from 'node:assert/strict';
import { Panel, HOUR } from '../../../lab/crypto/panel.js';
import { prepareAll, table, score, judge, momentRows, hourOf, SPANS, SHUT } from './range.mjs';

function random(seed) {
  const u = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { u, normal: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) };
}

/** Coins whose volatility drifts slowly around its level (`swing` 0 = steady), partly together. */
function market(swing, coins = 12) {
  const n = hourOf(SHUT), R = random(7), keep = Math.exp(-1 / (24 * 20)), push = swing * Math.sqrt(1 - keep * keep), common = new Float64Array(n);
  for (let i = 1; i < n; i++) common[i] = common[i - 1] * keep + push * R.normal();
  return new Panel(Array.from({ length: coins }, (_, k) => {
    const c = { sym: ['BTCUSDT', 'ETHUSDT'][k] ?? `COIN${k}USDT`, first: 0, n, paid: new Float64Array(n + 1), funded: new Int32Array(n + 1).fill(-1) };
    for (const f of ['o', 'h', 'l', 'c', 'qv', 'trades', 'tb', 'prem']) c[f] = new Float32Array(n).fill(1);
    let x = Math.log(100), own = 0;
    for (let i = 0; i < n; i++) {
      own = own * keep + push * R.normal();
      const s = 0.006 * (1 + k / 10) * Math.exp(0.7 * common[i] + 0.7 * own) / Math.sqrt(12);
      let hi = x, lo = x; c.o[i] = Math.exp(x);
      for (let j = 0; j < 12; j++) { x += s * R.normal(); hi = Math.max(hi, x); lo = Math.min(lo, x); }
      c.h[i] = Math.exp(hi); c.l[i] = Math.exp(lo); c.c[i] = Math.exp(x); c.qv[i] = 1e6 / (k + 1);
    }
    return c;
  }));
}

const years = [2021, 2022, 2023], from = Date.UTC(2020, 0, 1), pc = (x) => (x * 100).toFixed(1);
const line = (name, v) => console.log(`${name.padEnd(34)} held ${pc(v.held)}  calm/normal/wild ${v.states.map(pc).join('/')}  gain ${pc(v.gain)}%  rules ${v.rules.map(x => (x === null ? '-' : x ? 'y' : 'N')).join('')}`);

const moving = market(0.5), ready = prepareAll(moving);
for (const span of SPANS) {
  const rows = table(ready, span, from, SHUT), s = score(rows, span, years);
  for (const kind of ['path', 'end']) {
    const plain = judge(s.rows, kind, 'plain'), flat = judge(s.rows, kind, 'constant');
    line(`moving, ${span} h ${kind}, plain`, plain); line(`moving, ${span} h ${kind}, constant`, flat);
    assert.ok(plain.pass, 'the plain forecast passes where volatility persists');
    assert.equal(flat.rules[2], false, 'the constant range fails by state');
    const narrow = judge(score(rows, span, years, { shrink: 0.85 }).rows, kind, 'plain');
    line(`moving, ${span} h ${kind}, 15% too narrow`, narrow);
    assert.equal(narrow.pass, false, 'a range that is too narrow fails');
  }
}

const steady = prepareAll(market(0));
for (const span of SPANS) {
  const s = score(table(steady, span, from, SHUT), span, years);
  for (const m of ['plain', 'constant']) { const v = judge(s.rows, 'path', m); line(`steady, ${span} h path, ${m}`, v); assert.ok(Math.abs(v.held - 0.8) < 0.02); }
}

// Nothing after the cut may change a forecast, and a version that looks an hour ahead must be caught.
const R = random(99), known = (r) => JSON.stringify({ ...r, later: null });
let caught = 0, later = 0, compared = 0;
for (const cut of [Date.UTC(2021, 4, 19), Date.UTC(2022, 10, 9), Date.UTC(2023, 7, 17)]) {
  const other = prepareAll(moving.withFutureChanged(cut, { factor: () => 0.5 + R.u() }));
  for (const span of SPANS) for (const back of [0, span, 24]) {
    const H = hourOf(cut) - back, a = momentRows(ready, H, span), b = momentRows(other, H, span);
    assert.ok(a.length); assert.deepEqual(a.map(known), b.map(known), 'the future changed a forecast'); compared += a.length;
    if (!back) {
      later += a.filter((r, i) => r.later.path !== b[i].later.path).length;
      const pa = momentRows(ready, H, span, { peek: 1 }), pb = momentRows(other, H, span, { peek: 1 });
      if (pa.map(known).join() !== pb.map(known).join()) caught++;
    }
  }
}
assert.equal(caught, 6, 'looking ahead is caught every time'); assert.ok(later > 0, 'the change reached the outcomes');
assert.throws(() => table(ready, 24, from, SHUT + 24 * HOUR), /shut/);
console.log(`future changed: ${compared} forecasts the same, ${later} outcomes different, looking ahead caught ${caught} of 6 times. All checks passed.`);
