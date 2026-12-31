// What the finished program says when something is missing, and whether it recovers. Nothing appears on the screen.
//     node rust/app/check/fail.mjs files|network|ports
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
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
    expect('no ledger', await page.text(), 'paper/ledger.json is missing', 'LEDGER NOT READ');
    const good = fs.readFileSync(path.join(REPO, 'paper/ledger.json')), DAMAGED = 'the ledger file is damaged or was being written';
    for (const [name, data, ...parts] of [
      ['ledger cut off', good.subarray(0, 5000), DAMAGED, 'LEDGER NOT READ'], ['ledger empty', Buffer.alloc(0), DAMAGED], ['ledger of another kind', Buffer.from('{"a":1}'), 'not a paper ledger'],
      ['ledger whole: the book is back', good, 'Last bar in the ledger', 'NO VERDICT'], ['damaged while shown: old data stays and says so', good.subarray(0, 9000), `Last reload failed (${DAMAGED})`, 'NO VERDICT'],
    ]) { fs.writeFileSync(path.join(project, 'paper/ledger.json'), data); await page.press('reload'); await sleep(600); expect(name, await page.text(), ...parts); }
    fs.writeFileSync(path.join(project, 'paper/ledger.json'), good); await page.press('reload'); await sleep(600);
    expect('and whole again', (await page.text()).includes('Last reload failed') ? 'still failing' : 'recovered', 'recovered');
    // paper-v1 has ended (src/paper/book-end.js): no screen may show it as running.
    for (const [hash, says] of [['#/', 'ENDED 2026-12-31'], ['#/crypto', 'ENDED 2026-12-31 · NO VERDICT'], ['#/paper', 'ENDED 2026-12-31 · NO VERDICT']]) {
      await page.open(hash, 800);
      const text = await page.text(), old = /COLLECTING|BEHIND|npm run|PAPER SIGNAL|PAPER TEST|LIVE · READ-ONLY LEDGER/.exec(text);
      expect(`the book has ended, ${hash}`, old ? `still says ${old[0]}` : text, says);
    }
    await app.stop();
    const alone = path.join(above, 'alone.exe');
    fs.copyFileSync(EXE, alone);
    app = await start({ port: 9382, exe: alone }); ({ page } = app);
    await page.open('#/paper', 800);
    expect('program copied out of the project folder', await page.text(), 'project folder not found: keep the program inside it');
    await app.stop();
    app = await start({ port: 9383, env: { TRADING_PLATFORM_DIR: path.join(above, 'gone') } });
    expect('a setting that names no folder', await app.page.ask('paper_ledger'), "TRADING_PLATFORM_DIR doesn't name a folder");
    await app.page.open('#/stockrecon', 3500);
    expect('without a project folder there is no US tape, but Binance is still read', await app.page.text(), 'US tape not read', 'SPCXUSDT', /\$?\d+\.\d\d/);
    await app.stop();
  },

  async network() {
    // The launcher cuts the program and its WebView2 off, from before the first request.
    const cut = path.join(above, 'cut');
    fs.writeFileSync(cut, '');
    const app = await start({ port: 9384, seconds: 200, offlineWhile: cut }), { page } = app;
    // The page is told as well, as Windows does when the cable is out. Without that its requests to Binance only end when WebView2 gives up, which takes over 30 seconds.
    const offline = (on) => page.send('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await offline(true); await page.send('Page.reload'); await sleep(1500);
    // The program's requests to Alpaca take 20 seconds to give up, so each screen is read until it says so. The time is printed.
    const NET = /no connection to Alpaca|Alpaca did not answer within 20 seconds/;
    const says = async (hash, ...parts) => {
      await page.open(hash, 300);
      const from = Date.now(); let text = '';
      while (Date.now() - from < 30_000) { text = await page.text(); if (parts.every(p => p instanceof RegExp ? p.test(text) : text.includes(p))) break; await sleep(250); }
      expect(`offline, ${hash} (${Math.round((Date.now() - from) / 1000)} s)`, text, ...parts);
    };
    await says('#/', 'OFFLINE', 'CALENDAR UNAVAILABLE');
    for (const [hash, ...parts] of [['#/traderecon', 'BINANCE NOT REACHABLE'], ['#/watchdog/BTCUSDT/4h', 'SCAN FAILED'], ['#/predictive', 'BINANCE NOT REACHABLE'], ['#/stockrecon', NET], ['#/stockwatch/NVDA', NET], ['#/ticket/NVDAUSDT', 'CONTRACT NOT READ', '— retrying']]) await says(hash, ...parts);
    fs.rmSync(cut); await offline(false);
    let ticket = '';
    for (let i = 0; i < 160 && !ticket.includes('SIZE AND LIMITS'); i++) { await sleep(500); ticket = await page.text(); }
    expect('network back: the order ticket recovers without a click', ticket, 'SIZE AND LIMITS · NVDAUSDT');
    await page.open('#/', 100);
    const OPEN = /MARKET (OPEN|CLOSED)|PRE-MARKET|AFTER-HOURS/;
    let text = '';
    for (let i = 0; i < 160; i++) { text = await page.text(); if (text.includes('ONLINE') && OPEN.test(text)) break; await sleep(500); }
    expect('network back: exchange and US calendar return without a click', text, 'ONLINE', OPEN);
    await page.open('#/stockrecon', 4000);
    expect('network back: Stock Recon has its rows', `${await page.run(`document.querySelectorAll('main tbody tr').length`)} rows`, '60 rows');
    await app.stop();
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
