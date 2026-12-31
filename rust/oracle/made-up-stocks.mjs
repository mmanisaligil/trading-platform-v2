// ══════════════════════════════════════════════════════════════════
// ORACLE · MADE-UP QUESTIONS FOR THE STOCK HUB
//
// Nothing here is market data. A seed gives the same questions every time. They cover what a live day rarely shows:
// missing bars, early closes, the days the clock changes, half-empty and garbled answers.
// ══════════════════════════════════════════════════════════════════

import { normalizeCalendar } from '../../src/markets/us-session.js';
import { UNIVERSE } from '../../src/stocks/universe.js';
import { phasesOf } from '../../src/ui/stocks/in-js.js';

const DAY = 86_400_000, MINUTE = 60_000, SLOT = 5 * MINUTE;
export const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Random numbers from a seed (mulberry32). */
export function dice(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const between = (lo, hi) => lo + next() * (hi - lo);
  return { next, between, chance: (p) => next() < p, pick: (list) => list[Math.floor(next() * list.length)], whole: (lo, hi) => Math.floor(between(lo, hi + 1)) };
}

// ── the calendar ────────────────────────────────────────────────

const HOLIDAYS = new Set(['2026-11-26', '2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26']);
const EARLY = new Set(['2026-11-27', '2026-12-24']);
/** Rows as Alpaca writes them, first and last date included. */
export function calendarRows(first, last) {
  const rows = [];
  for (let t = Date.parse(first); t <= Date.parse(last); t += DAY) {
    const date = isoDay(t), weekday = new Date(t).getUTCDay();
    if (weekday === 0 || weekday === 6 || HOLIDAYS.has(date)) continue;
    const early = EARLY.has(date);
    rows.push({ close: early ? '13:00' : '16:00', date, open: '09:30', session_close: early ? '1700' : '2000', session_open: '0400', settlement_date: date });
  }
  return rows;
}

// ── bars ────────────────────────────────────────────────────────

const cents = (x) => Math.round(x * 100) / 100;
/** One bar as Alpaca writes it. */
const bar = (t, [o, h, l, c], v) => ({ c, h, l, n: 3, o, t: new Date(t).toISOString().replace('.000Z', 'Z'), v, vw: cents((h + l + c) / 3) });

/** Bars of one session: a walk of `steps` per slot from `from`. `every` leaves slots out, `gone` drops some at random. */
function walk(d, session, { from, drift = 0, noise, volume, every = 1, gone = 0, extended = 0 }) {
  const bars = [], slots = Math.round((session.close - session.open) / SLOT);
  let price = from;
  for (let s = -extended; s < slots + extended; s++) {
    const o = price, c = o * (1 + drift + (d.next() - 0.5) * noise), wick = o * noise * 0.4;
    price = c;
    if (s % every || (s >= 0 && s < slots && d.chance(gone))) continue;
    const prices = [o, Math.max(o, c) + d.next() * wick, Math.min(o, c) - d.next() * wick, c].map(cents);
    bars.push(bar(session.open + s * SLOT, prices, Math.round(volume * d.between(0.4, 1.6))));
  }
  return { bars, last: price };
}

/** The sessions before the day to show. A thin history is as good as a full one: only the day itself has to be complete. */
export function history(d, tickers, sessions, { every = 13, skip = 0, extended = 0 } = {}) {
  const bars = {}, ends = {};
  for (const ticker of tickers) {
    let price = ticker === 'SPY' ? 640 : d.between(20, 900);
    bars[ticker] = [];
    for (const session of sessions) {
      const day = walk(d, session, { from: price * d.between(0.99, 1.01), noise: ticker === 'SPY' ? 0.004 : 0.012, volume: 1000 * every, every, extended });
      price = day.last;
      if (!d.chance(skip)) bars[ticker].push(...day.bars);
    }
    ends[ticker] = price;
  }
  return { bars, ends };
}

/** The day to show, in one of many moods. Bars after `now` exist too when `ahead` is set, which no exchange sends. */
export function lastDay(d, tickers, session, ends, now, { ahead = false } = {}) {
  const bars = {};
  for (const ticker of tickers) {
    const spy = ticker === 'SPY', calm = spy ? 0.1 : 1;
    const day = walk(d, session, {
      from: ends[ticker] * (1 + calm * d.pick([0, 0, 0.003, -0.003, 0.02, -0.02, 0.05, -0.05])),
      drift: calm * d.pick([0, 0, 0.0004, -0.0004, 0.0015, -0.0015]), noise: calm * d.pick([0.001, 0.004, 0.01, 0.03]),
      volume: 1000 * d.pick([0.3, 0.8, 1.5, 3]), gone: d.pick([0, 0, 0, 0.02, 0.05, 0.3]), extended: d.pick([0, 0, 2]),
    });
    bars[ticker] = day.bars.filter(b => ahead || Date.parse(b.t) <= now);
  }
  return bars;
}

export const page = (bars, next = null) => JSON.stringify({ bars, next_page_token: next });

/** A moment at which the day has begun: in the first hours, near the close, or after it. */
export function momentOf(d, session) {
  const length = session.close - session.open;
  return session.open + Math.floor(d.pick([d.between(0, 10 * MINUTE), d.between(0, 3 * 60 * MINUTE), d.between(0, length), length, length + d.between(0, 8 * 60 * MINUTE)]));
}

export function watchQuestion(d, { day = null, thin = 13 } = {}) {
  const all = normalizeCalendar(calendarRows('2026-09-14', '2027-03-31'));
  const at = day ? all.findIndex(s => s.date === day) : d.whole(25, all.length - 2), session = all[at], now = momentOf(d, session);
  const rows = calendarRows(isoDay(now - 32 * DAY), isoDay(now)), days = normalizeCalendar(rows).filter(s => s.open <= now);
  const ticker = d.pick(['MU', 'BRK.B', 'NVDA', 'SPY']), tickers = [...new Set([ticker, 'SPY'])];
  const before = history(d, tickers, days.slice(0, -1), { every: thin, skip: d.pick([0, 0, 0, 0, 0, 0.02]) });
  const today = lastDay(d, tickers, session, before.ends, now, { ahead: d.chance(0.2) });
  return { ask: 'watch', ticker, calendar: JSON.stringify(rows), pages: [page(before.bars, 'bmV4dA=='), page(today)], now };
}

// ── contracts and snapshots ─────────────────────────────────────

const listed = (d, u) => {
  const step = d.pick(['0.01', '0.01', '0.1', '1', '0.001']), base = u.perp.replace('USDT', '');
  return {
    symbol: u.perp, pair: u.perp, contractType: 'TRADIFI_PERPETUAL', status: 'TRADING', maintMarginPercent: d.pick(['2.5000', '5.0000']), quoteAsset: 'USDT', baseAsset: base,
    onboardDate: 1769500000000 + d.whole(0, 1e9), underlyingType: 'EQUITY',
    filters: [
      { filterType: 'PRICE_FILTER', minPrice: '0.01', tickSize: d.pick(['0.01', '0.001', '0.1000']) }, { filterType: 'LOT_SIZE', stepSize: step, minQty: step },
      { filterType: 'MARKET_LOT_SIZE', stepSize: step, minQty: step }, { filterType: 'MIN_NOTIONAL', notional: d.pick(['5', '5', '20', '50']) },
    ],
  };
};

/** What Binance could garble in a field that holds a number as text. `undefined` leaves the field out. */
const ODD = [undefined, null, '', 'abc', ' 12.5 ', '0', '0.00', '-3', '1e3', '.5', '7.', '12abc', '+4', 'NaN', 'Infinity', 25, 0, '1e', '-', '１'];
/** Changes some of the values. `rate` is the share. */
const garble = (d, row, names, rate) => { for (const n of names) if (d.chance(rate)) { const x = d.pick(ODD); if (x === undefined) delete row[n]; else row[n] = x; } return row; };
const some = (d, rows, rate) => rows.filter(() => !d.chance(rate));

export function contracts(d, { odd = 0, gone = 0, universe = UNIVERSE } = {}) {
  const symbols = some(d, universe, gone).map(u => listed(d, u));
  for (const s of symbols) {
    if (!d.chance(odd)) continue;
    d.pick([
      () => { delete s.filters; }, () => { s.filters = []; }, () => { s.filters.splice(1, 1); }, () => { s.filters.push({ filterType: 'LOT_SIZE', stepSize: '0.5', minQty: '0.5' }); },
      () => { s.status = 'SETTLING'; }, () => { s.underlyingType = 'HK_EQUITY'; }, () => { s.quoteAsset = 'USDC'; }, () => { delete s.maintMarginPercent; }, () => { s.onboardDate = null; },
      () => { garble(d, s.filters[1], ['stepSize', 'minQty'], 0.7); }, () => { garble(d, s, ['maintMarginPercent'], 1); }, () => { garble(d, s.filters[3], ['notional'], 1); }, () => { garble(d, s.filters[0], ['tickSize'], 1); },
    ])();
  }
  symbols.push({ symbol: 'BTCUSDT', contractType: 'PERPETUAL', status: 'TRADING', underlyingType: 'COIN', quoteAsset: 'USDT', baseAsset: 'BTC', filters: [] });
  const prices = Object.fromEntries(universe.map(u => [u.perp, d.pick([d.between(1, 60), d.between(60, 900), d.between(900, 5000)])])), names = [...Object.keys(prices), 'BTCUSDT'];
  const price = (s) => prices[s] ?? 90_000, text = (x) => x.toFixed(4);
  const tickers = some(d, names, gone).map(symbol => garble(d, { symbol, lastPrice: text(price(symbol)), priceChangePercent: d.between(-9, 9).toFixed(3), quoteVolume: d.between(1e4, 1e9).toFixed(2), closeTime: 1 }, ['lastPrice', 'priceChangePercent', 'quoteVolume'], odd));
  const premium = some(d, names, gone).map(symbol => {
    const row = garble(d, { symbol, markPrice: text(price(symbol) * 1.0004), indexPrice: text(price(symbol) * 0.9998), lastFundingRate: d.between(-0.002, 0.002).toFixed(8), nextFundingTime: 1796000000000 + d.whole(0, 9) * 3_600_000 }, ['markPrice', 'indexPrice', 'lastFundingRate'], odd);
    if (d.chance(odd)) d.pick([() => { row.nextFundingTime = 0; }, () => { row.nextFundingTime = null; }, () => { delete row.nextFundingTime; }])();
    return row;
  });
  const book = some(d, names, gone).map(symbol => garble(d, { symbol, bidPrice: text(price(symbol) * 0.9999), askPrice: text(price(symbol) * d.pick([1.0001, 1.001])) }, ['bidPrice', 'askPrice'], odd));
  return { perps: { info: JSON.stringify({ timezone: 'UTC', symbols }), tickers: JSON.stringify(tickers), premium: JSON.stringify(premium), book: JSON.stringify(book) }, prices };
}

export function snapshots(d, prices, at, { odd = 0, universe = UNIVERSE } = {}) {
  const time = (ms) => d.pick([new Date(ms).toISOString(), new Date(ms).toISOString().replace('Z', '123456Z'), new Date(ms).toISOString().replace(/\.\d+Z/, 'Z'), new Date(ms).toISOString().replace('Z', '+00:00')]);
  const rows = {};
  for (const u of universe) {
    const p = prices[u.perp] * d.between(0.98, 1.02), dayAt = Date.parse(`${isoDay(at - d.pick([0, 0, 1, 3]) * DAY)}T05:00:00Z`);
    const row = { dailyBar: { c: cents(p), h: cents(p * 1.01), l: cents(p * 0.99), o: cents(p), t: time(dayAt), v: 100 }, latestQuote: { ap: cents(p * 1.001), bp: cents(p) }, latestTrade: { p: cents(p), t: time(at - d.whole(0, 9e5)) }, prevDailyBar: { c: cents(p * d.between(0.95, 1.05)), t: time(dayAt - DAY) } };
    if (d.chance(odd)) d.pick([
      () => { delete row.dailyBar; }, () => { row.dailyBar = null; }, () => { delete row.latestTrade; }, () => { row.latestTrade.p = 0; }, () => { delete row.latestTrade.p; }, () => { row.latestTrade.t = ''; }, () => { row.latestTrade.t = 'yesterday'; },
      () => { delete row.prevDailyBar; }, () => { row.prevDailyBar.c = null; }, () => { row.dailyBar.t = null; }, () => { row.dailyBar.t = '2026-13-01T05:00:00Z'; }, () => { row.dailyBar.c = 0; }, () => { delete row.dailyBar.c; }, () => { row.dailyBar.t = isoDay(at); },
    ])();
    rows[u.ticker] = d.chance(odd / 3) ? null : row;
  }
  for (const t of Object.keys(rows)) if (d.chance(odd / 3)) delete rows[t];
  return JSON.stringify(rows);
}

/** Any moment, close to a change of the session more often than not. */
export function anyMoment(d, days) {
  const s = d.pick(days);
  return Math.floor(d.pick([d.between(s.preOpen - 8 * 60 * MINUTE, s.postClose + 8 * 60 * MINUTE), d.pick([s.preOpen, s.open, s.close, s.postClose]) + d.whole(-1, 1), s.close - d.between(0, 40 * MINUTE)]));
}

export function reconQuestion(d, options = {}) {
  const days = normalizeCalendar(calendarRows('2026-10-19', '2026-12-04')), now = anyMoment(d, days), odd = d.pick([0, 0.1, 0.4]);
  const { perps, prices } = contracts(d, { odd, gone: d.pick([0, 0, 0.1]), ...options });
  const old = () => Object.fromEntries((options.universe ?? UNIVERSE).filter(() => d.chance(0.9)).map(u => [u.ticker, { last: d.pick([null, 10.5, prices[u.perp]]), lastAt: d.pick([null, now - DAY]), prevClose: d.pick([null, 0, 11.25]), dayAt: d.pick([null, now - 2 * DAY, now]), dayClose: d.pick([null, 12]) }]));
  return {
    ask: 'recon', now, perps: d.chance(0.05) ? null : perps, snapshots: d.chance(0.15) ? null : snapshots(d, prices, now, { odd, ...options }),
    question: { days: d.chance(0.1) ? null : days, tape: d.chance(0.3) ? null : old() },
  };
}

export function contractQuestion(d, options = {}) {
  const universe = options.universe ?? UNIVERSE;
  return { ask: 'contract', symbol: d.pick([d.pick(universe).perp, d.pick(universe).perp, 'BTCUSDT', 'NOSUCHUSDT']), perps: contracts(d, { odd: d.pick([0, 0.5]), gone: 0.05, universe }).perps };
}

// ── the order ticket ────────────────────────────────────────────

const priced = (d, x) => (d.chance(0.04) ? d.pick([null, 0, -5]) : x);
export function planQuestion(d) {
  const days = normalizeCalendar(calendarRows('2026-10-19', '2026-12-04')), phases = phasesOf(days), now = anyMoment(d, days);
  const session = d.chance(0.1) ? null : phases.findLast(p => p.from === null || p.from <= now);
  const side = d.pick(['LONG', 'SHORT']), s = side === 'LONG' ? 1 : -1, entry = d.pick([d.between(1, 40), d.between(40, 400), d.between(400, 3500)]), risk = entry * d.pick([0.002, 0.01, 0.03, 0.34, 0.5]);
  const step = d.pick([0.01, 0.01, 0.1, 1, 0.001, 0.25, 1e-7]), last = d.pick([null, 0, entry, entry * 1.01, entry * 1.0301, entry * 0.95]);
  const exact = d.chance(0.5) ? (x) => x : cents;
  return {
    ask: 'plan', question: {
      side, entry: priced(d, exact(entry)), sl: priced(d, exact(entry - s * risk)), tp1: priced(d, exact(entry + s * risk * d.pick([1, 1, -1]))), tp2: priced(d, exact(entry + s * risk * d.pick([1, 2, 2, 0.5]))),
      open: d.whole(0, 6), last,
      contract: { symbol: 'MUUSDT', stepSize: step, minQty: step, tickSize: 0.01, minNotional: d.pick([5, 5, 25, 50]), maintPct: d.pick([0.025, 0.05]), funding: d.pick([null, 0, 0.0001, 0.0005, -0.0005, 0.00049, 0.02, -0.0123]), nextFundingAt: d.pick([null, now + d.whole(0, 8 * 3_600_000), now - 1000, session?.nextClose ?? null]) },
      session, now,
    },
  };
}

export const levelsQuestion = (d) => ({
  ask: 'levels', question: { side: d.pick(['LONG', 'SHORT']), entry: d.pick([null, 0, d.between(0.5, 5000), cents(d.between(1, 900))]), slPct: d.pick([null, 0, 1, 0.75, d.between(0.1, 120)]), tp1R: d.pick([null, 1, 1.5, d.between(-1, 4)]), tp2R: d.pick([2, 3, d.between(0, 9)]), tick: d.pick([0.01, 0.001, 0.25, 0.05, 1, 0.00001, 1e-12, 0]) },
});

export const KINDS = { watch: (d) => watchQuestion(d, { thin: d.pick([1, 3, 13]) }), recon: reconQuestion, contract: contractQuestion, plan: planQuestion, levels: levelsQuestion };
