// ══════════════════════════════════════════════════════════════════
// TEST · live-stream liveness
//
// A green "LIVE" dot over frozen prices is the v0.8 failure (audit M-04) in
// its quietest form. Pinned: a socket that opens but never delivers is never
// reported live and is declared stale; the first message is what makes it live.
// ══════════════════════════════════════════════════════════════════

import test from 'node:test';
import assert from 'node:assert/strict';
import { openStream } from '../src/adapters/binance.js';

class FakeWS {
  static last = null;
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    FakeWS.last = this;
    queueMicrotask(() => { this.readyState = 1; this.onopen?.(); });
  }
  close() { this.readyState = 3; this.onclose?.({ code: 1000 }); }
  emit(data) { this.onmessage?.({ data: JSON.stringify(data) }); }
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

test('an open but silent socket is waiting, then stale — never live', async () => {
  const statuses = [];
  const close = openStream('wss://x', { onMessage: () => {}, onStatus: s => statuses.push(s), staleMs: 60, WebSocketImpl: FakeWS });
  await sleep(160);
  close();
  assert.deepEqual(statuses.slice(0, 2), ['connecting', 'waiting']);
  assert.ok(statuses.includes('stale'), `statuses: ${statuses}`);
  assert.ok(!statuses.includes('live'));
});

test('the first message makes it live and is delivered parsed', async () => {
  const statuses = [], got = [];
  const close = openStream('wss://x', { onMessage: m => got.push(m), onStatus: s => statuses.push(s), staleMs: 10_000, WebSocketImpl: FakeWS });
  await sleep(5);
  FakeWS.last.emit({ e: 'markPriceUpdate', p: '1' });
  close();
  assert.deepEqual(statuses, ['connecting', 'waiting', 'live']);
  assert.deepEqual(got, [{ e: 'markPriceUpdate', p: '1' }]);
});
