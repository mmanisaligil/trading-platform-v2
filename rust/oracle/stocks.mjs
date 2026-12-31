// ══════════════════════════════════════════════════════════════════
// ORACLE · THE STOCK HUB      node rust/oracle/stocks.mjs [--check]
//
// Saves what the panel's JavaScript answers to a few hundred made-up questions, for `cargo test`. Out of thousands of
// random questions it keeps those that show something new: another setup, veto, warning or refusal. The rest is
// written by hand: empty, missing, late and garbled answers, early closes and the days the clock changes.
//
// `stricter` marks the few answers that Rust refuses as a whole, where JavaScript goes on with what it can read.
// ══════════════════════════════════════════════════════════════════

import { URL } from 'node:url';
import { ACCOUNT } from '../../src/stocks/sizing.js';
import { UNIVERSE } from '../../src/stocks/universe.js';
import { VERDICTS } from '../../src/stocks/verdicts.js';
import { normalizeCalendar } from '../../src/markets/us-session.js';
import { NODE, bits, save, say, sources } from './compare.mjs';
import { phasesOf } from '../../src/ui/stocks/in-js.js';
import { calendarRows, contractQuestion, contracts, dice, history, isoDay, lastDay, levelsQuestion, momentOf, page, planQuestion, reconQuestion, snapshots } from './made-up-stocks.mjs';
import { answerInJavaScript, plain } from './stock-answers.mjs';

const DAY = 86_400_000, MINUTE = 60_000;
const texts = [], cases = [];
const FIELDS = new Set(['calendar', 'snapshots', 'text', 'info', 'tickers', 'premium', 'book']);
/** The question with its texts replaced by their numbers in the list: most cases share them. */
function short(value, key = '') {
  const number = (t) => { if (t === null) return null; t = t.replace(/"n":3,|,"vw":[\d.]+/g, ''); const at = texts.indexOf(t); return at < 0 ? texts.push(t) - 1 : at; };
  if (FIELDS.has(key)) return number(value);
  if (key === 'pages') return value.map(number);
  return value && typeof value === 'object' && !Array.isArray(value) && key !== 'question' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, short(v, k)])) : value;
}
async function keep(name, ask, stricter = false) {
  if (cases.some(c => c.name === name)) throw new Error(`two cases are called ${name}`);
  const answer = await answerInJavaScript(ask);
  if (answer.failed && /nobody answers|wrong page|more pages/.test(answer.failed)) throw new Error(`${name}: ${answer.failed}`);
  cases.push({ name, ...(stricter ? { stricter } : {}), ask: JSON.stringify(short(ask)), answer: JSON.stringify(plain(answer)) });
  return answer;
}
/** Keeps the random questions whose answer shows something that none before it did. */
async function gather(kind, count, make, shows) {
  const seen = new Set();
  for (let seed = 1; seed <= count; seed++) {
    const ask = make(dice(seed)), { ok } = await answerInJavaScript(ask), fresh = shows(ok).filter(x => !seen.has(x));
    if (!fresh.length) continue;
    fresh.forEach(x => seen.add(x));
    await keep(`${kind} ${seed}: ${fresh.slice(0, 3).join(', ')}`, ask);
  }
  say(`${kind}: ${seen.size} things shown`);
}
const edited = (text, ...changes) => { for (const [a, b] of changes) { if (!text.includes(a)) throw new Error(`not in the text: ${a}`); text = text.replace(a, () => b); } return text; };

// ── the calendar ────────────────────────────────────────────────

const rowsText = (a, b) => JSON.stringify(calendarRows(a, b)), autumn = rowsText('2026-10-29', '2026-11-04');
await keep('days: the clock goes back on 1 November', { ask: 'days', calendar: autumn });
await keep('days: the clock goes forward on 14 March', { ask: 'days', calendar: rowsText('2027-03-11', '2027-03-16') });
await keep('days: Thanksgiving and an early close', { ask: 'days', calendar: rowsText('2026-11-25', '2026-11-30') });
await keep('days: Christmas', { ask: 'days', calendar: rowsText('2026-12-23', '2026-12-28') });
await keep('days: none', { ask: 'days', calendar: '[]' });
await keep('days: no answer', { ask: 'days', calendar: null });
await keep('days: not JSON', { ask: 'days', calendar: '<html>busy</html>' });
await keep('days: not a list', { ask: 'days', calendar: '{"message":"forbidden."}' });
await keep('days: cut off', { ask: 'days', calendar: autumn.slice(0, 200) });
await keep('days: a row without its times', { ask: 'days', calendar: '[{"date":"2026-11-02"}]' });
await keep('days: not in order', { ask: 'days', calendar: JSON.stringify(calendarRows('2026-10-29', '2026-11-04').reverse()) });
await keep('days: without the long session', { ask: 'days', calendar: '[{"date":"2026-11-02","open":"09:30","close":"16:00"},{"date":"2026-11-27","open":"09:30","close":"13:00","session_open":null,"session_close":null}]' });
await keep('days: times without a colon', { ask: 'days', calendar: '[{"date":"2026-11-02","open":"0930","close":"1600"}]' });
await keep('days: a date that does not exist', { ask: 'days', calendar: edited(autumn, ['2026-10-30', '2026-02-30']) }, true);
await keep('days: a time that does not exist', { ask: 'days', calendar: edited(autumn, ['16:00', '25:00']) }, true);
await keep('days: a day that ends before it opens', { ask: 'days', calendar: edited(autumn, ['16:00', '08:00']) }, true);

// ── Stock Recon ─────────────────────────────────────────────────

const FEW = { universe: [...UNIVERSE.filter((u, i) => i % 9 === 0), { ticker: 'BRK.B', perp: 'BRKBUSDT' }] };
const market = contracts(dice(7), FEW), noon = Date.parse('2026-11-25T17:00:00Z'), days = normalizeCalendar(calendarRows('2026-10-29', '2026-12-04'));
const shots = snapshots(dice(8), market.prices, noon, FEW);
const recon = (more) => ({ ask: 'recon', now: noon, perps: market.perps, snapshots: shots, question: { days, tape: null }, ...more });
const { ok: whole } = await keep('recon: all there', recon());
const kept = JSON.parse(JSON.stringify(whole.tape));
await keep('recon: no calendar yet', recon({ question: { days: null, tape: null } }));
await keep('recon: an empty calendar', recon({ question: { days: [], tape: null } }));
await keep('recon: no Binance', recon({ perps: null }));
await keep('recon: no Alpaca, nothing from before', recon({ snapshots: null }));
await keep('recon: no Alpaca, the last tape', recon({ snapshots: null, question: { days, tape: kept } }));
await keep('recon: neither', recon({ perps: null, snapshots: null, question: { days, tape: kept } }));
for (const [name, time] of Object.entries({
  'before the pre-market': '2026-11-25T08:59:59.999Z', 'pre-market begins': '2026-11-25T09:00:00Z', 'a moment before the open': '2026-11-25T14:29:59.999Z', 'the open': '2026-11-25T14:30:00Z',
  'the close': '2026-11-25T21:00:00Z', 'after-hours end': '2026-11-26T01:00:00Z', 'Thanksgiving': '2026-11-26T17:00:00Z', 'an early close': '2026-11-27T18:00:00Z', 'after-hours of an early close end': '2026-11-27T22:00:00Z',
  'the Friday before the clock changes': '2026-10-30T13:30:00Z', 'the Monday after it': '2026-11-02T13:30:00Z', 'that Monday\'s open': '2026-11-02T14:30:00Z', 'before the calendar': '2026-10-01T15:00:00Z', 'after the calendar': '2027-01-05T15:00:00Z',
})) await keep(`recon: ${name}`, recon({ now: Date.parse(time), snapshots: snapshots(dice(9), market.prices, Date.parse(time), FEW) }));
await keep('recon: a tape that is three days late', recon({ now: noon + 3 * DAY }));
const perps = (changes) => ({ perps: { ...market.perps, ...changes } });
await keep('recon: the daily bar of the evening before', recon({ snapshots: '{"SPCX":{"dailyBar":{"c":10,"t":"2026-11-24T21:00:00Z"},"prevDailyBar":{"c":9},"latestTrade":{"p":10.5,"t":""}}}' }));
await keep('recon: a daily bar a moment older', recon({ snapshots: '{"SPCX":{"dailyBar":{"c":10,"t":"2026-11-24T20:59:59.999Z"},"prevDailyBar":{"c":9}}}' }));
await keep('recon: empty lists', recon({ perps: { info: '{"symbols":[]}', tickers: '[]', premium: '[]', book: '[]' }, snapshots: '{}' }));
await keep('recon: contracts without prices', recon(perps({ tickers: '[]' })));
await keep('recon: prices without contracts', recon(perps({ info: '{"symbols":[]}' })));
await keep('recon: no list of contracts', recon(perps({ info: '{}' })));
await keep('recon: an error instead of prices', recon(perps({ tickers: '{"code":-1003,"msg":"Too many requests"}' })));
await keep('recon: prices that are not JSON', recon({ ...perps({ book: '<html></html>' }), snapshots: '' }));
await keep('recon: an empty row', recon(perps({ premium: '[null]' })));
await keep('recon: null instead of prices', recon(perps({ tickers: 'null' })));
await keep('recon: null instead of snapshots', recon({ snapshots: 'null' }), true);
await keep('recon: a list instead of snapshots', recon({ snapshots: '[]' }), true);
await keep('recon: a snapshot with a price as text', recon({ snapshots: '{"SPCX":{"latestTrade":{"p":"12.5","t":"2026-11-25T16:59:00Z"}}}' }), true);
await gather('recon', 150, (d) => reconQuestion(d, FEW), (ok) => (ok?.rows ?? []).flatMap(r => [
  r.size?.reasons.map(x => x.replace(/[\d.]+/g, '#')).join('; '), r.size?.splitExact === false && 'an odd split', r.price == null && r.stockLast != null && 'a ticker without a price', r.price === 0 && 'a price of 0', r.price < 0 && 'a price below 0',
  r.refClose === 0 && 'a close of 0', r.spreadBp === null && r.price > 0 && 'no spread', r.stockAt === null && r.stockLast > 0 && 'a trade without a time', Number.isNaN(r.funding) && 'garbled funding', Number.isNaN(r.stockAt) && 'a garbled time',
].filter(Boolean)));

// ── contracts and prices ────────────────────────────────────────

const contract = (symbol, changes) => ({ ask: 'contract', symbol, ...perps(changes) });
await keep('contract: there', contract('BRKBUSDT', {}));
await keep('contract: crypto', contract('BTCUSDT', {}));
await keep('contract: unknown', contract('NOSUCHUSDT', {}));
const one = JSON.stringify({ symbols: [{ symbol: 'BRKBUSDT', contractType: 'TRADIFI_PERPETUAL', status: 'TRADING', maintMarginPercent: '5.0', quoteAsset: 'USDT', baseAsset: 'BRKB', underlyingType: 'EQUITY', filters: [{ filterType: 'MARKET_LOT_SIZE', stepSize: '0.5', minQty: '1' }, { filterType: 'MIN_NOTIONAL', notional: '7' }] }] });
for (const [name, ...change] of [['as it is', '', ''], ['settling', 'TRADING"', 'SETTLING"'], ['a Korean share', '"EQUITY"', '"KR_EQUITY"'], ['in USDC', '"quoteAsset":"USDT"', '"quoteAsset":"USDC"'], ['not a TradFi contract', 'TRADIFI_PERPETUAL', 'PERPETUAL'],
  ['without a margin rate', '"maintMarginPercent":"5.0",', ''], ['without a minimum', ',{"filterType":"MIN_NOTIONAL","notional":"7"}', ''], ['without filters', /,"filters":.*\]/.exec(one)[0].slice(0, -1), '']]) await keep(`contract: ${name}`, contract('BRKBUSDT', { info: edited(one, change) }));
await keep('contract: no answer', { ask: 'contract', symbol: 'MUUSDT', perps: null });
await gather('contract', 300, (d) => contractQuestion(d, FEW), (ok) => (ok ? Object.entries(ok).map(([k, v]) => `${k} ${v === null ? 'missing' : Number.isNaN(v) ? 'garbled' : v === 0 ? 'zero' : 'there'}`) : ['none']));
for (const text of ['{"symbol":"MUUSDT","price":"101.2500","time":1}', '{"price":7}', '{"price":null}', '{}', '{"price":""}', '{"price":"abc"}', '{"price":" 5 x"}', '{"code":-1121}', 'null', '', '<html>']) await keep(`last: ${text}`, { ask: 'last', text });
await keep('last: no answer', { ask: 'last', text: null });
await keep('last: a list', { ask: 'last', text: '[]' }, true);

// ── Stock Watchdog ──────────────────────────────────────────────

const all = normalizeCalendar(calendarRows('2026-09-14', '2027-03-31'));
/** One ticker's weeks before a day. The random days that follow share them. */
function weeks(day, ticker, seed) {
  const d = dice(seed), at = all.findIndex(s => s.date === day), session = all[at], tickers = [...new Set([ticker, 'SPY'])];
  const { bars, ends } = history(d, tickers, all.slice(at - 16, at), { every: 26, extended: 1 });
  return { session, ticker, tickers, ends, before: page(bars, 'bmV4dA==') };
}
const at = (w, now, pages) => ({ ask: 'watch', ticker: w.ticker, calendar: rowsText(isoDay(now - 32 * DAY), isoDay(now)), pages, now });
const plainWeek = weeks('2026-11-25', 'MU', 1), places = [plainWeek, weeks('2026-11-27', 'NVDA', 2), weeks('2026-11-02', 'BRK.B', 3), weeks('2027-03-15', 'MU', 4), weeks('2026-12-24', 'SPY', 5)];
await gather('watch', 2500, (d) => { const w = d.pick(places), now = momentOf(d, w.session); return at(w, now, [w.before, page(lastDay(d, w.tickers, w.session, w.ends, now))]); }, (ok) => (!ok.day ? ['no day'] : [
  ...ok.setups.map(s => `${s.code} ${s.state} ${[s.sig?.dir, ...s.sig?.vetoes ?? []].filter(Boolean).join('+')}`), ok.answer.detail.replace(/\d+/g, '#').replace(/(rules:) .*/, '$1'), `${ok.day.date} ${ok.running}`, `${ok.levels.length} levels`,
]));
{
  const w = plainWeek, now = w.session.open + 150 * MINUTE + 1234, today = lastDay(dice(12), w.tickers, w.session, w.ends, now), day = page(today), ask = (...pages) => at(w, now, pages);
  const change = (edit) => { const copy = JSON.parse(JSON.stringify(today)); edit(copy.MU, copy); return ask(w.before, page({ SPY: copy.SPY }, 'x'), page({ MU: copy.MU })); };
  await keep('watch: a whole day', ask(w.before, day));
  await keep('watch: the same in three pages', ask(w.before, page({ MU: today.MU }, 'x'), page({ SPY: today.SPY })));
  await keep('watch: SPY did not come', ask(w.before, page({ MU: today.MU })));
  await keep('watch: the ticker did not come', ask(page({}, 'x'), page({ SPY: today.SPY })));
  await keep('watch: no bars', ask('{"bars":{},"next_page_token":null}'));
  await keep('watch: null for bars', ask('{"bars":null,"next_page_token":null}'));
  await keep('watch: an empty mark for the next page', ask('{"bars":{},"next_page_token":""}', w.before, day));
  for (const count of [15, 16]) await keep(`watch: ${count} sessions`, { ...ask(w.before, day), calendar: JSON.stringify(calendarRows('2026-10-29', '2026-11-25').slice(-count)) });
  await keep('watch: today has none', ask(w.before, page({})));
  await keep('watch: the second page is lost', ask(w.before, null));
  await keep('watch: the second page is an error', ask(w.before, '<html>'));
  await keep('watch: no calendar', { ...ask(w.before, day), calendar: null });
  await keep('watch: an empty calendar', { ...ask(w.before, day), calendar: '[]' });
  await keep('watch: a calendar that has not begun', { ...ask(w.before, day), calendar: rowsText('2026-12-01', '2026-12-04') });
  await keep('watch: a day before the open', at(w, w.session.open - 1, [w.before, page({})]));
  await keep('watch: the moment of the open', at(w, w.session.open, [w.before, page({})]));
  await keep('watch: the first bar', at(w, w.session.open + 5 * MINUTE, [w.before, page({ MU: today.MU.slice(0, 1), SPY: today.SPY.slice(0, 1) })]));
  await keep('watch: the close', at(w, w.session.close, [w.before, day]));
  await keep('watch: bars that stopped an hour ago', change((mu) => mu.splice(18)));
  await keep('watch: the first bar is missing', change((mu) => mu.shift()));
  await keep('watch: SPY without its first bar', change((mu, both) => both.SPY.shift()));
  await keep('watch: a price of null', change((mu) => { mu[4].c = null; mu[5].h = null; }));
  await keep('watch: a bar without its prices', change((mu) => { mu[3] = { t: mu[3].t }; }));
  await keep('watch: prices as text', change((mu) => { mu[2].c = String(mu[2].c); mu[3].l = 'low'; }));
  await keep('watch: a bar without a time', change((mu) => { delete mu[6].t; }));
  await keep('watch: a garbled time', change((mu) => { mu[6].t = 'noon'; }));
  await keep('watch: the same bar twice', change((mu) => { mu.splice(7, 0, { ...mu[7], c: mu[7].c + 1 }); }));
  await keep('watch: bars out of order', change((mu) => { mu.reverse(); }));
  await keep('watch: a bar off the grid', change((mu) => { mu[8].t = mu[8].t.replace(':00Z', ':07.5Z'); }));
  await keep('watch: a bar in the last seconds', at(w, w.session.close, [w.before, page({ ...today, MU: [...today.MU, { ...today.MU[0], t: new Date(w.session.close - 1000).toISOString() }] })]));
  await keep('watch: old bars, then a gap of months', ask(page({ MU: [{ ...today.MU[0], t: '2026-06-01T14:30:00Z' }] }, 'x'), w.before, day));
  await keep('watch: a page that is a list', ask('[]'), true);
}

// ── the order ticket ────────────────────────────────────────────

await gather('plan', 6000, planQuestion, (ok) => [
  `missing ${ok.missing.join('+')}`, ...ok.stops.map(s => s[0]), ...ok.notes.map(n => n.replace(/[\d.:]+/g, '#')), ...(ok.t?.errors ?? []).map(e => e.replace(/[\d.]+/g, '#')), `free ${ok.free}`,
  ok.t?.ok ? `${ok.t.side} ${ok.t.r.tp1ThenBE < 0 ? 'costs eat TP1' : 'pays'} ${ok.fx.crosses} ${ok.size.splitExact}` : 'no ticket', ok.closeLabel ?? 'no close',
]);
{
  const phases = phasesOf(days), phase = (text) => phases.findLast(p => p.from <= Date.parse(text)), open = phase('2026-11-25T15:00:00Z'), now = Date.parse('2026-11-25T15:00:00Z');
  const contract = { symbol: 'MUUSDT', stepSize: 0.1, minNotional: 5, maintPct: 0.025, tickSize: 0.01, funding: 0.001, nextFundingAt: Date.parse('2026-11-26T00:00:00Z') };
  const plan = (more, facts) => ({ ask: 'plan', question: { side: 'LONG', entry: 100, sl: 99, tp1: 101, tp2: 102, open: 0, last: 100, contract: { ...contract, ...facts }, session: open, now, ...more } });
  await keep('plan: a price that divides exactly', plan({}));
  await keep('plan: exactly the minimum', plan({}, { minNotional: 30 }));
  await keep('plan: just above the minimum', plan({}, { minNotional: 29.8 }));
  await keep('plan: just below the minimum', plan({}, { minNotional: 30.2 }));
  await keep('plan: after-hours, with funding before the next close', plan({ session: phase('2026-11-25T22:00:00Z'), now: Date.parse('2026-11-25T22:00:00Z') }));
  await keep('plan: a late session, whose close has passed', plan({ now: open.nextClose + 1 }));
  await keep('plan: the last minute', plan({ now: open.nextClose - 1 }));
  await keep('plan: half an hour before the close', plan({ now: open.nextClose - 30 * MINUTE }));
}
for (let seed = 1; seed <= 60; seed++) await keep(`levels ${seed}`, levelsQuestion(dice(seed)));

// ── numbers and times as text ───────────────────────────────────

const NUMBERS = ['', ' ', '0', '-0', '1', '+1', '1.', '.5', '.', '-', '+', 'e5', '1e5', '1E-5', '1e', '1e+', ' 12.5\n', '12abc', 'abc', '1_000', '1,000', 'Infinity', '-Infinity', 'infinity', 'NaN', '0.1', '123456789012345678901234567890', '4.35', '1e400', '1e-400', '\u00a07', '\ufeff7', '７', '--1', '1.2.3'];
const TIMES = ['2026-11-25', '2026-02-29', '2028-02-29', '2026-11-25T14:30:00Z', '2026-11-25T14:30:00.1Z', '2026-11-25T14:30:00.123456789Z', '2026-11-25T14:30:00.9999Z', '2026-11-25T14:30:00+00:00', '2026-11-25T14:30:00-05:00', '1969-12-31T23:59:59.999Z', '2000-02-29T00:00:00Z', '2026-13-01', '2026-00-10', '2026-11-32', '2026-11-25T25:00:00Z', '2026-11-25T14:60:00Z', '2026-11-25T14:30:00.Z', 'yesterday', '', '2026-11-25T14:30:00+5'];

const FILES = ['src/ui/stocks/in-js.js', 'src/ui/stocks/watch-view.js', 'src/ui/stocks/session-view.js', 'src/ui/stocks/ticket-format.js', 'src/adapters/alpaca.js', 'src/adapters/binance.js', 'src/markets/us-session.js', 'src/stocks/days.js', 'src/stocks/instruments.js', 'src/stocks/sizing.js', 'src/stocks/strategies.js', 'src/stocks/universe.js', 'src/stocks/verdicts.js'];
save(new URL('../crates/stocks-live/tests/node.json', import.meta.url), {
  node: NODE, sources: sources(FILES),
  universe: UNIVERSE.map(u => `${u.ticker} ${u.perp}`).join(' '), account: ACCOUNT, verdicts: VERDICTS,
  numbers: NUMBERS.map(t => `${JSON.stringify(t)} ${bits(Number(t))} ${bits(parseFloat(t))}`), times: TIMES.map(t => `${JSON.stringify(t)} ${bits(Date.parse(t))}`),
  texts, cases,
});
say(`${cases.length} cases, ${texts.length} texts`);
