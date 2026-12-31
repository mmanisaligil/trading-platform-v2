// ══════════════════════════════════════════════════════════════════
// ORACLE · THE STOCK HUB'S ANSWERS, FROM BOTH SIDES
//
// A question holds the exchanges' answers as text, and the moment it is asked at. JavaScript answers it with the
// panel's own code (src/ui/stocks/in-js.js and the adapters under it): only the network and the clock are replaced.
// Rust answers it with the code the program uses (rust/crates/stocks-live/examples/answer.rs).
//
// ./stocks.mjs asks made-up questions, tools/stock-trial.js questions with live data.
// ══════════════════════════════════════════════════════════════════

import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { setImmediate as nextRound } from 'node:timers/promises';
import { URL, fileURLToPath } from 'node:url';
import { fetchEquityPerps } from '../../src/adapters/binance.js';
import { lastPrice, stockRecon, stockWatch, ticketContract, ticketLevels, ticketPlan, tradingDays } from '../../src/ui/stocks/in-js.js';

const BINANCE = 'https://fapi.binance.com/fapi/v1/';

/** The text for an address, or null for "no connection". Also notes what was asked for. */
function exchange(ask, asked) {
  let page = 0;
  const token = (text) => { try { return JSON.parse(text)?.next_page_token; } catch { return null; } };
  return (address) => {
    const url = new URL(address, 'http://panel.localhost'), of = (name) => url.searchParams.get(name);
    switch (url.origin === 'http://panel.localhost' ? url.pathname : `${url.origin}${url.pathname}`) {
      case `${BINANCE}exchangeInfo`: return ask.perps?.info ?? null;
      case `${BINANCE}ticker/24hr`: return ask.perps?.tickers ?? null;
      case `${BINANCE}premiumIndex`: return ask.perps?.premium ?? null;
      case `${BINANCE}ticker/bookTicker`: return ask.perps?.book ?? null;
      case `${BINANCE}ticker/price`: return ask.text;
      case '/alpaca/api/v2/calendar': asked[0] = [of('start'), of('end')]; return ask.calendar;
      case '/alpaca/data/v2/stocks/snapshots': return ask.snapshots;
      case '/alpaca/data/v2/stocks/bars': {
        asked[1] = Date.parse(of('start'));
        if (page && of('page_token') !== token(ask.pages[page - 1])) throw new Error('the wrong page was asked for');
        if (page >= ask.pages.length) throw new Error('more pages were asked for than there are');
        return ask.pages[page++];
      }
      default: throw new Error(`nobody answers ${address}`);
    }
  };
}

const ANSWER = {
  days: () => tradingDays({ start: '2026-01-01', end: '2026-12-31' }),
  recon: ({ question }) => stockRecon(question),
  watch: async ({ ticker }, asked) => ({ ...await stockWatch({ ticker }), asked }),
  contract: async ({ symbol }) => (await ticketContract({ symbol })).contract,
  last: async () => (await lastPrice({ symbol: 'ANY' })).price,
  levels: ({ question }) => ticketLevels(question),
  plan: ({ question }) => ticketPlan(question),
};

/** One question at a time: the clock and the network are the whole process's. → { ok } or { failed } */
export async function answerInJavaScript(ask) {
  const { fetch } = globalThis, { now } = Date, asked = [];
  const none = () => Promise.reject(new TypeError('no connection'));
  try {
    // Binance's list of contracts is kept for an hour. This forgets the last question's.
    Date.now = () => 8e15; globalThis.fetch = none;
    await fetchEquityPerps().catch(() => {});
    await nextRound();
    const answer = exchange(ask, asked);
    Date.now = () => ask.now ?? 0;
    globalThis.fetch = async (address) => { const text = answer(address); return text === null ? none() : new globalThis.Response(text); };
    return { ok: await ANSWER[ask.ask](ask, asked) };
  } catch (e) { return { failed: e.message }; } finally { globalThis.fetch = fetch; Date.now = now; }
}

const MANIFEST = fileURLToPath(new URL('../Cargo.toml', import.meta.url));
/** Every question at once. Builds the Rust side first if it isn't up to date. */
export function answersInRust(asks) {
  const out = execFileSync('cargo', ['run', '--quiet', '--jobs', '4', '--manifest-path', MANIFEST, '--package', 'stocks-live', '--example', 'answer'], {
    input: Buffer.from(JSON.stringify(asks)), maxBuffer: 2 ** 30, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
  });
  return JSON.parse(out.toString());
}

/**
 * An answer in the form that is compared. NaN, Infinity, null and "not there" are the same nothing: JSON knows
 * neither of the first two, and src/adapters/host.js turns the nothing back into NaN where the page counts on it. -0
 * stays visible. Of an error only its presence counts, since the words differ.
 */
export function plain(value, key = '') {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  if (key === 'perpsError' || key === 'tapeError' || key === 'failed') return true;
  if (typeof value === 'number') return Object.is(value, -0) ? 'minus zero' : Number.isFinite(value) ? value : null;
  if (Array.isArray(value) || ArrayBuffer.isView(value)) return Array.from(value, v => plain(v));
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v, k)]).filter(([, v]) => v !== null));
  return value;
}

/** Where two plain answers differ: → ['rows.3.price: 1 / 2'], JavaScript first. */
export function differences(js, rust, at = '') {
  if (js !== null && rust !== null && typeof js === 'object' && typeof rust === 'object' && Array.isArray(js) === Array.isArray(rust)) {
    const keys = new Set([...Object.keys(js), ...Object.keys(rust)]);
    return [...keys].flatMap(k => differences(js[k] ?? null, rust[k] ?? null, at ? `${at}.${k}` : k));
  }
  return js === rust ? [] : [`${at || 'answer'}: ${JSON.stringify(js)?.slice(0, 120)} / ${JSON.stringify(rust)?.slice(0, 120)}`];
}
