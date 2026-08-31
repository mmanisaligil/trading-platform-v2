// ══════════════════════════════════════════════════════════════════
// HARNESS · REPLAY
//
// Walks a cached kline series bar by bar and reproduces, as exactly as
// the data allows, what the live panel would have computed on that bar.
//
// ── Audit H-01 — the five divergences this closes ─────────────────
//  1  MARKET   v0.8 fetched spot (api/v3); the panel trades perps (fapi).
//              `market` defaults to perp and is stamped on every result.
//  2  OPTS     v0.8 ran useCrossEvents/useWyckoff off "for speed"
//              (measured cost: 0.05 ms/bar). Both sides now import the
//              one frozen ANALYZE_OPTS.
//  3  WINDOW   v0.8 analysed a GROWING slice — klines.slice(0, i+1) —
//              while live analyses exactly TFC[tf].candles trailing bars.
//              Every EMA, RSI, ATR and ADX is a recursion seeded at the
//              start of its input, so the two disagree by construction,
//              and they disagree more the further the backtest runs.
//              Replay uses the live window. (It is also what turns an
//              O(n²) run into an O(n) one.)
//  4  HTF SHAPE  the htfData key contract — see src/core/htf.js (C-06).
//  5  HTF TIME   v0.8 fed the COMPLETED higher-timeframe candle that the
//              primary bar sits inside: up to four hours of lookahead on
//              every 1h bar. See tools/harness/htf-align.js.
//
// The scoring layer is injected. Today that is the legacy scorer, so the
// loop measures the system that is actually trading; when the scenario
// engine is calibrated it drops into the same seam with no change here.
// ══════════════════════════════════════════════════════════════════

import { analyze } from '../../src/core/analyze.js';
import { computeRegime, resolveParams } from '../../src/core/regime.js';
import { scoreSignal } from '../../src/legacy/scoring.js';
import { buildHtfData, htfIntervalFor, assertHtfShape } from '../../src/core/htf.js';
import { TFC } from '../../src/config/tfc.js';
import { ANALYZE_OPTS, CALIBRATION_MARKET } from '../../src/config/opts.js';
import { loadKlines, intervalMs } from '../lib/binance.js';
import { makeHtfAligner } from './htf-align.js';

const T_OPEN = 0, T_CLOSE = 6;

/** Regime detection must never abort a run; NORMAL is the neutral fallback. */
function safeRegime(slice) {
  try {
    const r = computeRegime(slice);
    return typeof r === 'string' ? r : (r?.regime ?? 'NORMAL');
  } catch { return 'NORMAL'; }
}

/**
 * replay(config) → { records, meta }
 *
 * config:
 *   symbol, tf              required
 *   from, to                'YYYY-MM-DD' (to defaults to now)
 *   market                  'perp' (default) | 'spot'
 *   opts                    analyze options   — default ANALYZE_OPTS
 *   window                  primary bar count — default TFC[tf].candles (live)
 *   growingWindow           true = reproduce v0.8's expanding slice
 *   useHtf                  default true
 *   htfForming              default true (synthesised partial bar)
 *   htfShape                'keyed' (correct) | 'raw' (reproduces C-06)
 *   score                   ({d, cfg, htfData, funding, oi, ls}) => result
 *   funding / oi / ls       per-bar providers, or null
 *   onRecord                callback per evaluated bar
 */
export async function replay(config) {
  const {
    symbol, tf,
    from, to = null,
    market = CALIBRATION_MARKET,
    opts = ANALYZE_OPTS,
    growingWindow = false,
    useHtf = true,
    htfForming = true,
    htfShape = 'keyed',
    score = null,
    funding = null, oi = null, ls = null,
    onRecord = null,
    quiet = false,
  } = config;

  const baseCfg = TFC[tf];
  if (!baseCfg) throw new Error(`[replay] unsupported timeframe "${tf}" (have: ${Object.keys(TFC).join(', ')})`);

  const window = config.window ?? baseCfg.candles;
  const htfTf  = useHtf ? htfIntervalFor(tf) : null;
  const htfWindow = htfTf ? (TFC[htfTf]?.candles ?? 400) : 0;

  const startMs = Date.parse(`${from}T00:00:00Z`);
  const endMs   = to ? Date.parse(`${to}T00:00:00Z`) : Date.now();
  if (!Number.isFinite(startMs)) throw new Error(`[replay] bad --from "${from}"`);

  // Warm-up: the first evaluated bar must have a full live-sized window
  // BEHIND it, so pull extra history before `from` rather than starting
  // the run on a short, unrepresentative window.
  const warmMs = window * intervalMs(tf) * 1.15;

  const klines = await loadKlines({ market, symbol, interval: tf, startMs: startMs - warmMs, endMs, quiet });
  if (klines.length < window + 10) {
    throw new Error(`[replay] only ${klines.length} bars for ${symbol} ${tf} — need > ${window + 10}. Fetch more history first.`);
  }

  let htfKlines = [];
  if (htfTf) {
    const htfWarm = htfWindow * intervalMs(htfTf) * 1.15;
    htfKlines = await loadKlines({ market, symbol, interval: htfTf, startMs: startMs - htfWarm, endMs, quiet });
  }

  const htfAt = htfTf
    ? makeHtfAligner({ primaryKlines: klines, primaryTf: tf, htfKlines, htfTf, window: htfWindow, forming: htfForming })
    : () => null;

  const scoreFn = score ?? (({ d, cfg, htfData, funding: f, oi: o, ls: l }) =>
    scoreSignal(d, cfg, htfData, f, o, l));

  const records = [];
  const regimeCounts = {};
  const errors = { analyze: 0, score: 0 };

  const firstIdx = growingWindow ? window : window;   // same warm-up either way
  const t0 = Date.now();

  for (let i = firstIdx; i < klines.length; i++) {
    const bar = klines[i];
    if (bar[T_OPEN] < startMs) continue;              // warm-up bars are context, not results

    const slice = growingWindow
      ? klines.slice(0, i + 1)
      : klines.slice(i - window + 1, i + 1);

    let d;
    try { d = analyze(slice, opts); }
    catch { errors.analyze++; continue; }

    const regime    = safeRegime(slice);
    const activeCfg = resolveParams(baseCfg, regime);
    regimeCounts[regime] = (regimeCounts[regime] ?? 0) + 1;

    let htfData = null;
    if (htfTf) {
      const htfSlice = htfAt(i);
      if (htfSlice?.length) {
        htfData = htfShape === 'raw'
          ? analyze(htfSlice, opts)                    // the C-06 defect, for measurement only
          : buildHtfData(htfSlice, htfTf, opts);
        if (htfShape === 'keyed') assertHtfShape(htfData, tf);
      }
    }

    const f = typeof funding === 'function' ? funding(bar) : funding;
    const o = typeof oi      === 'function' ? oi(bar)      : oi;
    const l = typeof ls      === 'function' ? ls(bar)      : ls;

    let result;
    try {
      result = scoreFn({
        d, cfg: activeCfg, htfData, funding: f, oi: o, ls: l,
        tf, symbol, bar, index: i,
        // Scenarios need both: `regime` for vetoes that read it, and the
        // window itself for anything analyze() does not return — the
        // volume array in particular, which S1's volumeSignature reads
        // and which must be the same window as d.closes.
        regime, slice,
      });
    } catch (e) {
      errors.score++;
      if (errors.score === 1) errors.firstScoreError = e.message;
      continue;
    }

    const rec = {
      i,
      openTime: bar[T_OPEN],
      closeTime: bar[T_CLOSE],
      price: d.price,
      regime,
      score: result?.score ?? null,
      signalState: result?.signalState ?? null,
      dir: result?.dir ?? null,
      htfBucket: result?.sc?.htf ?? null,
    };
    records.push(rec);
    onRecord?.(rec, { d, result, activeCfg, htfData, bar });
  }

  return {
    records,
    // The bar array the records index into. Returned so a caller can
    // simulate forward from a signal without re-loading and re-slicing
    // a second copy that might not align.
    klines,
    meta: {
      symbol, tf, market, from, to,
      window: growingWindow ? 'growing (v0.8)' : window,
      htfTf, htfWindow, htfForming, htfShape,
      opts,
      bars: records.length,
      regimeCounts,
      errors,
      elapsedMs: Date.now() - t0,
    },
  };
}
