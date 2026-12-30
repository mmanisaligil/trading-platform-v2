import test from 'node:test';
import assert from 'node:assert/strict';
import { bankDay, fileClock, paymentDays, Quotes, RULE, trade } from '../lab/fx/fixing.js';

const iso = (t) => new Date(t).toISOString().slice(0, 10), HOLIDAYS = new Set(['2024-02-12', '2024-02-23', '2024-05-03', '2024-05-06']);

test('payment days move back to the bank day before, and year end is closed', () => {
  const days = paymentDays(Date.UTC(2024, 1, 1), Date.UTC(2024, 2, 1), HOLIDAYS).map(iso);
  // The 10th is a Saturday, the 25th a Sunday after the holiday of Friday the 23rd.
  assert.deepEqual(days, ['2024-02-05', '2024-02-09', '2024-02-15', '2024-02-20', '2024-02-22', '2024-02-29']);
  assert.deepEqual(paymentDays(Date.UTC(2024, 11, 26), Date.UTC(2025, 0, 6), HOLIDAYS).map(iso), ['2024-12-30']);
  assert.equal(bankDay(Date.UTC(2024, 4, 3), HOLIDAYS), false);
  assert.equal(bankDay(Date.UTC(2024, 4, 4), HOLIDAYS), false);
  assert.equal(bankDay(Date.UTC(2024, 4, 7), HOLIDAYS), true);
});

test('the clock of the files: New York until 2018, European summer time from 2019', () => {
  const hours = (y, m, d) => { const t = Date.UTC(y, m - 1, d, 0, 55); return (fileClock(t) - t) / 36e5; };
  assert.deepEqual([hours(2015, 1, 20), hours(2015, 3, 20), hours(2015, 7, 10), hours(2015, 10, 30), hours(2015, 11, 5)], [-5, -4, -4, -4, -5]);
  assert.deepEqual([hours(2020, 1, 20), hours(2020, 3, 19), hours(2020, 3, 31), hours(2020, 10, 23), hours(2020, 10, 30)], [-5, -5, -4, -4, -5]);
});

// 00:00 in Tokyo on Monday 5 February 2024, in UTC. In winter the files write five hours less than UTC.
const DAY = Date.UTC(2024, 1, 5), T0 = DAY - 9 * 36e5, world = (rows) => new Quotes({ 202402: new Float64Array(rows.flatMap(([t, bid, ask]) => [T0 + t - 5 * 36e5, bid, ask])) }, HOLIDAYS);

test('a quote is the last one known, an old one does not count, and on the way out the next one does', () => {
  const T = RULE.sell, w = world([[T - 95_000, 1, 2], [T - 70_000, 3, 4], [T + 25_000, 5, 6]]);
  assert.equal(w.quote(T0 + T), null);
  assert.deepEqual(w.quote(T0 + T - 60_000), { bid: 3, ask: 4 });
  assert.deepEqual(w.quote(T0 + T, { wait: true }), { bid: 5, ask: 6 });
  assert.equal(world([[T, 5, 4]]).quote(T0 + T), null, 'a bid above the ask is a fault');
});

test('selling at the bid and buying back at the ask is the middle price less both half spreads and the commission', () => {
  const w = world([[RULE.sell, 148.00, 148.02], [RULE.buy, 147.95, 147.99]]), x = trade(w, DAY), cash = (148.00 - 147.99) / 148.01;
  assert.ok(Math.abs(-x.ret - x.cost + RULE.commission - cash) < 1e-12);
  assert.equal(trade(world([[RULE.buy, 147.95, 147.99]]), DAY), null, 'no price at the sale, no trade');
  assert.ok(trade(world([[RULE.sell, 148.00, 148.02], [RULE.buy + 5000, 147.95, 147.99]]), DAY), 'a missing exit never erases a trade');
});
