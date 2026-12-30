import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { filings, isoDate, openZip, symbols, table, ticker } from '../lab/stocks/sec.js';
import { carryOn, usage } from '../lab/stocks/company.js';
import { reactionOf, spaced } from '../lab/stocks/earnings.js';
import { buyers, clusters, ownChoice } from '../lab/stocks/insiders.js';
import { usCalendar } from '../lab/macro/sessions.js';

/** A zip with several files, stored or deflated. */
function zip(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, text, method] of files) {
    const raw = Buffer.from(text), body = method === 8 ? zlib.deflateRawSync(raw) : raw, n = Buffer.from(name), l = Buffer.alloc(30), d = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(method, 10); d.writeUInt32LE(zlib.crc32(raw), 16); d.writeUInt32LE(body.length, 20); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(at, 42);
    parts.push(l, n, body); dir.push(d, n);
    at += 30 + n.length + body.length;
  }
  const tail = Buffer.alloc(22), index = Buffer.concat(dir);
  tail.writeUInt32LE(0x06054b50, 0); tail.writeUInt16LE(files.length, 10); tail.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, index, tail]);
}

test('a zip with several files gives each by name, and damage is noticed', () => {
  const buf = zip([['a.tsv', 'first', 8], ['sub/b.tsv', 'second', 0]]), read = openZip(buf);
  assert.equal(read('a.tsv'), 'first');
  assert.equal(read('b.tsv'), 'second');
  assert.throws(() => read('c.tsv'), /not in the zip/);
  buf[buf.indexOf('second')] = 88;
  assert.throws(() => openZip(buf)('b.tsv'), /checksum/);
  assert.throws(() => openZip(Buffer.from('<html>refused</html>')), /complete zip/);
});

test('columns are found by name, and a missing one stops the read', () => {
  const text = 'B\tA\tC\r\n2\t1\t3\r\n5\t4\t\r\n';
  assert.deepEqual(table(text, ['A', 'C']), [{ A: '1', C: '3' }, { A: '4', C: '' }]);
  assert.throws(() => table(text, ['D']), /no column D/);
});

test('dates and tickers are read the way they are written', () => {
  assert.equal(isoDate('04-JAN-2016'), '2016-01-04');
  assert.equal(isoDate(''), null);
  assert.deepEqual(['aapl', 'BRK-B', 'brk/a', 'NYSE: KO', '(TWTR)', 'NONE', 'N/A', 'GOOG, GOOGL'].map(ticker), ['AAPL', 'BRK.B', 'BRK.A', 'KO', 'TWTR', null, null, null]);
});

test('filings of the sealed period are cut', () => {
  const block = { accessionNumber: ['1', '2', '3'], form: ['8-K', '8-K', '10-K'], filingDate: ['2025-01-01', '2024-12-31', '2024-01-01'], acceptanceDateTime: ['c', 'b', 'a'], items: ['2.02', '2.02,9.01', ''], primaryDocument: ['x', 'y', 'z'] };
  assert.deepEqual(filings(block, r => r.form === '8-K', '2025-01-01').map(r => r.id), ['2']);
});

test('a field with several tickers gives them all, a name gives none', () => {
  assert.deepEqual(['LEN, LEN.B', 'Z AND ZG', 'BIO BIOB', 'VIACA,VIAC', '3M CO', 'NASD', 'aapl'].map(symbols), [['LEN', 'LEN.B'], ['Z', 'ZG'], ['BIO', 'BIOB'], ['VIACA', 'VIAC'], [], [], ['AAPL']]);
});

const DATES = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2016, 0, 1 + i)).toISOString().slice(0, 10));

test('a ticker belongs to a company from the day after it was first written, and slips change nothing', () => {
  const names = { 1: [['2016-01-01', ['OLD'], 3], ['2016-01-10', ['NEW'], 1], ['2016-01-11', ['NEW'], 1]], 2: [['2016-01-05', ['OLD'], 1]], 3: [['2017-01-05', ['LATE'], 1]] };
  const { ofCompany, ownerOf } = usage(names, DATES);
  assert.deepEqual(ofCompany.get('1')[9], ['OLD']);        // on the day of the first form with the new name
  assert.deepEqual(ofCompany.get('1')[11], ['NEW']);
  assert.equal(ownerOf('OLD', 20), '1');                   // three forms against one slip
  assert.equal(ofCompany.get('3')[20], null);              // a later company isn't known yet
});

test('prices go on after a change of ticker, at the same level', () => {
  const s = (c) => Object.fromEntries(['o', 'h', 'l', 'c'].map(k => [k, Float64Array.from(c)])), old = s([10, 11, 12, 11, 10, 11, NaN, NaN]), next = s([20, 22, 24, 22, 20, 22, 24, 26]), other = s([5, 6, 5, 6, 5, 9, 9, 9]);
  assert.equal(carryOn(old, other), false);
  assert.equal(carryOn(old, next), true);
  assert.deepEqual([...old.c.slice(5)], [11, 12, 13]);
});

test('results count from the first close after their acceptance, and a second notice within 30 days is left out', () => {
  const days = usCalendar(), on = (t) => days[reactionOf(days, Date.parse(t))].date;
  assert.equal(on('2024-10-30T20:03:43Z'), '2024-10-31');  // Sprouts, 16:03 in New York: bought on 1 November at the earliest
  assert.equal(on('2024-10-30T19:59:00Z'), '2024-10-30');
  assert.equal(on('2024-01-31T20:59:00Z'), '2024-01-31');  // winter time
  assert.equal(on('2024-01-31T21:00:00Z'), '2024-02-01');
  assert.deepEqual(spaced([0, 10, 45, 80].map(d => d * 864e5)).map(t => t / 864e5), [0, 45, 80]);
});

test('two people must choose to buy, and it counts from the next session', () => {
  const form = (filed, owners, dollars = 50_000, price = Math.random(), more = {}) => ({ filed, from: filed, owners, dollars, prices: [[filed, price]], role: true, plan: false, ...more });
  const at = (...forms) => clusters(forms, DATES);
  assert.deepEqual(at(form('2016-01-05', ['a']), form('2016-01-08', ['b'])), [8]);                                   // the 9th, not the 8th
  assert.deepEqual(at(form('2016-01-05', ['a']), form('2016-01-08', ['a'])), []);
  assert.deepEqual(at(form('2016-01-05', ['a', 'b']), form('2016-01-08', ['b'])), []);                              // joint filers are one
  assert.deepEqual(at(form('2016-01-05', ['a']), form('2016-01-20', ['b'])), []);                                   // too far apart
  assert.deepEqual(at(form('2016-01-05', ['a']), form('2016-01-08', ['b'], 9000)), []);
  assert.deepEqual(at(form('2016-01-05', ['a']), form('2016-01-08', ['b'], 50_000, 1, { plan: true })), []);
  assert.deepEqual(at(form('2016-01-08', ['a'], 50_000, 7), form('2016-01-08', ['b'], 50_000, 7)), []);             // an allotment
  assert.deepEqual(at(form('2016-01-08', ['a'], 50_000, 7), form('2016-01-08', ['b'], 50_000, 8), form('2016-01-09', ['c'], 50_000, 7, { prices: [['2016-01-08', 7]], from: '2016-01-08' })), [8]);  // a later form can't undo it
  assert.equal(buyers([form('2016-01-08', ['a'], 15_000), form('2016-01-08', ['a'], 15_000)]), 1);
  assert.equal(ownChoice([form('2016-01-08', ['a'], 1, 7), form('2016-01-08', ['a'], 1, 7)]).length, 2);
});
