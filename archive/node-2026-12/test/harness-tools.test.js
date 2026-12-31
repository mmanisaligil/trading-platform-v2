// ══════════════════════════════════════════════════════════════════
// TEST · harness — funding provider and the generic veto-only runner
//
// The funding provider must never hand a bar a rate from its future. The
// runner's trade accounting (one position at a time, sub-floor geometry not
// taken, every skip counted) is pinned on a small hand-built series whose
// trades can be worked out on paper.
//
// Everything runs in a temporary folder: a hand-written kline cache in, the
// results file out. Nothing reads data/ or the network.
// ══════════════════════════════════════════════════════════════════

import test, { mock, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-harness-'));
const home = process.cwd(), argv = process.argv;
process.env.VIVIENNE_DATA_DIR = path.join(tmp, 'data');  // read once, when tools/lib/binance.js loads
fs.mkdirSync(path.join(tmp, 'data', 'perp'), { recursive: true });
process.chdir(tmp);                                      // the runner writes results/ under the working folder
// Any history the cache lacks is refused at once, as the exchange does for an unknown symbol.
globalThis.fetch = async () => ({ ok: false, status: 400, text: async () => 'Invalid symbol.' });

const { loadFunding } = await import('../tools/harness/positioning.js');
const { runVetoScenario } = await import('../tools/harness/run-veto-scenario.js');
const { buildScenario } = await import('../src/scenarios/contract.js');

after(() => { process.chdir(home); fs.rmSync(tmp, { recursive: true, force: true }); });
const cache = (name, rows) => fs.writeFileSync(path.join(tmp, 'data', 'perp', `${name}.json`), JSON.stringify(rows));
const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

// ── Funding provider ──────────────────────────────────────────────
test('funding: the rate in force is the last settlement at or before the bar opens', () => {
  cache('AAAUSDT_funding', [
    { fundingTime: 1000, fundingRate: 0.0001 }, { fundingTime: 2000, fundingRate: -0.0002 },
    { fundingTime: 3000, fundingRate: 0 }, { fundingTime: 4000, fundingRate: 0.0004 },
  ]);
  const { provider, count } = loadFunding('AAAUSDT');
  assert.equal(count, 4);
  const at = (t) => provider([t]);
  assert.equal(at(999), null);                           // no settlement yet: unknown, not zero
  assert.equal(at(1000), 0.0001);
  assert.equal(at(1999), 0.0001);                        // 1 ms before the next one: still the old rate
  assert.equal(at(2000), -0.0002);
  assert.equal(at(3500), 0);                             // a real zero stays a zero
  assert.equal(at(4000), 0.0004);
  assert.equal(at(9_999_999), 0.0004);
});

test('funding: no cache, or an empty or malformed one, is null — not a provider of nothing', () => {
  assert.equal(loadFunding('NOFILEUSDT'), null);
  cache('EMPTYUSDT_funding', []);
  assert.equal(loadFunding('EMPTYUSDT'), null);
  cache('ODDUSDT_funding', { msg: 'error' });
  assert.equal(loadFunding('ODDUSDT'), null);
});

// ── The veto-only runner ──────────────────────────────────────────
const DAY = 86_400_000;
const FROM = '2024-01-01', T0 = Date.parse(`${FROM}T00:00:00Z`);
const WARM = 460, BARS = 60;                             // 1d: a 400-bar window plus the 15% replay adds
const TO = new Date(T0 + BARS * DAY).toISOString().slice(0, 10);

/**
 * A flat market at 100 (range 99.5–100.5), except on the days in `script`
 * (days counted from FROM). A close of 100.4 is the LONG signal and 99.6 the
 * SHORT one; quote volume carries the flags the fake scenario reads.
 */
const VETO = 9e9, THIN = 2e6;
function series(script, { from = -WARM } = {}) {
  return Array.from({ length: BARS - from }, (_, k) => {
    const day = from + k, t = T0 + day * DAY, s = script[day] ?? {};
    return [t, '100', String(s.high ?? 100.5), String(s.low ?? 99.5), String(s.close ?? 100), '1000', t + DAY - 1, String(s.flag ?? 1e5), 10, '500', '50000', '0'];
  });
}
const LONG = 100.4, SHORT = 99.6;

const bucket = (id, tier) => ({ id, tier, max: 10, score: () => 5 });
const seenFunding = [];
const scenario = buildScenario({
  id: 'fake', label: 'Fake', timeframes: ['1d'], assetClasses: ['crypto_perp'], requires: ['klines'], signalModel: 'veto-only',
  resolveDirection: ({ d }) => (d.price > 100.3 ? 'LONG' : d.price < 99.7 ? 'SHORT' : null),
  prepare: (base, dir) => { seenFunding.push(base.funding); return { ...base, dir, flag: base.volumes.at(-1) }; },
  vetoes: [{ id: 'V-flag', label: 'flagged', test: (c) => c.flag === VETO }],
  buckets: [bucket('a', 1), bucket('b', 2), bucket('c', 3)],
});
// 5 of risk, TP1 at 1R, TP2 at 2R.
const geometry = ({ dir, flag }) => {
  const s = dir === 'LONG' ? 1 : -1;
  return { dir, sl: 100 - 5 * s, tp1: 100 + 5 * s, tp2: 100 + 10 * s, tp1R: 1, tp2R: 2, viable: flag !== THIN, zone: { anchor: 100 - 0.4 * s } };
};

afterEach(() => { mock.restoreAll(); process.argv = argv; fs.rmSync(path.join(tmp, 'results'), { recursive: true, force: true }); });

/** Run the CLI in-process → { exit, out, err, file } (exit is null when it finished normally). */
async function cli(flags, spec = {}) {
  fs.rmSync(path.join(tmp, 'results'), { recursive: true, force: true });
  const out = [], err = [];
  mock.method(console, 'log', (...a) => out.push(a.join(' ')));
  mock.method(console, 'error', (...a) => err.push(a.join(' ')));
  mock.method(process, 'exit', (code) => { throw Object.assign(new Error('exit'), { exit: code }); });
  process.argv = ['node', 'run', '--tf', '1d', '--from', FROM, '--to', TO, '--label', 'T', ...flags];
  let exit = null;
  try { await runVetoScenario({ code: 'SX', scenario, geometry, entryLimitDesc: 'limit', exitFixedDesc: 'fixed', ...spec }); }
  catch (e) { if (!('exit' in e)) throw e; exit = e.exit; }
  finally { mock.restoreAll(); }
  const dir = path.join(tmp, 'results'), files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  assert.ok(files.length <= 1);
  return { exit, out: out.join('\n'), err: err.join('\n'), name: files[0] ?? null, file: files.length ? JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8')) : null };
}

cache('MAINUSDT_1d', series({
  5:  { close: LONG },                                   // taken: in at day 6's open…
  6:  { close: LONG },                                   // …so this one arrives while busy
  8:  { high: 111 },                                     // TP1 and TP2 in one bar: ½·1R + ½·2R = +1.5R
  15: { close: SHORT },                                  // taken
  17: { high: 106 },                                     // stopped: −1R
  25: { close: LONG, flag: VETO },                       // vetoed
  35: { close: LONG, flag: THIN },                       // eligible, but below the reward floor
  59: { close: LONG },                                   // last bar: nothing left to trade into
}));

test('runner: takes one position at a time and accounts for every signal it did not take', async () => {
  const { exit, file } = await cli(['--symbols', 'mainusdt', '--costs', 'none']);
  assert.equal(exit, null);
  const s = file.perSymbol.MAINUSDT;
  assert.equal(s.bars, BARS);
  assert.deepEqual([s.signals, s.taken, s.skippedBusy, s.rejectedReward, s.noGeometry], [5, 2, 1, 1, 1]);
  assert.deepEqual(file.eligibility, { 'no-direction-resolved': 54, ELIGIBLE: 5, vetoed: 1 });
  assert.deepEqual(file.vetoes, { 'V-flag': 1 });

  assert.deepEqual(file.trades.map(t => [t.symbol, t.dir, t.reason, t.R]), [['MAINUSDT', 'LONG', 'TP2', 1.5], ['MAINUSDT', 'SHORT', 'SL', -1]]);
  // A trade is stamped with its SIGNAL bar (walk-forward splits on it) and entered on the next one.
  assert.deepEqual(file.trades.map(t => (t.openTime - T0) / DAY), [5, 15]);
  assert.deepEqual(file.trades.map(t => (t.entryTime - T0) / DAY), [6, 16]);
  assert.deepEqual([file.overall.n, file.overall.expectancyR, file.overall.winRate], [2, 0.25, 50]);
});

test('runner: costs are charged unless they are switched off', async () => {
  const { file, out } = await cli(['--symbols', 'MAINUSDT']);
  // In at 100.02 (slippage), risk 5.02. TP1 leg (4.98 − 0.061008)/5.02, TP2 leg (9.98 − 0.062008)/5.02, half each.
  near(file.trades[0].R, (4.918992 + 9.917992) / 2 / 5.02);
  assert.ok(file.trades[1].R < -1, 'a stop-out must cost more than 1R');
  assert.doesNotMatch(out, /diagnostic/i);
  const gross = await cli(['--symbols', 'MAINUSDT', '--costs', 'none']);
  assert.match(gross.out, /diagnostic/i);
});

test('runner: a limit entry fills at its anchor, and orders that never fill are counted as expired', async () => {
  const filled = await cli(['--symbols', 'MAINUSDT', '--entry', 'limit', '--costs', 'none']);
  assert.equal(filled.file.entryMode, 'limit');
  assert.deepEqual(filled.file.trades.map(t => t.entry), [99.6, 100.4]);

  // The LONG order rests out of reach and lapses; only the SHORT ever trades.
  const far = (ctx, cfg) => { const g = geometry(ctx, cfg); return g.dir === 'LONG' ? { ...g, zone: { anchor: 98 } } : g; };
  const { file } = await cli(['--symbols', 'MAINUSDT', '--entry', 'limit', '--costs', 'none'], { geometry: far });
  assert.deepEqual(file.trades.map(t => t.dir), ['SHORT']);
  // Days 5 and 6 lapse; day 59 has no bar left. An unfilled order does not block the next signal.
  assert.deepEqual(file.perSymbol.MAINUSDT.expiries, { 'no-fill': 2 });
  assert.equal(file.perSymbol.MAINUSDT.skippedBusy, 0);
});

test('runner: a trailing exit ignores TP2, and a scenario may make it the default', async () => {
  const fixed = await cli(['--symbols', 'MAINUSDT', '--costs', 'none']);
  assert.equal(fixed.file.exitMode, 'fixed');
  const trail = await cli(['--symbols', 'MAINUSDT', '--costs', 'none'], { defaultExit: 'trail' });
  assert.equal(trail.file.exitMode, 'trail');
  assert.notEqual(trail.file.trades[0].reason, 'TP2');
  const forced = await cli(['--symbols', 'MAINUSDT', '--costs', 'none', '--exit', 'fixed'], { defaultExit: 'trail' });
  assert.equal(forced.file.exitMode, 'fixed');
});

test('runner: a symbol that cannot be run is reported and skipped; the others still count', async () => {
  cache('SHORTUSDT_1d', series({}, { from: -100 }));     // not enough history, and the exchange has no more
  const { exit, err, file } = await cli(['--symbols', 'SHORTUSDT,MAINUSDT', '--costs', 'none']);
  assert.equal(exit, null);
  assert.match(err, /SHORTUSDT/);
  assert.deepEqual(Object.keys(file.perSymbol), ['MAINUSDT']);
  assert.equal(file.overall.n, 2);
});

test('runner: positioning data reaches the scenario bar by bar; a symbol without it is skipped loudly', async () => {
  cache('MAINUSDT_funding', [{ fundingTime: T0 - DAY, fundingRate: 0.001 }, { fundingTime: T0 + 10 * DAY, fundingRate: 0.002 }]);
  const providers = (symbol) => { const f = loadFunding(symbol); return f ? { funding: f.provider } : null; };
  cache('BAREUSDT_1d', series({ 5: { close: LONG } }));  // klines, but no funding cache
  seenFunding.length = 0;
  const { err, file } = await cli(['--symbols', 'BAREUSDT,MAINUSDT', '--costs', 'none'], { providers });
  assert.match(err, /BAREUSDT/);
  assert.deepEqual(Object.keys(file.perSymbol), ['MAINUSDT']);
  assert.deepEqual([...new Set(seenFunding)], [0.001, 0.002]);
});

test('runner: no trades at all exits 1 and writes nothing', async () => {
  cache('FLATUSDT_1d', series({}));
  const { exit, file } = await cli(['--symbols', 'FLATUSDT']);
  assert.deepEqual([exit, file], [1, null]);
});

test('runner: an unknown entry or exit model is refused before anything runs', async () => {
  for (const flags of [['--entry', 'stop'], ['--exit', 'never']]) {
    const { exit, err, file } = await cli(['--symbols', 'MAINUSDT', ...flags]);
    assert.deepEqual([exit, file], [1, null]);
    assert.ok(err.includes(flags[1]));
  }
});

test('a --costs none run says so in its results file, and in its name', async () => {
  const real = await cli(['--symbols', 'MAINUSDT']);
  const gross = await cli(['--symbols', 'MAINUSDT', '--costs', 'none']);
  assert.deepEqual([gross.file.costs.takerFeePct, gross.file.costs.makerFeePct, gross.file.costs.slippagePct], [0, 0, 0]);
  assert.ok(real.file.costs.takerFeePct > 0);
  assert.notEqual(gross.name, real.name, 'a gross run must not overwrite the real one');
});
