// ══════════════════════════════════════════════════════════════════
// ADAPTER · HOST: where the page runs, and who answers for it
//
// The only file that knows whether the panel is in the desktop window
// (rust/app) or in a browser. Both offer these six questions:
//
//   calendar({ start, end })                       Alpaca calendar rows
//   snapshots({ symbols })                         { ticker: snapshot }
//   bars({ symbols, start, end, pageToken })       { bars, next_page_token }
//   paperLedger()                                  paper/ledger.json
//   mapResults()                                   map/results.json
//   recorderStatus()                               data/recorded/status.json
//
// In the window they are Tauri commands. The program checks every value, picks
// the address and adds the keys itself, so the page can send neither an
// address nor a path. In a browser they are the addresses that `npm run dev`
// serves (tools/vite-alpaca-proxy.js). There is no order path in either.
//
// macroFigures() exists in the window only: its FRED key never leaves the
// program. So do the stock hub's own questions, at the end. Rust
// reads the prices and calculates (rust/crates/stocks-live). In a browser, or
// when the program was started with --stocks-in-javascript,
// src/ui/stocks/in-js.js answers them instead.
// ══════════════════════════════════════════════════════════════════

// Asked on every call, so tests can switch and nothing is touched on import.
const app = () => globalThis.__TAURI__?.core;

/**
 * Tauri rejects with plain text, or with { message, lost } where it matters whether the connection was lost.
 * The screens read `error.message` and `error.lost`.
 */
async function command(name, args) {
  try { return await app().invoke(name, args); } catch (e) {
    const error = new Error(typeof e === 'string' ? e : typeof e?.message === 'string' ? e.message : `${name} failed`);
    if (e?.lost === true) error.lost = true;
    throw error;
  }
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
  if (res.status === 404) throw new Error('paper/ledger.json is missing from the project folder');
  if (!res.ok) throw new Error(`ledger HTTP ${res.status}`);
  return res.json();
}

/** The dev server answers an unknown address with the page itself, so a missing file shows up as something other than JSON. */
async function projectFile(path) {
  const res = await fetch(`/${path}`, { cache: 'no-store' });
  const data = res.ok ? await res.json().catch(() => null) : null;
  if (data === null) throw new Error(`${path} is missing from the project folder, or damaged`);
  return data;
}

export const mapResults = async () => (app() ? command('map_results') : projectFile('map/results.json'));
/** The program asks each source at its own pace. `again` asks sooner for the figures that failed. */
export async function macroFigures({ again = false } = {}) {
  if (!app()) throw new Error('The desktop app reads these figures. The browser version has no source for them.');
  return command('macro_figures', { again });
}
export const recorderStatus = async () => (app() ? command('recorder_status') : projectFile('data/recorded/status.json'));

// ── the stock hub, answered by Rust ─────────────────────────────

/** THE SWITCH. The way back is to start the program with --stocks-in-javascript (rust/app/README.md). */
export const stocksInRust = () => Boolean(app()) && globalThis.__STOCKS_IN_JAVASCRIPT__ !== true;

/** JSON has no NaN, so Rust writes null. A missing bar read as a number would be a price of zero. */
const orNaN = (x) => x ?? NaN;
const sized = (size) => size && { ...size, ...Object.fromEntries(['steps', 'qty', 'notional', 'margin', 'tp1Qty', 'tp2Qty'].map(k => [k, orNaN(size[k])])) };
/** An answer names what it is about. One about something else is never shown. */
function about(answer, key, wanted) {
  if (answer?.[key] !== wanted) throw new Error(`an answer about something other than ${wanted}`);
  return answer;
}

export const tradingDays = ({ start, end }) => command('trading_days', { start, end });

export async function stockRecon({ days = null, tape = null }) {
  const answer = await command('stock_recon', { days, tape });
  return { ...answer, rows: answer.rows?.map(r => ({ ...r, size: sized(r.size) })) ?? null };
}

export async function stockWatch({ ticker }) {
  const answer = about(await command('stock_watch', { ticker }), 'ticker', ticker), { day } = answer;
  return { ...answer, day: day && { ...day, ...Object.fromEntries(['o', 'h', 'l', 'c', 'v'].map(k => [k, day[k].map(orNaN)])) } };
}

export const ticketContract = async ({ symbol }) => about(await command('ticket_contract', { symbol }), 'symbol', symbol);
export const lastPrice = async ({ symbol }) => about(await command('last_price', { symbol }), 'symbol', symbol);
export const ticketLevels = (question) => command('ticket_levels', { question });

export async function ticketPlan(question) {
  const plan = await command('ticket_plan', { question });
  return { ...plan, size: sized(plan.size) };
}
