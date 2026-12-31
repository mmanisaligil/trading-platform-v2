// Starts the finished program for a check and drives its page through WebView2's debugging port.
// The program runs on a desktop nobody sees, and only ever through hidden.py: a test must never show a window,
// take the focus or flash in the taskbar. The port is asked for here, by WebView2's own environment variable. A
// normal start opens none.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HERE = import.meta.dirname;
export const REPO = path.resolve(HERE, '../../..');
export const EXE = path.join(REPO, 'rust/target/release/trading-platform.exe');
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export const temp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `tp-${name}-`));
export const remove = (folder) => { try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* still closing */ } };

/** Any program, out of sight. It ends when the returned process is killed, or after `seconds`. */
export function hidden(command, { env = {}, desktop, seconds = 90, offlineWhile } = {}) {
  const args = [path.join(HERE, 'hidden.py'), ...(desktop ? ['--desktop', desktop] : []), '--seconds', String(seconds), ...(offlineWhile ? ['--offline-while', offlineWhile] : []), ...command];
  const child = spawn('python', args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const out = [];
  child.stdout.on('data', d => out.push(d));
  child.stderr.on('data', d => out.push(d));
  const ended = new Promise(r => child.on('exit', r));
  return { child, ended, out: () => Buffer.concat(out).toString('utf8') };
}

export async function connect(port, match, tries = 100) {
  for (let i = 0; i < tries; i++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = pages.find(p => p.type === 'page' && match(p.url));
      if (page) return await drive(page.webSocketDebuggerUrl);
    } catch { /* not up yet */ }
    await sleep(150);
  }
  throw new Error('no page to connect to');
}

async function drive(url) {
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const waiting = new Map(), events = [], listeners = [];
  let id = 0;
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (!d.id) { events.push(d); for (const l of listeners) l(d); return; }
    const w = waiting.get(d.id);
    waiting.delete(d.id);
    if (d.error) w.no(new Error(d.error.message)); else w.ok(d.result);
  };
  const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  for (const part of ['Runtime', 'Page', 'Log', 'Network']) await send(`${part}.enable`);
  return {
    send, run, events, on: (f) => listeners.push(f), close: () => ws.close(),
    open: async (hash, ms) => { await run(`location.hash = '#/-'; location.hash = ${JSON.stringify(hash)}; 0`); await sleep(ms); },
    press: (act) => run(`document.querySelector('[data-act="${act}"]').click(); 0`),
    text: () => run(`document.querySelector('#app').innerText`),
    /** What a command answers, as text that starts with 'yes' or 'no'. */
    ask: (command, args = {}) => run(`window.__TAURI__.core.invoke(${JSON.stringify(command)}, ${JSON.stringify(args)}).then(x => 'yes ' + JSON.stringify(x), e => 'no: ' + (e.message ?? e))`),
    shot: async (file) => fs.writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
  };
}

/** Waits until the panel has drawn its navigation: a page can be found before it has loaded. */
export async function ready(page) {
  for (let i = 0; i < 100; i++) {
    if (await page.run(`document.querySelectorAll('nav button').length > 1`).catch(() => false)) return;
    await sleep(100);
  }
  throw new Error('the panel did not load');
}

/** The program with a fresh browser folder, so that nothing carries over between checks. `flags` are its own options, `args` the browser's. */
export async function start({ port, env = {}, flags = [], args = '', exe = EXE, seconds, offlineWhile }) {
  const data = temp('webview'), desktop = `tp-check-${process.pid}-${port}`;
  if (await fetch(`http://127.0.0.1:${port}/json`).then(() => true, () => false)) throw new Error(`port ${port} already belongs to another program`);
  const program = hidden([exe, ...flags], { desktop, seconds, offlineWhile, env: {
    WEBVIEW2_USER_DATA_FOLDER: data, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} ${args}`, ...env,
  } });
  const stop = async (keep = false) => { page?.close(); program.child.kill(); await program.ended; await sleep(500); if (!keep) remove(data); if (program.out().includes('STOPPED')) throw new Error(program.out()); };
  let page;
  try {
    page = await connect(port, (url) => url.startsWith('http://tauri.localhost/'));
    await ready(page);
  } catch (e) { await stop(); throw new Error(`${e.message}. ${program.out()}`); }
  return { page, data, desktop, out: program.out, ended: program.ended, stop };
}
