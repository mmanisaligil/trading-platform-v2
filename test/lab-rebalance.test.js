import test from 'node:test';
import assert from 'node:assert/strict';
import { bond, holidays, left, position, RULE, signals, theories } from '../lab/stocks/rebalance.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const weekdays = (from, n) => { const out = []; for (let t = Date.parse(from); out.length < n; t += 864e5) if (![0, 6].includes(new Date(t).getUTCDay())) out.push(new Date(t).toISOString().slice(0, 10)); return out; };

test('published holidays: Good Friday, Juneteenth only from 2022, New Year on a Saturday is not moved', () => {
  assert.ok(holidays(2024).has('2024-03-29') && holidays(1999).has('1999-04-02'));
  assert.ok(holidays(2022).has('2022-06-20') && !holidays(2021).has('2021-06-18'));
  assert.ok(!holidays(2021).has('2021-12-31') && holidays(2004).has('2004-12-24'));
});

test('the end of the month is counted by the calendar, whatever closes by surprise', () => {
  assert.equal(left('2012-10-26'), 3);                      // Monday and Tuesday were lost to the hurricane; nobody knew on Friday
  assert.equal(left('2024-11-27'), 1);
  assert.equal(left('2024-11-29'), 0);
});

test('the share of stocks drifts, goes back at its limit and at the end of the month', () => {
  const s = signals([{ date: '2024-01-30', s: 0.1, b: 0 }, { date: '2024-01-31', s: 0, b: 0 }, { date: '2024-02-01', s: 0.01, b: 0 }]);
  const up = 0.66 / 1.06 - 0.6, small = 0.606 / 1.006 - 0.6;                                                        // 2.264 points
  near(s[0].limit, up); near(s[0].calendar, up);
  near(s[1].calendar, up);
  near(s[1].limit, (3 * up) / 26);                          // only limits of 2.3, 2.4 and 2.5 points still hold it
  near(s[2].calendar, small);                               // a new month starts at 60% again
});

test('stocks up in the last week: sold against bonds, turned round on the first day of the new month', () => {
  const rows = weekdays('2023-05-01', 25).filter(d => d !== '2023-05-29').map((date, i) => ({ date, s: i === 2 ? 0.02 : 0, b: 0 })), sig = signals(rows), at = (d) => position(rows.slice(0, rows.findIndex(r => r.date === d) + 1), sig.slice(0, rows.findIndex(r => r.date === d) + 1));
  near(at('2023-05-23'), -sig[16].limit / RULE.scale / 2);                                       // Memorial Day is closed, so the last five days begin on the 24th
  near(at('2023-05-24'), (-1 - sig[17].limit / RULE.scale) / 2);
  near(at('2023-05-31'), (-1 - sig[21].limit / RULE.scale) / 2);
  near(at('2023-06-01'), (1 - sig[22].limit / RULE.scale) / 2);
  assert.ok(at('2023-05-31') < -0.5 && at('2023-06-01') > 0);
});

test('a one per cent day of stocks against bonds sells about 0.24 points of 1.5, halved, for the narrowest limits', () => {
  const [a] = signals([{ date: '2024-01-10', s: 0.01, b: 0 }]);
  near(a.limit, 0.0023857, 1e-6);
});

test('T32 is registered with its own files and periods', () => {
  const [t] = theories;
  assert.equal(t.id, 'T32');
  assert.ok(t.files.includes('lab/stocks/rebalance.js') && t.periods.find[1] === t.periods.confirm[0]);
});

test('a seven-year bond: interest alone when the yield stays, about 6% for a point', () => {
  near(bond(4, 4, 365.25 / 2), 0.02);
  assert.ok(bond(4, 3, 1) > 0.058 && bond(4, 3, 1) < 0.063 && bond(4, 5, 1) < -0.056);
});
