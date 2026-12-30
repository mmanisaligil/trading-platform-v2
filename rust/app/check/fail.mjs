// What the finished program says when something is missing, and whether it recovers. Nothing appears on the screen.
//     node rust/app/check/fail.mjs files|network|ports
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { EXE, REPO, hidden, remove, sleep, start, temp } from './page.mjs';

let problems = 0;
const expect = (name, text, ...parts) => {
  const missing = parts.filter(p => !(p instanceof RegExp ? p.test(text) : text.includes(p)));
  if (missing.length) problems++;
  console.log(missing.length ? 'PROBLEM' : 'ok', '|', name, missing.length ? `| missing ${missing.join(', ')} in: ${text.slice(0, 700)}` : `| "${parts[0]}"`);
};
const above = temp('fail'), project = path.join(above, 'project');
fs.mkdirSync(path.join(project, 'paper'), { recursive: true });

const PARTS = {
  async files() {
    let app = await start({ port: 9381, env: { TRADING_PLATFORM_DIR: project } }), { page } = app;
    const KEYS = 'ALPACA_KEY_ID / ALPACA_SECRET_KEY missing from .env';
    await page.open('#/stockrecon', 2500);
    expect('no keys, Stock Recon', await page.text(), KEYS, 'SESSION UNKNOWN');
    await page.open('#/stockwatch/NVDA', 1200);
    expect('no keys, Stock Watchdog', await page.text(), KEYS);
    fs.writeFileSync(path.join(above, '.env'), 'ALPACA_KEY_ID=dummy\nALPACA_SECRET_KEY=dummy\n');
    await page.press('refresh'); await sleep(1500);
    expect('dummy keys added while it runs are used, and Alpaca refuses them', await page.text(), 'Alpaca refused the keys or the request (HTTP 401)');
    await page.open('#/paper', 600);
    expect('no ledger', await page.text(), 'no ledger yet', 'LEDGER NOT READ');
    const good = fs.readFileSync(path.join(REPO, 'paper/ledger.json')), DAMAGED = 'the ledger file is damaged or was being written';
    for (const [name, data, ...parts] of [
      ['ledger cut off', good.subarray(0, 5000), DAMAGED, 'LEDGER NOT READ'], ['ledger empty', Buffer.alloc(0), DAMAGED], ['ledger of another kind', Buffer.from('{"a":1}'), 'ledger predates the panel'],
      ['ledger whole: the book is back', good, 'Ledger holds bars to', 'COLLECTING'], ['damaged while shown: old data stays and says so', good.subarray(0, 9000), `Last reload failed (${DAMAGED})`, 'COLLECTING'],
    ]) { fs.writeFileSync(path.join(project, 'paper/ledger.json'), data); await page.press('reload'); await sleep(600); expect(name, await page.text(), ...parts); }
    fs.writeFileSync(path.join(project, 'paper/ledger.json'), good); await page.press('reload'); await sleep(600);
    expect('and whole again', (await page.text()).includes('Last reload failed') ? 'still failing' : 'recovered', 'recovered');
    await app.stop();
    const alone = path.join(above, 'alone.exe');
    fs.copyFileSync(EXE, alone);
    app = await start({ port: 9382, exe: alone }); ({ page } = app);
    await page.open('#/paper', 800);
    expect('program copied out of the project folder', await page.text(), 'project folder not found: keep the program inside it');
    await app.stop();
    app = await start({ port: 9383, env: { TRADING_PLATFORM_DIR: path.join(above, 'gone') } });
    expect('a setting that names no folder', await app.page.ask('paper_ledger'), "TRADING_PLATFORM_DIR doesn't name a folder");
    await app.stop();
  },

  async network() {
    // The program's own requests go to a proxy that isn't there yet, and the page is told that it is offline.
    const app = await start({ port: 9384, env: { HTTPS_PROXY: 'http://127.0.0.1:5297' } }), { page } = app;
    const offline = (on) => page.send('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await offline(true); await page.send('Page.reload'); await sleep(3000);
    expect('offline, landing', await page.text(), 'OFFLINE', 'CALENDAR UNAVAILABLE');
    for (const [hash, ...parts] of [['#/traderecon', 'BINANCE NOT REACHABLE'], ['#/watchdog/BTCUSDT/4h', 'SCAN FAILED'], ['#/predictive', 'BINANCE NOT REACHABLE'], ['#/stockrecon', 'no connection to Alpaca'], ['#/stockwatch/NVDA', 'no connection to Alpaca'], ['#/ticket/NVDAUSDT', 'CONTRACT NOT READ']]) { await page.open(hash, 2600); expect(`offline, ${hash}`, await page.text(), ...parts); }
    const seen = new Set();
    const proxy = net.createServer((c) => {
      c.on('error', () => c.destroy());
      c.once('data', (d) => {
        const host = /^CONNECT ([^ ]+):443/.exec(d.toString('latin1'))?.[1];
        seen.add(host ?? 'not a tunnel');
        if (!host) { c.end(); return; }
        const up = net.connect(443, host, () => { c.write('HTTP/1.1 200 OK\r\n\r\n'); c.pipe(up).pipe(c); });
        up.on('error', () => c.destroy()); c.on('close', () => up.destroy());
      });
    }).listen(5297, '127.0.0.1');
    await offline(false); await page.open('#/', 100);
    let text = '';
    for (let i = 0; i < 140; i++) { text = await page.text(); if (text.includes('ONLINE') && /MARKET (OPEN|CLOSED)|PRE-MARKET|AFTER-HOURS/.test(text)) break; await sleep(500); }
    expect('network back: exchange and US calendar return without a click', text, 'ONLINE', /MARKET (OPEN|CLOSED)|PRE-MARKET|AFTER-HOURS/);
    await page.open('#/stockrecon', 4000);
    expect('network back: Stock Recon has its rows', `${await page.run(`document.querySelectorAll('main tbody tr').length`)} rows`, '60 rows');
    expect('the proxy saw encrypted tunnels only', [...seen].sort().join(', '), 'data.alpaca.markets, paper-api.alpaca.markets');
    await app.stop(); proxy.close();
  },

  /** A normal start: no debugging port asked for, so none may be open. */
  async ports() {
    const data = temp('ports'), program = hidden([EXE], { seconds: 25, env: { WEBVIEW2_USER_DATA_FOLDER: data } });
    await sleep(6000);
    const script = `$all = Get-CimInstance Win32_Process; $ids = @(${program.child.pid}); foreach ($i in 1..6) { $ids = @($ids) + @($all | Where-Object { $ids -contains $_.ParentProcessId } | ForEach-Object { $_.ProcessId }) | Select-Object -Unique }; ($all | Where-Object { $ids -contains $_.ProcessId } | Group-Object Name | ForEach-Object { "$($_.Name) x$($_.Count)" }) -join ', '; "listening: " + @(netstat -ano -p TCP | Select-String LISTENING | Where-Object { $ids -contains [int](($_ -split '\\s+')[-1]) }).Count`;
    expect('a normal start', execFileSync('powershell', ['-NoProfile', '-Command', script], { windowsHide: true, timeout: 20_000 }).toString().trim(), 'listening: 0', 'trading-platform.exe x1', 'msedgewebview2.exe');
    program.child.kill(); await program.ended; await sleep(500); remove(data);
  },
};
const part = PARTS[process.argv[2]];
if (!part) throw new Error('say which part: files, network or ports');
try { await part(); } finally { remove(above); }
console.log(`${problems} problems`);
process.exit(problems ? 1 : 0);
