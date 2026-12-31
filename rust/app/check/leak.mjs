// Gives the finished program dummy keys and looks for them everywhere the page, a message, a log or a file could
// show them. Nothing appears on the screen.
//     node rust/app/check/leak.mjs
import fs from 'node:fs';
import path from 'node:path';
import { remove, sleep, start } from './page.mjs';

const KEYS = ['DUMMYIDq7Zk41', 'DUMMYSECRETx9Rw83'], CONTROL = 'CONTROLm3Vt55';   // the control proves that the search works
const app = await start({ port: 9371, env: { ALPACA_KEY_ID: KEYS[0], ALPACA_SECRET_KEY: KEYS[1] } });
const { page } = app;
const found = new Set();
/** Searches for the keys, also as base64 and as UTF-16. Returns whether the control is in there. */
function look(where, data) {
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(String(data));
  const has = (s) => [s, Buffer.from(s).toString('base64').slice(0, 14)].some(f => bytes.includes(Buffer.from(f)) || bytes.includes(Buffer.from(f, 'utf16le')));
  if (KEYS.some(has)) found.add(where);
  return has(CONTROL);
}
let refused = 0;
await page.run(`window.control = '${CONTROL}'; localStorage.setItem('control', '${CONTROL}'); 0`);
for (const hash of ['#/', '#/stocks', '#/stockrecon', '#/stockwatch/NVDA', '#/ticket/NVDAUSDT', '#/paper']) {
  await page.open(hash, 2000);
  look(`page ${hash}`, await page.run('document.documentElement.outerHTML'));
}
for (const [name, args] of [['calendar', { start: '2026-12-01', end: '2026-12-30' }], ['snapshots', { symbols: ['NVDA'] }], ['bars', { symbols: ['SPY'], start: '2026-12-29T14:30:00.000Z', end: '2026-12-29T15:00:00.000Z', pageToken: null }], ['trading_days', { start: '2026-12-01', end: '2026-12-30' }], ['stock_recon', { days: null, tape: null }], ['stock_watch', { ticker: 'NVDA' }], ['ticket_contract', { symbol: 'NVDAUSDT' }], ['last_price', { symbol: 'NVDAUSDT' }], ['paper_ledger'], ['read_keys']]) {
  const said = await page.ask(name, args);
  look(`answer ${name}`, said);
  if (said.includes('HTTP 401')) refused++;                       // Alpaca did get the dummy keys
}
for (const e of page.events) look(`event ${e.method}`, JSON.stringify(e));
let answers = 0;
for (const e of page.events.filter(e => e.method === 'Network.responseReceived' && e.params.response.url.includes('.localhost'))) {
  try { look(`answer from ${e.params.response.url}`, (await page.send('Network.getResponseBody', { requestId: e.params.requestId })).body); answers++; } catch { /* no longer kept */ }
}
const memory = [];
page.on(d => { if (d.method === 'HeapProfiler.addHeapSnapshotChunk') memory.push(d.params.chunk); });
await page.send('HeapProfiler.enable');
await page.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
const inMemory = look('page memory', memory.join(''));
await app.stop(true);
look('program output', app.out());
let files = 0, inFiles = false;
const own = path.join(process.env.LOCALAPPDATA, 'local.trading-platform.panel');
for (const folder of [app.data, own].filter(f => fs.existsSync(f))) for (const f of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue;
  try { inFiles = look(`file ${f.name}`, fs.readFileSync(path.join(f.parentPath, f.name))) || inFiles; files++; } catch { /* in use */ }
}
await sleep(300);
remove(app.data);
console.log(`searched ${page.events.length} events, ${answers} answers, ${(memory.join('').length / 1e6).toFixed(1)} MB of page memory, ${files} files. Control found in memory: ${inMemory}, in files: ${inFiles}. Alpaca refused the dummy keys ${refused} times.`);
console.log(found.size ? `LEAK: ${[...found].join(', ')}` : 'the dummy keys appear nowhere');
process.exit(found.size || !inMemory || !inFiles || refused !== 6 ? 1 : 0);
