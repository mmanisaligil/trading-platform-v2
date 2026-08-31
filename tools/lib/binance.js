// ══════════════════════════════════════════════════════════════════
// DATA · BINANCE KLINE FETCH + CACHE   (node-only — not bundled)
//
// ── Audit H-01, the data half ─────────────────────────────────────
// The live panel trades USDT-M perpetuals on fapi.binance.com. The v0.8
// harness fetched SPOT klines from api.binance.com/api/v3 and calibrated
// nine engine versions on them. On the same 1h bar, perp volume runs
// roughly an order of magnitude above spot — and volume drives volRatio,
// calcPoCFull, calcCVD, detectAbsorption and detectWyckoff.
//
// So `market` is a REQUIRED argument here, it is part of every cache
// path, and it is recorded in every meta file. Spot data cannot end up
// in a perp run by omission.
//
// ── Cache layout ──────────────────────────────────────────────────
// v0.8 keyed cache files by (symbol, interval, start, end), which left 19
// overlapping BTCUSDT_4h_*.json files whose union nobody could state.
// Here there is exactly ONE file per (market, symbol, interval), holding
// a contiguous ascending series that fetches extend:
//
//     data/perp/BTCUSDT_1h.json        raw Binance kline arrays
//     data/perp/BTCUSDT_1h.meta.json   provenance + integrity
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';

export const MARKETS = {
  perp: { host: 'fapi.binance.com', klinePath: '/fapi/v1/klines', maxLimit: 1500 },
  spot: { host: 'api.binance.com',  klinePath: '/api/v3/klines',  maxLimit: 1000 },
};

export const INTERVAL_MS = {
  '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000,
  '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '6h': 21_600_000,
  '8h': 28_800_000, '12h': 43_200_000, '1d': 86_400_000, '3d': 259_200_000,
  '1w': 604_800_000,
};

export const DATA_ROOT = process.env.VIVIENNE_DATA_DIR
  || path.resolve(process.cwd(), 'data');

const K_OPEN = 0, K_CLOSE_TIME = 6;

export function intervalMs(interval) {
  const ms = INTERVAL_MS[interval];
  if (!ms) throw new Error(`[binance] unknown interval "${interval}"`);
  return ms;
}

function marketCfg(market) {
  const m = MARKETS[market];
  if (!m) throw new Error(`[binance] unknown market "${market}" (expected: ${Object.keys(MARKETS).join(', ')})`);
  return m;
}

export function cachePath(market, symbol, interval) {
  return path.join(DATA_ROOT, market, `${symbol}_${interval}.json`);
}
const metaPath = (p) => p.replace(/\.json$/, '.meta.json');

// ── HTTP with rate-limit respect ──────────────────────────────────
// 429 = rate limited, Retry-After is authoritative. 418 = banned for
// ignoring 429s; back off hard rather than hammering into a longer ban.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function getJSON(url, { retries = 5 } = {}) {
  let attempt = 0;
  for (;;) {
    let res;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      if (attempt >= retries) throw new Error(`[binance] network failure after ${retries} retries: ${e.message}`);
      await sleep(Math.min(1000 * 2 ** attempt++, 30_000));
      continue;
    }

    if (res.status === 429 || res.status === 418) {
      if (attempt >= retries) throw new Error(`[binance] HTTP ${res.status} after ${retries} retries — stop and wait out the limit`);
      const ra = parseInt(res.headers.get('retry-after') ?? '', 10);
      const wait = Number.isFinite(ra) ? ra * 1000
                 : res.status === 418 ? 60_000 * 2 ** attempt
                 : 1000 * 2 ** attempt;
      console.warn(`[binance] HTTP ${res.status} — waiting ${Math.round(wait / 1000)}s`);
      attempt++;
      await sleep(wait);
      continue;
    }

    if (!res.ok) throw new Error(`[binance] HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }
}

// ── Fetch a closed-bar range ──────────────────────────────────────
/**
 * fetchKlines({ market, symbol, interval, startMs, endMs }) → kline[]
 *
 * Ascending, contiguous, CLOSED bars only. The in-progress bar is
 * dropped: it mutates until its close and would make a backtest depend
 * on the wall clock at fetch time — and, worse, leak future information
 * into the last bar of a replay.
 */
export async function fetchKlines({ market, symbol, interval, startMs, endMs, onProgress }) {
  const cfg = marketCfg(market);
  const step = intervalMs(interval);
  const now = Date.now();
  const hardEnd = Math.min(endMs ?? now, now);

  const out = [];
  let cursor = startMs;

  while (cursor < hardEnd) {
    const url = `https://${cfg.host}${cfg.klinePath}?symbol=${symbol}&interval=${interval}`
              + `&startTime=${cursor}&endTime=${hardEnd}&limit=${cfg.maxLimit}`;
    const batch = await getJSON(url);
    if (!batch.length) break;

    for (const k of batch) {
      // Closed bars only. closeTime is inclusive-last-ms, hence +1.
      if (k[K_CLOSE_TIME] + 1 <= now) out.push(k);
    }

    const lastOpen = batch[batch.length - 1][K_OPEN];
    if (lastOpen + step <= cursor) break;   // no forward progress — endpoint exhausted
    cursor = lastOpen + step;

    onProgress?.(out.length, new Date(lastOpen).toISOString().slice(0, 10));
    if (batch.length < cfg.maxLimit) break;
    await sleep(120);                       // stay well inside the weight budget
  }

  return out;
}

// ── Integrity ─────────────────────────────────────────────────────
/**
 * checkSeries(klines, interval) → { count, gaps[], duplicates, ordered }
 *
 * Gaps are reported, never silently interpolated. On crypto perps a gap
 * means an exchange outage or a delisted stretch; a backtest that quietly
 * treats the bar after a 14-hour hole as "the next bar" computes ATR,
 * swing structure and retracement depth across a discontinuity.
 */
export function checkSeries(klines, interval) {
  const step = intervalMs(interval);
  const gaps = [];
  let duplicates = 0, ordered = true;

  for (let i = 1; i < klines.length; i++) {
    const delta = klines[i][K_OPEN] - klines[i - 1][K_OPEN];
    if (delta === 0) { duplicates++; continue; }
    if (delta < 0)   { ordered = false; continue; }
    if (delta !== step) {
      gaps.push({
        afterIndex: i - 1,
        from: new Date(klines[i - 1][K_OPEN]).toISOString(),
        to:   new Date(klines[i][K_OPEN]).toISOString(),
        missingBars: Math.round(delta / step) - 1,
      });
    }
  }
  return { count: klines.length, gaps, duplicates, ordered };
}

function mergeSeries(a, b) {
  const byOpen = new Map();
  for (const k of a) byOpen.set(k[K_OPEN], k);
  for (const k of b) byOpen.set(k[K_OPEN], k);   // refetched bars win
  return [...byOpen.values()].sort((x, y) => x[K_OPEN] - y[K_OPEN]);
}

// ── Cache ─────────────────────────────────────────────────────────
export function readCache(market, symbol, interval) {
  const p = cachePath(market, symbol, interval);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function readMeta(market, symbol, interval) {
  const p = metaPath(cachePath(market, symbol, interval));
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

/**
 * loadKlines({ market, symbol, interval, startMs, endMs, refresh })
 *
 * Cache-first. Fetches only the head and tail the cache is missing, then
 * merges, verifies and rewrites the canonical file. Returns the requested
 * slice — never the whole cached series, so a caller cannot accidentally
 * backtest over a wider range than it asked for.
 */
export async function loadKlines({ market, symbol, interval, startMs, endMs, refresh = false, quiet = false }) {
  marketCfg(market);
  const step = intervalMs(interval);
  const end = Math.min(endMs ?? Date.now(), Date.now());
  const log = (...a) => { if (!quiet) console.log(...a); };

  let series = refresh ? [] : (readCache(market, symbol, interval) ?? []);
  const have = series.length
    ? { first: series[0][K_OPEN], last: series[series.length - 1][K_OPEN] }
    : null;

  const wanted = [];
  if (!have) {
    wanted.push([startMs, end]);
  } else {
    if (startMs < have.first) wanted.push([startMs, have.first]);
    // Only chase the tail when at least one further bar has actually
    // CLOSED — otherwise every re-run spends a round trip fetching the
    // in-progress bar that fetchKlines() correctly discards.
    if (end >= have.last + 2 * step) wanted.push([have.last + step, end]);
  }

  for (const [from, to] of wanted) {
    log(`[binance] ${market}:${symbol}:${interval} fetching ${new Date(from).toISOString().slice(0, 10)} → ${new Date(to).toISOString().slice(0, 10)}`);
    const fetched = await fetchKlines({
      market, symbol, interval, startMs: from, endMs: to,
      onProgress: (n, d) => { if (n % 7500 === 0) log(`  … ${n} bars (${d})`); },
    });
    log(`  + ${fetched.length} bars`);
    series = mergeSeries(series, fetched);
  }

  if (wanted.length) {
    const p = cachePath(market, symbol, interval);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(series));

    const integrity = checkSeries(series, interval);
    fs.writeFileSync(metaPath(p), JSON.stringify({
      market, symbol, interval,
      host: marketCfg(market).host,
      contract: market === 'perp' ? 'USDT-M perpetual' : 'spot',
      bars: series.length,
      firstOpen: series.length ? new Date(series[0][K_OPEN]).toISOString() : null,
      lastOpen:  series.length ? new Date(series[series.length - 1][K_OPEN]).toISOString() : null,
      closedBarsOnly: true,
      integrity,
      fetchedAt: new Date().toISOString(),
    }, null, 2));

    if (integrity.gaps.length) {
      log(`[binance] ⚠ ${integrity.gaps.length} gap(s) — ${integrity.gaps.reduce((s, g) => s + g.missingBars, 0)} missing bars (see meta)`);
    }
  }

  return series.filter(k => k[K_OPEN] >= startMs && k[K_OPEN] <= end);
}
