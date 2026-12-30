import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { filings, isoDate, openZip, table, ticker } from '../lab/stocks/sec.js';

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
