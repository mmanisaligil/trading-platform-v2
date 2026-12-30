// ══════════════════════════════════════════════════════════════════
// STOCKS 10 · SMALL STOCKS THAT JUMPED OVERNIGHT, SOLD SHORT FOR THE DAY
//
// T28  Reason: a small stock that opens far above its last close is on every list of the morning. People buy because they
//      see it, holders and often the company itself sell to them, and by the evening the buyers are gone. Large firms stay
//      away: a few thousand dollars move the price. Outside counts (gross, from the opening price to the close): 65 to 73% of such days
//      end below the open in every year from 2016 to 2024, on average by 3.5 to 4%, by more after larger jumps and with more trading
//      (algos.trade, GapperLab, FILTRIX, SmallCapLab; a thesis on CRSP data 2020 to 2024: −4.1%).
//
// Which      US stocks, no funds, warrants, rights or units; opened 30% to 2,000% above yesterday's close; traded $100,000
//            yesterday and $5 million today by 09:35; last price at 09:35 at least $2; no reverse split that day;
//            highest price from 09:30 to 09:35 at least 3% above the lowest (a company bought for cash stands still from the
//            first minute); no short-sale restriction in force (a fall of 10% yesterday, or 10% below yesterday's close today)
// Clock      chosen at 09:35, sold short at the first price from 09:36 on, bought back at the first price from 15:55 on
//            (five minutes before the end on short days). Never held overnight unless trading is halted
// Stop       at twice the entry price, charged at the highest price of that minute
// Halted     when nothing trades any more by the way out, the short is bought back at the next session's opening price; when there
//            never was one, it counts as a loss of 100%
// Stake      the same for every stock of a day; the day counts once
// Cost       half the spread quoted in each of the two minutes, 0.2% each way for slipping, 0.33% commission ($1 each way on
//            $600), and $0.05 a share for the right to borrow
// Must beat  a short of the small-stock fund IWM over the same minutes
//
// First period 2016 to 2021, second 2022 to 2024. The judge resamples 20 trading days at a time.
// NOT checked, because no free history exists: whether the shares could be borrowed. That needs live notes.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { World } from '../core/clock.js';
import { PERIODS, SEALED } from '../core/sealed.js';
import { rulesOf } from '../core/run.js';
import { usCalendar } from '../macro/sessions.js';
import { Funds, OPEN as FIRST } from './funds.js';
import { jumpDays, seen, short, OPEN } from './jump-bars.js';
import { NOT_STOCKS } from './not-stocks.js';

export const RULE = Object.freeze({ gap: 0.3, dollars: 5e6, price: 2, range: 0.03, decide: OPEN + 5, enter: OPEN + 6, leave: 5, stop: 1 });
export const COST = Object.freeze({ slip: 0.004, commission: 0.0033, borrow: 0.05, noQuote: 0.015 });
const MIN = 60_000, DAILY = 'data/equity/daily';
const NOT_SHARES = /\bETFs?\b|\bETN|\bFund\b|iShares|SPDR|ProShares|Direxion|Vanguard|VanEck|WisdomTree|GraniteShares|T-Rex|Grayscale|MicroSectors|iPath|\bWarrants?\b|\bRights?\b|\bUnits?\b|Preferred|\b[23]X\b|Notes due/i;
/** Companies whose ticker belongs to a fund today, so that the name on file is the wrong one. By hand, from every ticker its name had excluded. */
const REUSED = new Set('ARIA SHLD NMBL ENTL CSRA NITE CIR SEMG BREW THOR TRIL EV RESI LAZR ACOR AT XONE FLXN DICE VOLT USX SONN'.split(' '));

/** A share of a company, judged by its ticker and its name. */
export const isShare = (sym, title = '') => REUSED.has(sym) || (!NOT_STOCKS.has(sym) && !/\.|^[A-Z]{4}[WRU]$/.test(sym) && !NOT_SHARES.test(title));

/** Sessions of one stock: Map date → { low, open, close, before, next } with the closes and the next opening price around it. */
function daily(sym) {
  const b = fs.readFileSync(`${DAILY}/${sym}.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m = new Map();
  for (let r = 0; r < a.length; r += 6) m.set(new Date(a[r] + 12 * 36e5).toISOString().slice(0, 10), { low: a[r + 3], close: a[r + 4], before: r ? a[r - 2] : NaN, next: r + 6 < a.length ? a[r + 7] : NaN });
  return m;
}

/** Yesterday's fall of 10% keeps the restriction in force today. */
const restricted = (y) => !!y && y.low <= 0.9 * y.before;

export const wanted = (r) => r.gap >= RULE.gap && r.dollars >= RULE.dollars && r.price >= RULE.price && r.high >= (1 + RULE.range) * r.low
  && r.low > 0.9 * r.last && !r.split && !r.restricted && r.share;

function load() {
  const days = usCalendar(), at = new Map(days.map((d, i) => [d.date, i])), rows = [], bars = new Map(), files = new Map();
  const titles = new Map(JSON.parse(fs.readFileSync('data/equity/all-assets.json', 'utf8')).map(a => [a.symbol, a.name ?? '']));
  const splits = new Set(JSON.parse(fs.readFileSync('data/equity/reverse-splits.json', 'utf8')).map(s => `${s.symbol} ${s.ex_date}`));
  const spreads = JSON.parse(fs.readFileSync('data/equity/jumpers/spreads.json', 'utf8')), iwm = Funds.load(['IWM']), row = new Map(iwm.days.map((d, i) => [d.date, i]));
  for (const { date, list } of jumpDays()) {
    const day = days[at.get(date)], yesterday = days[at.get(date) - 1]?.date;
    for (const x of list) {
      const s = x.gap >= RULE.gap ? seen(x.bars, RULE.decide) : null;
      if (!s) continue;
      if (!files.has(x.sym)) files.set(x.sym, daily(x.sym));
      const known = day.open + (RULE.decide - OPEN) * MIN, key = `${date} ${x.sym}`;
      rows.push({ known, sym: x.sym, date, gap: x.gap, dollars: s.dollars, price: s.price, low: s.low, high: s.high, last: s.open / (1 + x.gap), split: splits.has(`${x.sym} ${date}`), restricted: restricted(files.get(x.sym).get(yesterday)), share: isShare(x.sym, titles.get(x.sym)) });
      bars.set(key, { bars: x.bars, today: files.get(x.sym).get(date) });
    }
  }
  const world = new World({ sealedFrom: SEALED.stocks }).add('jump', rows);
  const times = days.map(d => d.open + (RULE.decide - OPEN) * MIN).filter(t => t >= PERIODS.stocks.find[0] && t < SEALED.stocks), dayOf = new Map(days.map(d => [d.open + (RULE.decide - OPEN) * MIN, d]));
  const make = () => (view) => view.since('jump', 1).filter(wanted).map(r => ({ key: r.sym, side: -1, price: r.price }));
  const outcome = (t, bet) => {
    const day = dayOf.get(t), key = `${day.date} ${bet.key}`, { bars: b, today } = bars.get(key), end = OPEN + (day.close - day.open) / MIN - RULE.leave;
    const x = short(b, { from: RULE.enter, to: end, stop: RULE.stop });
    if (!x) return null;
    let exit = x.exit;
    if (x.how === 'stuck') exit = today?.next > 0 ? exit * (today.next / today.close) : 2 * x.entry; // both adjusted alike, so only their ratio is used
    const [a, z] = spreads[key] ?? [null, null], cost = ((a ?? COST.noQuote) + (z ?? COST.noQuote)) / 2 + COST.slip + COST.commission + COST.borrow / x.entry;
    const f = row.get(day.date), p = iwm.value('IWM', f, x.in - OPEN, FIRST), q = iwm.value('IWM', f, Math.min(x.out, end) - OPEN, FIRST), fund = q / p - 1;
    if (!(p > 0 && q > 0)) throw new Error(`no price of IWM on ${day.date}`);
    return { ret: exit / x.entry - 1, cost, start: day.open + (x.in - OPEN) * MIN, end: day.close, base: fund - cost, how: x.how };
  };
  return { world, times, datesKnown: 'one fixed minute of every session of the exchange calendar, which is published in advance', make, outcome };
}

export const theories = [
  { id: 'T28', round: 12, title: 'Small stocks that opened 30% or more higher, sold short from 09:36 to 15:55', market: 'stocks', block: 20,
    files: rulesOf(['lab/stocks/jumpers.js', 'lab/stocks/jump-bars.js', 'lab/stocks/fetch-jumpers.js', 'lab/stocks/fetch-jump-spreads.js', 'lab/stocks/not-stocks.js', 'lab/stocks/funds.js']), load },
];
