// ══════════════════════════════════════════════════════════════════
// UI · STOCK HUB, THE JAVASCRIPT ANSWERS
//
// Every question the stock hub asks, answered in JavaScript. A browser uses
// these. The desktop window asks Rust instead (rust/crates/stocks-live), and
// this file is what Rust is compared with: rust/oracle/stocks.mjs on made-up
// input, tools/stock-trial.js on live input. ./answers.js picks the side.
//
// Each question that fetches has a pure half that takes the time as a value,
// so both languages can be given the same moment.
// ══════════════════════════════════════════════════════════════════

import { fetchCalendar, fetchIntradayBars, fetchSnapshots } from '../../adapters/alpaca.js';
import { fetchEquityPerps, getJSON } from '../../adapters/binance.js';
import { normalizeCalendar, sessionAt } from '../../markets/us-session.js';
import { buildDays, dayUntil } from '../../stocks/days.js';
import { ACCOUNT, planSize, slots, ticket } from '../../stocks/sizing.js';
import { UNIVERSE } from '../../stocks/universe.js';
import { VERDICTS } from '../../stocks/verdicts.js';
import { SESSION_TEXT } from './session-view.js';
import { decimals, hhmm, signedNum, usd } from './ticket-format.js';
import { candidateViews, coverage, dayLevels, lastPrice as lastOf, watchAnswer } from './watch-view.js';

const DAY = 86_400_000, HISTORY_DAYS = 32;                // 15 sessions, with room for holidays
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

// ── the trading days ────────────────────────────────────────────

/**
 * phasesOf(days) → [{ from, state, day, nextOpen, nextClose }], ascending.
 * sessionAt() for every moment: it changes only at these times. The first phase has no start (`from` is null).
 */
export function phasesOf(days) {
  if (!days.length) return [];
  const times = [...new Set(days.flatMap(d => [d.preOpen, d.open, d.close, d.postClose]))].sort((a, b) => a - b);
  return [{ from: null, ...sessionAt(times[0] - 1, days) }, ...times.map(t => ({ from: t, ...sessionAt(t, days) }))];
}

/** tradingDays({ start, end }) → { days, phases }. The dates are 'YYYY-MM-DD'. */
export async function tradingDays({ start, end }) {
  const days = normalizeCalendar(await fetchCalendar(start, end));
  return { days, phases: phasesOf(days) };
}

// ── Stock Recon ─────────────────────────────────────────────────

/**
 * The close a move is measured from: while today's session is running (RTH or
 * after-hours) that is the previous session's close; otherwise — overnight,
 * weekends, pre-market — the most recent COMPLETED session's close. Using the
 * snapshot's prevDailyBar blindly measures a Sunday against Thursday.
 */
export function referenceClose(snap, session) {
  if (!snap) return null;
  const todayRunning = session?.day && (session.state === 'RTH' || session.state === 'POST')
    && snap.dayAt != null && snap.dayAt >= session.day.preOpen - 12 * 3_600_000;
  return todayRunning ? snap.prevClose : (snap.dayClose ?? snap.prevClose);
}

/** One row's derived numbers. */
export function reconRow(u, perp, snap, session = null) {
  const price = perp?.price ?? null;
  const ref = referenceClose(snap, session);
  const mid = perp?.bid && perp?.ask ? (perp.bid + perp.ask) / 2 : null;
  const size = price ? planSize({ price, stepSize: perp.stepSize, minNotional: perp.minNotional }) : null;
  return {
    ...u,
    price,
    refClose: ref,
    dayPct: price && ref ? (price / ref - 1) * 100 : null,
    stockLast: snap?.last ?? null,
    stockAt: snap?.lastAt ?? null,
    basisBp: price && snap?.last ? (price / snap.last - 1) * 1e4 : null,
    spreadBp: mid ? (perp.ask - perp.bid) / mid * 1e4 : null,
    funding: perp?.funding ?? null,
    quoteVol: perp?.quoteVol ?? null,
    size,
  };
}

/**
 * stockRecon({ days, tape }) → { at, rows, tape, perpsError, tapeError }
 * `days` and `tape` are what the caller holds from before, or null. Each source fails on its own: without perps
 * `rows` is null, and without a new tape the old one is used again.
 */
export async function stockRecon({ days = null, tape = null }) {
  const [perps, snaps] = await Promise.allSettled([fetchEquityPerps(), fetchSnapshots(UNIVERSE.map(u => u.ticker))]);
  return reconAnswer({ perps, snaps, days, tape }, Date.now());
}
export function reconAnswer({ perps, snaps, days, tape }, at) {
  const read = snaps.status === 'fulfilled'
    ? Object.fromEntries([...snaps.value].map(([t, s]) => [t, { last: s.last, lastAt: s.lastAt, prevClose: s.prevClose, dayAt: s.dayAt, dayClose: s.dayClose }]))
    : tape;
  const session = days ? sessionAt(at, days) : null;
  return {
    at,
    rows: perps.status === 'fulfilled' ? UNIVERSE.map((u, i) => reconRow({ ...u, rank: i + 1 }, perps.value.get(u.perp), read?.[u.ticker], session)) : null,
    tape: read,
    perpsError: perps.status === 'rejected' ? perps.reason.message : null,
    tapeError: snaps.status === 'rejected' ? snaps.reason.message : null,
  };
}

// ── Stock Watchdog ──────────────────────────────────────────────

/**
 * stockWatch({ ticker }) → { ticker, at, running, day, last, setups, levels, answer }
 * The latest session: today's once it has opened. Without 15 sessions of bars `day` is null.
 */
export async function stockWatch({ ticker }) {
  const now = Date.now();
  const calendar = normalizeCalendar(await fetchCalendar(...watchRange(now)));
  const days = calendar.slice(0, calendar.findLastIndex(d => d.open <= now) + 1);
  if (!days.length) throw new Error('the US calendar has no session to show');
  return watchView(ticker, days, await fetchIntradayBars([...new Set([ticker, 'SPY'])], days[0].open, now), now);
}
export const watchRange = (now) => [isoDay(now - HISTORY_DAYS * DAY), isoDay(now)];

/** `days` end with the session to show, `bars` is what fetchIntradayBars gives. */
export function watchView(ticker, days, bars, now) {
  const read = (t) => { const d = buildDays(bars.get(t), days).at(-1); return d ? dayUntil(d, now) : null; };
  const day = read(ticker), running = now < days.at(-1).close;
  const setups = day ? candidateViews(day, read('SPY')).map(v => ({ ...v, verdict: VERDICTS[v.code] })) : [];
  return {
    ticker, at: now, running,
    day: day && { date: day.date, open: day.open, n: day.n, o: day.o, h: day.h, l: day.l, c: day.c, v: day.v, prevClose: day.prevClose, atr: day.atr },
    last: day ? lastOf(day) : null,
    setups,
    levels: day ? dayLevels(day) : [],
    answer: day ? watchAnswer(ticker, setups, VERDICTS, running, coverage(day)) : null,
  };
}

// ── Order Ticket ────────────────────────────────────────────────

/** ticketContract({ symbol }) → { symbol, contract }. `contract` is null when it isn't a trading US-equity perp. */
export async function ticketContract({ symbol }) {
  return { symbol, contract: (await fetchEquityPerps()).get(symbol) ?? null };
}

/** lastPrice({ symbol }) → { symbol, price } */
export async function lastPrice({ symbol }) {
  return { symbol, price: parseFloat((await getJSON('/fapi/v1/ticker/price', { symbol })).price) };
}

const toTick = (v, tick) => (Number.isFinite(v) ? Number((Math.round(v / tick) * tick).toFixed(decimals(tick))) : NaN);

/** Prices from a stop distance and R multiples. */
export function levelsFromR({ side, entry, slPct, tp1R, tp2R, tick = 0.01 }) {
  const d = entry * slPct / 100, s = side === 'LONG' ? 1 : -1;
  return { sl: toTick(entry - s * d, tick), tp1: toTick(entry + s * d * tp1R, tick), tp2: toTick(entry + s * d * tp2R, tick) };
}
export const ticketLevels = async (q) => levelsFromR(q);

/**
 * fundingExposure({ side, qty, entry, rate, nextAt, closeAt }) → { crosses, usd }
 * Whether the next funding settlement lands before the intraday exit (the bell),
 * and what it would cost: longs pay a positive rate, shorts receive it. P1 found
 * 3% of settlements at |rate| ≥ 0.10%, up to the 2% cap on crypto-linked names
 * (BNC, MSTR, CRCL, COIN) — at a 1% stop that is 2R in one print.
 */
export function fundingExposure({ side, qty, entry, rate, nextAt, closeAt }) {
  if (![qty, entry, rate, nextAt].every(Number.isFinite)) return { crosses: false, usd: 0 };
  const crosses = !Number.isFinite(closeAt) || nextAt <= closeAt;
  return { crosses, usd: crosses ? -(side === 'LONG' ? 1 : -1) * qty * entry * rate : 0 };
}

/**
 * planOf({ side, entry, sl, tp1, tp2, open, last, contract, session, now }) →
 *   { free, size, missing, t, stops, notes, fx, closeLabel }
 * `session` is the phase `now` falls in (phasesOf), or null while the calendar isn't loaded. `stops` are reasons not
 * to enter, `notes` are worth knowing.
 */
export function planOf({ side, entry, sl, tp1, tp2, open, last, contract, session, now }) {
  const { free } = slots(open);
  const size = planSize({ price: entry ?? last, stepSize: contract.stepSize, minNotional: contract.minNotional });
  const missing = [[entry, 'entry'], [sl, 'stop loss'], [tp1, 'TP1'], [tp2, 'TP2']].filter(([v]) => !(v > 0)).map(([, n]) => n);
  const t = missing.length ? null : ticket({ side, entry, sl, tp1, tp2, size, maintPct: contract.maintPct });
  const running = session?.state === 'RTH';
  const closeAt = session ? (running ? session.nextClose : session.day?.close ?? null) : null;
  const fx = t?.ok ? fundingExposure({ side, qty: t.qty, entry: t.entry, rate: contract.funding, nextAt: contract.nextFundingAt, closeAt }) : null;

  const stops = [], notes = [];
  if (t?.ok && !t.stopInsideLiquidation) stops.push(['STOP BEYOND LIQUIDATION', 'The stop is beyond the liquidation price, so it would never trigger.']);
  if (!free) stops.push(['NO FREE SLOT', `All ${ACCOUNT.maxPositions} slots are in use.`]);
  if (session && !running) stops.push([SESSION_TEXT[session.state], 'The intraday plan opens positions in regular hours only.']);
  if (!session) notes.push('The US calendar is not loaded, so the panel cannot say whether the market is open.');
  if (running && closeAt - now < 30 * 60_000) notes.push(`The market closes in ${Math.max(1, Math.ceil((closeAt - now) / 60_000))} min: too little time for an intraday plan to play out.`);
  if (t?.ok && last && Math.abs(entry / last - 1) > 0.03) notes.push(`Entry is ${signedNum((entry / last - 1) * 100, 1)}% from the last price.`);
  if (fx?.crosses && Math.abs(contract.funding) >= 0.0005) notes.push(`Funding ${signedNum(contract.funding * 100, 3)}% settles at ${hhmm(contract.nextFundingAt)} UTC, inside the hold: ${usd(fx.usd)} (${signedNum(fx.usd / -t.usd.stop)}R).`);
  return { free, size, missing, t, stops, notes, fx, closeLabel: closeAt && running ? `${hhmm(closeAt)} UTC` : null };
}
export const ticketPlan = async (q) => planOf(q);
