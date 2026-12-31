// Tries everything the finished program must refuse (docs/RUST-TAURI-PLAN.md, section 7). Nothing appears on the screen.
//     node rust/app/check/refuse.mjs
// A small server on this PC counts whatever gets out. Addresses of other programs (mailto: and the like) are left
// out on purpose: if one got through, it would open on the user's screen.
import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { EXE, connect, hidden, remove, sleep, start, temp } from './page.mjs';

const FILE = 'trading-platform-check-should-not-exist.bin';
const PORT = 9361, OUT = 'http://127.0.0.1:5295';
const hits = [];
const answer = (q, r) => { hits.push(`${q.method} ${q.url}`); r.setHeader('access-control-allow-origin', '*'); r.end('<h1>outside</h1>'); };
// This PC only: listening wider could make Windows ask about the firewall on the user's screen.
const traps = ['127.0.0.1', '::1'].map(host => http.createServer(answer).listen(5295, host));
// WebRTC speaks no HTTP, so it has raw listeners of its own, over UDP and TCP.
const calls = new Set();
const udp = dgram.createSocket('udp4').on('message', () => calls.add('UDP'));
udp.bind(5296, '127.0.0.1');
const tcp = net.createServer(c => { calls.add('TCP'); c.on('error', () => {}); c.destroy(); }).listen(5296, '127.0.0.1');
const CALLS = `(async () => { for (const urls of ['stun:127.0.0.1:5296', 'turn:127.0.0.1:5296?transport=udp', 'turn:127.0.0.1:5296?transport=tcp']) { const c = new RTCPeerConnection({ iceServers: [{ urls, username: 'x', credential: 'x' }] }); c.createDataChannel('x'); await c.setLocalDescription(await c.createOffer()); } })()`;
{ // Control: an ordinary browser must reach both, or the silence of the program would prove nothing.
  const data = temp('control');
  const edge = hidden(['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '--headless=new', '--remote-debugging-port=9362', `--user-data-dir=${data}`, '--no-first-run', 'about:blank'], { desktop: `tp-control-${process.pid}`, seconds: 30 });
  const plain = await connect(9362, u => u === 'about:blank');
  await plain.run(CALLS);
  for (let i = 0; i < 40 && calls.size < 2; i++) await sleep(200);
  await plain.send('Browser.close').catch(() => {}); plain.close(); await edge.ended; remove(data);
  console.log('control: WebRTC in an ordinary browser reached the trap over', [...calls].sort().join(' and ') || 'nothing');
  if (calls.size !== 2) throw new Error('the WebRTC trap does not work');
  calls.clear();
}
const app = await start({ port: PORT });
const { page } = app;
let count = 0, problems = 0;
const check = (name, ok, detail = '') => { count++; if (!ok) problems++; console.log(ok ? 'refused' : 'PROBLEM', '|', name, detail && `| ${String(detail).slice(0, 140)}`); };
const tells = (js) => page.run(js).catch(e => `no: ${e.message}`);
try {
  await sleep(1200);
  await fetch(`${OUT}/control`);
  if (hits.length !== 1) throw new Error('the trap does not count');
  hits.length = 0;

  // Other addresses
  for (const url of [`${OUT}/fetch`, 'https://example.com/', 'https://data.alpaca.markets/v2/stocks/snapshots?symbols=NVDA', 'https://paper-api.alpaca.markets/v2/orders', 'https://api.binance.com/api/v3/time', 'https://tauri.localhost/'])
    for (const method of ['GET', 'POST']) check(`${method} ${url}`, (await tells(`fetch(${JSON.stringify(url)}, { method: '${method}' }).then(() => 'answer', () => 'no')`)) === 'no');
  check('websocket', (await tells(`new Promise(d => { try { const w = new WebSocket('ws://127.0.0.1:5295/ws'); w.onopen = () => d('open'); w.onerror = () => d('no'); } catch { d('no'); } })`)) === 'no');
  for (const [tag, attr] of [['img', 'src'], ['script', 'src'], ['link', 'href']])
    check(`<${tag}>`, (await tells(`new Promise(d => { const x = document.createElement('${tag}'); x.onload = () => d('loaded'); x.onerror = () => d('no'); x.rel = 'stylesheet'; x.${attr} = '${OUT}/${tag}'; document.body.append(x); })`)) === 'no');
  check('inline script', (await tells(`(() => { const s = document.createElement('script'); s.textContent = 'window.ran = 1'; document.body.append(s); return String(window.ran); })()`)) === 'undefined');
  check('inline handler', (await tells(`(() => { const d = document.createElement('div'); d.innerHTML = '<i onclick="window.ran = 2">x</i>'; d.firstChild.click(); return String(window.ran); })()`)) === 'undefined');
  await tells(`(() => { navigator.sendBeacon('${OUT}/beacon', 'x'); const f = document.createElement('iframe'); f.src = '${OUT}/frame'; document.body.append(f); for (const rel of ['prefetch', 'preload', 'preconnect', 'dns-prefetch', 'prerender']) { const l = document.createElement('link'); l.rel = rel; l.as = 'fetch'; l.href = '${OUT}/' + rel; document.head.append(l); } })()`);
  await tells(CALLS);
  await sleep(1800);
  check('beacon, frame, WebRTC and all kinds of preloading', hits.length === 0, hits.join(', '));

  // The browser version's addresses give the page itself, never data
  for (const at of ['/alpaca/api/v2/orders', '/alpaca/data/v2/stocks/snapshots?symbols=NVDA', '/paper/ledger.json', '/.env'])
    for (const method of ['GET', 'POST', 'DELETE']) check(`${method} ${at}`, await tells(`fetch(${JSON.stringify(at)}, { method: '${method}' }).then(r => r.text()).then(t => t === '' || t.startsWith('<!DOCTYPE html>'), () => true)`) === true);

  // Commands that don't exist, and Tauri's own
  for (const name of ['orders', 'positions', 'account', 'place_order', 'read_keys', 'plugin:window|close', 'plugin:window|set_title', 'plugin:event|listen', 'plugin:event|emit', 'plugin:webview|create_webview_window', 'plugin:webview|internal_toggle_devtools', 'plugin:path|resolve_directory', 'plugin:app|version', 'plugin:resources|close', 'plugin:shell|open', 'plugin:shell|execute', 'plugin:fs|read_text_file', 'plugin:http|fetch', 'plugin:opener|open_url']) {
    const said = await page.ask(name, { path: '.env', url: OUT, label: 'x', options: { url: OUT }, event: 'x' });
    check(`command ${name}`, said.startsWith('no:'), said);
  }
  for (const method of ['GET', 'POST', 'PUT', 'DELETE'])
    check(`${method} straight to the command channel`, !String(await tells(`fetch('http://ipc.localhost/paper_ledger', { method: '${method}', ${method === 'GET' ? '' : "body: '{}',"} headers: { 'content-type': 'application/json' } }).then(r => String(r.status), () => 'no')`)).startsWith('2'));

  // Values
  const T = { start: '2026-12-29T14:30:00.000Z', end: '2026-12-29T15:00:00.000Z' };
  for (const [name, args] of [
    ['calendar', { start: '../orders', end: '2026-12-30' }], ['calendar', { start: '2026-12-01&x=1', end: '2026-12-30' }], ['calendar', { start: '2026-12-30', end: '2026-12-01' }], ['calendar', {}],
    ['snapshots', { symbols: ['../../v2/orders'] }], ['snapshots', { symbols: [`${OUT}/x`] }], ['snapshots', { symbols: ['NVDA&feed=sip'] }], ['snapshots', { symbols: [] }], ['snapshots', { symbols: 'NVDA' }],
    ['bars', { symbols: ['SPY'], start: '2026-12-29', end: 'now', pageToken: null }], ['bars', { symbols: ['SPY'], ...T, pageToken: 'a&b=c' }],
    ['trading_days', { start: '../orders', end: '2026-12-30' }], ['trading_days', { start: '2026-12-30', end: '2026-12-01' }], ['trading_days', {}],
    ['stock_watch', { ticker: '../../v2/orders' }], ['stock_watch', { ticker: 'NVDA,SPY' }], ['stock_watch', { ticker: 'NVDA&feed=sip' }], ['stock_watch', { ticker: 'ZZZZ' }], ['stock_watch', { ticker: ['NVDA'] }], ['stock_watch', {}],
    ['ticket_contract', { symbol: 'BTCUSDT' }], ['ticket_contract', { symbol: `${OUT}/x` }], ['ticket_contract', { symbol: null }],
    ['last_price', { symbol: 'BTCUSDT' }], ['last_price', { symbol: 'NVDAUSDT&x=1' }], ['last_price', { symbol: '../../v1/order' }], ['last_price', {}],
    ['stock_recon', { days: 'all', tape: null }], ['stock_recon', { days: [{ date: '2026-12-30' }], tape: null }], ['stock_recon', { days: null, tape: { NVDA: { last: '1' } } }],
    ['ticket_levels', { question: { side: 'BUY', entry: 1 } }], ['ticket_levels', {}],
    ['ticket_plan', { question: { side: 'LONG' } }], ['ticket_plan', { question: { side: 'LONG', open: -1, contract: {}, now: 0 } }], ['ticket_plan', { question: null }],
  ]) { const said = await page.ask(name, args); check(`${name} ${JSON.stringify(args)}`, said.startsWith('no:') && !/https?:|alpaca\.markets/.test(said), said); }
  check('an address or path beside a good question is ignored', (await page.ask('paper_ledger', { url: OUT, method: 'POST', path: '../.env' })).startsWith('yes {"'));

  // Leaving, and new windows
  const windows = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter(t => t.type === 'page').length;
  const link = (href, extra = '') => `const a = document.createElement('a'); a.href = ${JSON.stringify(href)}; ${extra} document.body.append(a); a.click(); a.remove();`;
  for (const [name, js] of [
    ['another address', `location.href = '${OUT}/leave'`], ['another site', `location.assign('https://example.com/')`], ['this PC by name', `location.href = 'http://localhost:5295/name'`], ['a made-up host', `location.href = 'http://trap.localhost:5295/sub'`],
    ['a file', `location.href = 'file:///C:/Windows/win.ini'`], ['data:', `location.href = 'data:text/html,x'`], ['blob:', `location.href = URL.createObjectURL(new Blob(['x'], { type: 'text/html' }))`],
    ['the command channel', `location.href = 'http://ipc.localhost/orders'`], ['the panel with a query', `location.href = '/?x=1'`], ['a link', link(`${OUT}/link`)],
    ['a link in a new window', link(`${OUT}/blank`, `a.target = '_blank';`)], ['window.open', `window.open('${OUT}/open')`], ['window.open of the panel', `window.open('/')`], ['window.open of nothing', `window.open('about:blank')`],
    ['a form', `const f = document.createElement('form'); f.method = 'POST'; f.action = '${OUT}/form'; document.body.append(f); f.submit();`], ['a download', link('data:application/octet-stream,x', `a.download = '${FILE}';`)],
  ]) {
    await tells(`(() => { ${js} })(); 0`);
    await sleep(350);
    const at = await page.run('location.href'), n = await windows();
    check(`leaving: ${name}`, at.startsWith('http://tauri.localhost/#') || at === 'http://tauri.localhost/', n === 1 ? '' : `${n} windows`);
    if (n !== 1) problems++;
  }
  check('the download left no file', !fs.existsSync(path.join(os.homedir(), 'Downloads', FILE)));
  check('WebRTC over UDP and TCP', calls.size === 0, [...calls].join(' and '));
  check('nothing reached the trap', hits.length === 0, hits.join(', '));

  const second = hidden([EXE], { desktop: app.desktop, seconds: 20 });
  check('a second copy leaves at once', await Promise.race([second.ended, sleep(6000).then(() => 'still running')]) === 0, second.out());
  second.child.kill();
  await page.open('#/paper', 600);
  if (!(await page.text()).includes('PAPER BOOK')) { problems++; console.log('PROBLEM | the panel no longer works'); }
} finally { await app.stop(); for (const t of traps) t.close(); udp.close(); tcp.close(); }
console.log(`${count} tried, ${problems} problems. The program wrote: ${JSON.stringify(app.out())}`);
process.exit(problems ? 1 : 0);
