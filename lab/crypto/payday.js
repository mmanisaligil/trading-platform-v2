// ══════════════════════════════════════════════════════════════════
// CRYPTO ROUND 20 · THE LAST HOUR BEFORE A LARGE FUNDING PAYMENT
//
// T33  Reason: when a coin contract trades far below its coin, everyone who is short pays everyone who is long at a fixed second: every eight, four, two or
//      one hours. The amount follows from the premium so far and is on everyone's screen before. Like a share before its dividend, the contract carries a claim on
//      that payment, and shorts who don't want to pay buy back in time. So the price climbs before the payment and falls by it the moment it is booked.
//      The rule buys an hour before and sells a minute before. It never holds the contract at a payment, so it neither gets one nor pays one.
//
// Where the numbers come from
//      Our own training years, 2020 to 2022 (Binance, one-minute prices), minute 2 to 59 of the last hour. The climb grows with the payment: 12, 16, 41, 128 and
//      110 bp for estimates from 0.2, 0.3, 0.5, 1 and 2%. The hour before shows nothing, the minute after the payment −80 bp. Half of the climb is the contract
//      closing its gap to the coin. Everything here was chosen there. No gain from 2023 on was looked at
//
// Decided    at every full hour. For each coin contract the next payment is the last one plus the hours between the last two (2, 4 or 8). If it is one hour away,
//            the coin is looked at. Contracts that pay every hour are left out: training had none, and their whole payment depends on the hour to come
// Estimate   the average hourly closing premium since the last payment, the first hour counted once, the second twice and so on, as Binance does it. For payments
//            after 08:00 UTC on 18 September 2025 times hours / 8: from then on Binance scales the payment with the length of the cycle; the recorded payments show it
// Bought     every coin with an estimate of −0.5% or below and $10 million or more traded in the last 24 hours, the same money in each. Nothing otherwise
// Trade      market orders: in at the first price of minute 2, out at the first price of minute 59; without a trade in that minute, the last price before it. The two
//            minutes keep clear of the last payment, which can be booked up to 15 seconds late, and of our own reaction time. A contract that stopped trading more
//            than five minutes before the exit counts as a complete loss
// Cost       0.20% for both ways above $100 million a day, else 0.30%: the ordinary fee of 0.05% each way, the rest for spread and slipping
// One bet    all coins of one hour together; the judge resamples 24 such hours at a time
//
// First period 2023 and 2024, second January 2025 to August 2026.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { rulesOf } from '../core/run.js';
import { SEALED } from '../core/sealed.js';
import { Panel, HOUR } from './panel.js';

export const RULE = Object.freeze({ least: 0.005, volume: 1e7, busy: 1e8, cost: [0.0020, 0.0030], in: 2, out: 59, silent: 5, scaled: Date.UTC(2025, 8, 18, 8, 1), cycles: Object.freeze([2, 4, 8]) });
const MIN = 60_000, DIR = 'data/vision/1m', COLS = 8;

/** The payment longs would get in an hour, as far as it is known at the start of hour H: { est, cycle }, or null when none is due then. Negative = longs are paid. */
export function due(c, H, now, rule = RULE) {
  const i = H - c.first, e = Math.min(i - 1, c.n);                                       // a payment at this very second isn't known yet
  if (i < 24 || i > c.n || e < 1) return null;
  const a = c.last[e], b = a > 0 ? c.last[a - 1] : -1, cycle = a - b;
  if (b < 0 || !rule.cycles.includes(cycle)) return null;
  if (a + cycle !== i + 1) return null;
  let sum = 0, weight = 0;
  for (let j = a; j < i; j++) if (!Number.isNaN(c.prem[j])) { sum += (j - a + 1) * c.prem[j]; weight += j - a + 1; }
  return weight > 0 ? { est: (sum / weight) * (now >= rule.scaled ? cycle / 8 : 1), cycle } : null;
}

/** The coins to buy now: [{ sym, est, cycle, dollars }]. */
export function choose(view, rule = RULE) {
  const out = [];
  for (const c of view.live(23)) {                                                        // 24 full hours of trading behind it
    const x = due(c, view.H, view.now, rule);
    if (!x || !(x.est <= -rule.least)) continue;
    const dollars = view.sum(c, 'qv', 24);
    if (dollars >= rule.volume) out.push({ sym: c.sym, ...x, dollars });
  }
  return out;
}

const days = new Map();
/** One UTC day of minutes of a contract: Float64 [t, o, h, l, c, dollars, trades, …] a minute. A missing file is an error, never a skipped trade. */
function minutes(sym, t) {
  const key = `${sym.split('#')[0]}/${new Date(t).toISOString().slice(0, 10)}`;
  if (!days.has(key)) {
    const b = fs.readFileSync(`${DIR}/${key}.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m = new Map();
    for (let i = 0; i < a.length; i += COLS) if (a[i + 6] > 0) m.set(a[i], [a[i + 1], a[i + 4]]);
    if (days.size > 400) days.clear();
    days.set(key, m);
  }
  return days.get(key);
}

/** The first price of minute `rule.in` and of minute `rule.out` after t. Minutes without a trade: the next one on the way in (three at most), the last price before on the way out, a complete loss when that is older than `rule.silent` minutes. */
export function trip(at, t, rule = RULE) {
  let start = NaN, buy = NaN, sell = at(t + rule.out * MIN)?.[0] ?? NaN;
  for (let k = rule.in; k <= rule.in + 3 && !(buy > 0); k++) { buy = at(t + k * MIN)?.[0] ?? NaN; start = t + k * MIN; }
  if (!(buy > 0)) return null;
  for (let k = rule.out - 1; k >= rule.out - rule.silent && !(sell > 0); k--) sell = at(t + k * MIN)?.[1] ?? NaN;
  if (!(sell > 0)) sell = 0;
  return { ret: sell / buy - 1, start, end: t + rule.out * MIN };
}

let panel = null;
export function load() {
  const world = (panel ??= Panel.load()), times = [];
  for (let t = Date.UTC(2020, 0, 1); t + HOUR < world.until && t + HOUR < SEALED.crypto; t += HOUR) times.push(t);
  const make = () => (view) => choose(view).map(x => ({ key: x.sym, side: 1, est: x.est, cycle: x.cycle, cost: x.dollars >= RULE.busy ? RULE.cost[0] : RULE.cost[1] }));
  const outcome = (t, bet) => { const x = trip((m) => minutes(bet.key, m).get(m), t); return x && { ...x, cost: bet.cost }; };
  return { world, times, make, outcome, datesKnown: 'every full hour' };
}

/** The minute files the rule needs between two moments: ['SYM/2024-01-31', …]. Used by fetch-payday.js. */
export function files(from, to) {
  const { world, times } = load(), want = new Set();
  for (const t of times) if (t >= from && t < to) for (const x of choose(world.at(t))) want.add(`${x.sym.split('#')[0]}/${new Date(t).toISOString().slice(0, 10)}`);
  return [...want];
}

export const theories = [
  { id: 'T33', round: 20, title: 'Coins bought in the last hour before a large funding payment to longs, sold a minute before it', market: 'crypto', block: 24,
    periods: { find: [Date.UTC(2023, 0, 1), Date.UTC(2025, 0, 1)], confirm: [Date.UTC(2025, 0, 1), SEALED.crypto] }, files: rulesOf(['lab/crypto/payday.js', 'lab/crypto/panel.js', 'lab/crypto/not-coins.js']), load },
];

