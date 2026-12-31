// ══════════════════════════════════════════════════════════════════
// TOOLS · STOCK TRIAL — Rust and JavaScript on the same live input
//
//   npm run trial              one comparison now, then one every 5 minutes until the US market closes.
//                              Started before the open, it waits for it.
//   npm run trial -- --once    one comparison and out
//
// The desktop window's stock hub is answered by Rust, a browser's by JavaScript
// (src/ui/stocks/answers.js). For five US sessions this asks both the same
// questions: it reads the exchanges ONCE, hands the texts to both sides and
// compares every number and word. The live prices never differ between the two,
// so any difference is a fault in one of them.
//
// results/stock-trial/log.jsonl holds one line per comparison (git-ignored).
// With a difference, its input is saved beside the log and the exit code is 1.
// Before the first comparison one number is changed on purpose in each kind of
// question: if that goes unnoticed, nothing is compared at all.
//
// Read-only, like the panel: GET requests for market data and the calendar.
// It opens no window. Remove it with the JavaScript side when the trial is over.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { getJSON as askBinance } from '../src/adapters/binance.js';
import { normalizeCalendar, sessionAt } from '../src/markets/us-session.js';
import { UNIVERSE } from '../src/stocks/universe.js';
import { phasesOf, watchRange } from '../src/ui/stocks/in-js.js';
import { phaseAt } from '../src/ui/stocks/session-view.js';
import { answerInJavaScript, answersInRust, differences, plain } from '../rust/oracle/stock-answers.mjs';
import { DATA_HOST, TRADING_HOST, getJSON as askAlpaca } from './lib/alpaca.js';

const DAY = 86_400_000, EVERY_MS = 5 * 60_000, HALF_HOUR = 30 * 60_000, WAIT_AT_MOST = 18 * 3_600_000;
const SESSIONS = 5, TICKERS = 6, CONTRACTS = 3;
const FOLDER = path.resolve(import.meta.dirname, '../results/stock-trial'), LOG = path.join(FOLDER, 'log.jsonl');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const say = (text) => console.log(`${new Date().toISOString().slice(11, 19)}  ${text}`);
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

// ── the live input ──────────────────────────────────────────────

/** The exchange's own text, through the project's readers: they add the keys, keep the pace and stop when told to. */
async function textOf(ask) {
  const real = globalThis.fetch;
  for (let attempt = 0; ; attempt++) {
    let text = null;
    globalThis.fetch = async (...request) => { const res = await real(...request); text = await res.clone().text(); return res; };
    try { await ask(); return text; } catch (e) {
      if (!(e instanceof TypeError) || attempt >= 5) throw e;     // TypeError: the connection was cut
      await sleep(300);
    } finally { globalThis.fetch = real; }
  }
}
const binance = (at, params) => textOf(() => askBinance(at, params));
const alpaca = (host, at, params) => textOf(() => askAlpaca(`${host}${at}?${new URLSearchParams(params)}`));
const calendarText = (start, end) => alpaca(TRADING_HOST, '/v2/calendar', { start, end });

async function barPages(ticker, start, end) {
  const pages = [];
  for (let token = null; pages.length === 0 || token;) {
    pages.push(await alpaca(DATA_HOST, '/v2/stocks/bars', {
      symbols: [...new Set([ticker, 'SPY'])].join(','), timeframe: '5Min', feed: 'iex', adjustment: 'split', sort: 'asc', limit: 10_000,
      start: new Date(start).toISOString(), end: new Date(end).toISOString(), ...(token ? { page_token: token } : {}),
    }));
    token = JSON.parse(pages.at(-1)).next_page_token;
  }
  return pages;
}

/** Everything a round needs, read once. `turn` moves on through the tickers. */
async function readLive(turn) {
  const from = (count) => Array.from({ length: count }, (_, i) => UNIVERSE[(turn * count + i) % UNIVERSE.length]);
  const now = Date.now(), calendar = await calendarText(isoDay(now - 10 * DAY), isoDay(now + 45 * DAY)), recent = await calendarText(...watchRange(now));
  const start = normalizeCalendar(JSON.parse(recent))[0].open, watches = [], prices = [];
  for (const { ticker } of from(TICKERS)) watches.push({ ask: 'watch', ticker, calendar: recent, pages: await barPages(ticker, start, now), now });
  const perps = {
    info: await binance('/fapi/v1/exchangeInfo'), tickers: await binance('/fapi/v1/ticker/24hr'),
    premium: await binance('/fapi/v1/premiumIndex'), book: await binance('/fapi/v1/ticker/bookTicker'),
  };
  const snapshots = await alpaca(DATA_HOST, '/v2/stocks/snapshots', { symbols: UNIVERSE.map(u => u.ticker).join(','), feed: 'iex' });
  const symbols = from(CONTRACTS).map(u => u.perp);
  for (const symbol of symbols) prices.push({ ask: 'last', text: await binance('/fapi/v1/ticker/price', { symbol }) });
  return { calendar, perps, snapshots, watches, symbols, prices, now: Date.now() };
}

// ── the questions ───────────────────────────────────────────────

/** What the three screens would ask about it. The later questions build on JavaScript's earlier answers. */
async function questionsOf({ calendar, perps, snapshots, watches, symbols, prices, now }, tape) {
  const days = normalizeCalendar(JSON.parse(calendar)), session = phaseAt(phasesOf(days), now);
  const asks = [
    { ask: 'days', calendar }, { ask: 'recon', perps, snapshots, question: { days, tape: null }, now },
    { ask: 'recon', perps, snapshots: null, question: { days, tape }, now }, ...watches, ...prices,
  ];
  for (const symbol of symbols) {
    const ask = { ask: 'contract', symbol, perps }, { ok: contract } = await answerInJavaScript(ask);
    asks.push(ask);
    if (!contract) continue;
    const entry = contract.price;
    for (const side of ['LONG', 'SHORT']) for (const slPct of [0.4, 1, 35]) {
      const far = slPct > 1, levels = { ask: 'levels', question: { side, entry, slPct, tp1R: 1, tp2R: 2, tick: contract.tickSize } };
      const { ok } = await answerInJavaScript(levels);
      asks.push(levels, { ask: 'plan', question: { side, entry, ...ok, open: far ? 5 : 1, last: entry * (far ? 1.05 : 1), contract, session, now } });
    }
  }
  return asks;
}

/** Both sides answer. → [{ ask, js, off }], `off` being where they differ. */
async function compare(asks, forRust = asks) {
  const js = [];
  for (const ask of asks) js.push(await answerInJavaScript(ask));
  return answersInRust(forRust).map((rust, i) => ({ ask: asks[i], js: js[i], off: differences(plain(js[i]), plain(rust)) }));
}

// ── is the comparison blind? ────────────────────────────────────

/** The first digit after the last (or first) such field, changed. */
function otherDigit(text, field, from = text.indexOf(`"${field}":`)) {
  const at = from + text.slice(from + field.length + 3).search(/\d/) + field.length + 3;
  return `${text.slice(0, at)}${(Number(text[at]) % 8) + 1}${text.slice(at + 1)}`;
}
/** The page with another close for the first bar of the session that is shown. */
function otherClose(page, { ticker, calendar, now }) {
  const { open, close } = normalizeCalendar(JSON.parse(calendar)).findLast(d => d.open <= now), its = page.indexOf(`"${ticker}":[`);
  for (let t = open; its >= 0 && t < close; t += EVERY_MS) {
    const at = page.indexOf(`"t":"${new Date(t).toISOString().replace('.000Z', 'Z')}"`, its);
    if (at > 0) return otherDigit(page, 'c', page.lastIndexOf('"c":', at));
  }
  return page;
}
/** The same question with one number changed. */
function nudged(ask) {
  const { question, perps } = ask;
  switch (ask.ask) {
    case 'days': return { ...ask, calendar: otherDigit(ask.calendar, 'date', ask.calendar.lastIndexOf('"close":')) };
    case 'recon': return ask.snapshots ? { ...ask, snapshots: otherDigit(ask.snapshots, 'c') } : { ...ask, question: { ...question, tape: {} } };
    case 'watch': return { ...ask, pages: ask.pages.map(p => otherClose(p, ask)) };
    case 'contract': return { ...ask, perps: { ...perps, book: otherDigit(perps.book, 'bidPrice', perps.book.indexOf('"bidPrice":', perps.book.indexOf(`"${ask.symbol}"`))) } };
    case 'last': return { ...ask, text: otherDigit(ask.text, 'price') };
    default: return { ...ask, question: { ...question, entry: question.entry * 1.01 } };
  }
}
async function mustNotice(asks) {
  const unnoticed = new Set(asks.map(a => a.ask));
  for (const { ask, off } of await compare(asks, asks.map(nudged))) if (off.length) unnoticed.delete(ask.ask);
  return [...unnoticed];
}

// ── the log ─────────────────────────────────────────────────────

const readLog = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);

/** Regular hours only. A session is whole when no half hour of it passed without a comparison in which everything was answered. */
export function sessionsOf(log) {
  const by = new Map();
  for (const l of log) if (l.state === 'RTH') by.set(l.session, [...(by.get(l.session) ?? []), l]);
  return [...by].map(([date, rounds]) => {
    const [{ open, close }] = rounds, times = [open, ...rounds.filter(r => !r.unanswered).map(r => r.at), close];
    return { date, rounds: rounds.length, different: rounds.reduce((n, r) => n + r.different, 0), whole: times.every((t, i) => i === 0 || t - times[i - 1] <= HALF_HOUR) };
  });
}

function write({ now, watches }, day, state, answers) {
  const off = answers.filter(a => a.off.length), none = answers.filter(a => a.js.failed);
  const first = off.slice(0, 5).map(({ ask, off: [one] }) => `${ask.ask} ${ask.ticker ?? ask.symbol ?? ''}: ${one}`);
  fs.appendFileSync(LOG, `${JSON.stringify({
    at: now, state, session: day?.date ?? null, open: day?.open ?? null, close: day?.close ?? null, questions: answers.length, unanswered: none.length, different: off.length, tickers: watches.map(w => w.ticker), first,
  })}\n`);
  say(`${state}: ${answers.length} questions, ${off.length} answered differently${none.length ? `, ${none.length} without an answer (${none[0].js.failed})` : ''}`);
  if (off.length) {
    const file = path.join(FOLDER, `${new Date(now).toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(file, JSON.stringify(off.map(a => ({ ask: a.ask, differences: a.off }))));
    say([...first, `the input is in ${file}`].join('\n          '));
  }
  return off.length;
}

async function main(once) {
  fs.mkdirSync(FOLDER, { recursive: true });
  let tape = null, checked = false, different = 0, days = null;
  for (let turn = readLog().length; ; turn++) {
    const began = Date.now();
    try {
      const live = await readLive(turn), asks = await questionsOf(live, tape);
      days = normalizeCalendar(JSON.parse(live.calendar));
      if (!checked) {
        tape = (await answerInJavaScript(asks[1])).ok?.tape ?? null;
        const unnoticed = await mustNotice(await questionsOf(live, tape));
        if (unnoticed.length) { say(`a changed number went unnoticed in: ${unnoticed.join(', ')}. Nothing was compared`); process.exitCode = 1; return; }
        say('a changed number is noticed in every kind of question');
        checked = true;
      }
      const answers = await compare(asks), { state, day } = sessionAt(live.now, days);
      tape = answers[1].js.ok?.tape ?? tape;
      different += write(live, day, state, answers);
    } catch (e) {
      say(`no comparison this time: ${e.message}`);
      if (once) process.exitCode = 1;
    }
    if (once) break;
    const now = Date.now(), session = days && sessionAt(now, days);
    if (session && session.state !== 'RTH') {
      const wait = (session.nextOpen ?? Infinity) - now;
      if (session.state === 'POST' || wait > WAIT_AT_MOST) { say('the market is closed'); break; }
      say(`the market opens in ${Math.ceil(wait / 60_000)} minutes, waiting until then`);
      await sleep(wait + 60_000);
    } else await sleep(Math.max(1000, began + EVERY_MS - now));
  }
  const sessions = sessionsOf(readLog()), whole = sessions.filter(s => s.whole);
  say(`${whole.length} of ${SESSIONS} sessions compared from open to close${whole.length ? ` (${whole.map(s => s.date).join(', ')})` : ''}, ${sessions.reduce((n, s) => n + s.different, 0)} differences in regular hours so far`);
  if (different) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await main(process.argv.includes('--once'));
