// ══════════════════════════════════════════════════════════════════
// ADAPTER · HOST: where the page runs, and who answers for it
//
// The only file that knows whether the panel is in the desktop window
// (rust/app) or in a browser. Both offer the same four questions:
//
//   calendar({ start, end })                       Alpaca calendar rows
//   snapshots({ symbols })                         { ticker: snapshot }
//   bars({ symbols, start, end, pageToken })       { bars, next_page_token }
//   paperLedger()                                  paper/ledger.json
//
// In the window they are Tauri commands. The program checks every value, picks
// the address and adds the keys itself, so the page can send neither an
// address nor a path. In a browser they are the addresses that `npm run dev`
// serves (tools/vite-alpaca-proxy.js). There is no order path in either.
// ══════════════════════════════════════════════════════════════════

// Asked on every call, so tests can switch and nothing is touched on import.
const app = () => globalThis.__TAURI__?.core;

/** Tauri rejects with plain text. The screens read `error.message`. */
async function command(name, args) {
  try { return await app().invoke(name, args); } catch (e) { throw new Error(typeof e === 'string' ? e : `${name} failed`); }
}

async function alpaca(path, params) {
  const res = await fetch(`/alpaca${path}?${new URLSearchParams(params)}`, { cache: 'no-store' });
  if (res.status === 404) throw new Error('Alpaca proxy not available — run the panel with `npm run dev`');
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`[alpaca] ${path} HTTP ${res.status}${body?.message ? `: ${body.message}` : ''}`);
  if (body === null) throw new Error(`[alpaca] ${path} answered with something other than JSON`);
  return body;
}

/** `start` and `end` are 'YYYY-MM-DD'. */
export async function calendar({ start, end }) {
  return app() ? command('calendar', { start, end }) : alpaca('/api/v2/calendar', { start, end });
}

/**
 * At most 100 tickers. IEX feed: the free tier refuses SIP for the most recent
 * 15 minutes. The window's copy of the fixed values is in rust/crates/feeds.
 */
export async function snapshots({ symbols }) {
  return app() ? command('snapshots', { symbols }) : alpaca('/data/v2/stocks/snapshots', { symbols: symbols.join(','), feed: 'iex' });
}

/** One page of 5-minute IEX bars, split-adjusted, oldest first. `start` and `end` are ISO times. */
export async function bars({ symbols, start, end, pageToken = null }) {
  if (app()) return command('bars', { symbols, start, end, pageToken });
  return alpaca('/data/v2/stocks/bars', {
    symbols: symbols.join(','), timeframe: '5Min', feed: 'iex', adjustment: 'split', sort: 'asc', limit: 10_000,
    start, end, ...(pageToken ? { page_token: pageToken } : {}),
  });
}

export async function paperLedger() {
  if (app()) return command('paper_ledger');
  const res = await fetch('/paper/ledger.json', { cache: 'no-store' });
  if (res.status === 404) throw new Error('no ledger yet — run `npm run paper` in v0.9');
  if (!res.ok) throw new Error(`ledger HTTP ${res.status}`);
  return res.json();
}
