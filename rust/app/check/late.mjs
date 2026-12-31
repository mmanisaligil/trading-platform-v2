// The stock hub never shows an answer that comes late, in the wrong order or about something else.
//     node rust/app/check/late.mjs
// The finished program runs on a hidden desktop. Its page asks a stand-in for the prices, whose answers this check
// holds back and lets go one by one. Plans and levels are still worked out by the program itself.
import { sleep, start } from './page.mjs';

const app = await start({ port: 9364 });
const { page } = app;
let count = 0, problems = 0;
const check = (name, ok, detail = '') => { count++; if (!ok) problems++; console.log(ok ? 'ok' : 'PROBLEM', '|', name, ok ? '' : `| ${String(detail).slice(0, 300)}`); };

/** Runs in the page. Questions named in `held` wait in `queue` until let go. */
const STAND_IN = `(() => {
  const { invoke } = window.__TAURI__.core, prices = { NVDAUSDT: 100, MUUSDT: 200, AMDUSDT: 300 };
  const contract = (symbol) => ({ symbol, base: symbol.slice(0, -4), ticker: symbol.slice(0, -4), stepSize: 0.01, minQty: 0.01, tickSize: 0.01, minNotional: 5, maintPct: 0.025, price: prices[symbol], funding: 0.0001, nextFundingAt: null, bid: 1, ask: 1 });
  const day = (price) => ({ date: '2026-12-30', open: 1798641000000, n: 78, o: [price], h: [price], l: [price], c: [price], v: [1], prevClose: price, atr: 1 });
  const fakes = {
    ticket_contract: ({ symbol }) => ({ symbol, contract: contract(symbol) }),
    last_price: ({ symbol }) => ({ symbol, price: prices[symbol] }),
    stock_watch: ({ ticker }) => ({ ticker, at: Date.now(), running: true, day: day(prices[ticker + 'USDT']), last: prices[ticker + 'USDT'], setups: [], levels: [], answer: { kind: 'plain', head: ticker + ': made up', detail: '' } }),
  };
  const t = window.test = { held: new Set(), queue: [], prices };
  t.go = (i) => { const [one] = t.queue.splice(i, 1); one.go(); };
  const core = { invoke: (name, args) => {
    const answer = () => (fakes[name] ? Promise.resolve(fakes[name](args)) : invoke(name, args));
    const value = answer();
    if (!t.held.has(name)) return value;
    return new Promise((ok, no) => t.queue.push({ name, args, go: () => (t.fail ? no(t.fail) : value.then(ok, no)), swap: (other) => ok(other) }));
  } };
  Object.defineProperty(window, '__TAURI__', { value: { core }, configurable: true, writable: true });
  return window.__TAURI__.core === core;
})()`;
const set = (field, value, event = 'input') => page.run(`(() => { const f = document.querySelector('[data-f="${field}"]'); f.value = ${JSON.stringify(String(value))}; f.dispatchEvent(new Event('${event}', { bubbles: true })); })(); 0`);
const field = (name) => page.run(`document.querySelector('[data-f="${name}"]').value`);
const out = () => page.run(`document.querySelector('[data-out]').innerText`);
const head = () => page.run(`document.querySelector('.screen').innerText.split('\\n').slice(0, 6).join(' ')`);
const held = (...names) => page.run(`test.held = new Set(${JSON.stringify(names)}); test.queue.length = 0; 0`);
const queue = () => page.run(`test.queue.map(q => q.name + ' ' + JSON.stringify(q.args.symbol ?? q.args.ticker ?? q.args.question?.entry ?? ''))`);
const go = async (i) => { await page.run(`test.go(${i}); 0`); await sleep(80); };
const waitFor = async (test) => { for (let i = 0; i < 60; i++) { if (await test()) return true; await sleep(50); } return false; };

try {
  if (!await page.run(STAND_IN)) throw new Error('the stand-in could not take its place');

  // ── the order ticket ──
  await page.open('#/ticket/NVDAUSDT', 900);
  check('a plan is shown for the first contract', (await out()).includes('NVDAUSDT') && (await out()).includes('100.00'), await out());

  await held('ticket_contract');
  await set('symbol', 'MUUSDT', 'change'); await set('symbol', 'AMDUSDT', 'change');
  check('while the next contract loads, nothing of the old one is left', !/NVDA|MU/.test(await out()) && (await field('entry')) === '', await out());
  check('both contracts were asked for', (await queue()).join() === 'ticket_contract "MUUSDT",ticket_contract "AMDUSDT"', await queue());
  await go(1); await waitFor(async () => (await out()).includes('AMDUSDT'));
  check('the contract that is selected is shown', (await out()).includes('AMDUSDT') && (await field('entry')) === '300', await out());
  await go(0); await sleep(300);
  check('the one asked for before it is dropped', (await out()).includes('AMDUSDT') && !(await out()).includes('MUUSDT') && (await field('entry')) === '300', await out());

  await held('ticket_plan');
  const before = await out();
  await set('entry', 301);
  await sleep(400);
  check('a plan for other fields is gone within half a second', before.includes('300.00') && !(await out()).includes('TYPE INTO BINANCE'), await out());
  const first = (await page.run('test.queue.length')) - 1;
  await set('entry', 302); await sleep(60);
  const all = await queue();
  check('two plans are on their way', all.includes('ticket_plan 301') && all.includes('ticket_plan 302'), all);
  await go(first); await sleep(200);
  check('the plan for the older entry is dropped', !(await out()).includes('301.00'), await out());
  await page.run(`navigator.clipboard.writeText = async (text) => { test.copied = text; }; 0`);
  await page.run(`document.querySelector('[data-act="copy"]')?.click(); 0`);
  check('nothing can be copied meanwhile', (await page.run('test.copied ?? null')) === null);
  while (await page.run('test.queue.length')) await go(0);
  await held();
  check('the newest plan appears', await waitFor(async () => (await out()).includes('302.00')), await out());
  await page.run(`document.querySelector('[data-act="copy"]').click(); 0`); await sleep(100);
  check('what is copied is what is shown', (await page.run('test.copied ?? ""')).includes('@ 302'), await page.run('test.copied ?? ""'));

  await held('ticket_plan');
  await sleep(4600);
  check('a plan that can no longer be worked out disappears', !(await out()).includes('TYPE INTO BINANCE'), await out());
  await held(); await waitFor(async () => (await out()).includes('302.00'));

  await held('ticket_levels');
  await set('entry', 300); await page.run(`document.querySelector('[data-act="fill"]').click(); 0`); await set('sl', 250);
  await go(0); await sleep(200);
  check('levels worked out before an edit do not overwrite it', (await field('sl')) === '250', await field('sl'));

  await held('last_price');
  check('the price is asked for again and again', await waitFor(async () => (await page.run('test.queue.length')) >= 1 || (await sleep(200), false)) || await (async () => { await sleep(5200); return (await page.run('test.queue.length')) >= 1; })());
  await page.run('test.prices.AMDUSDT = 333; 0'); await sleep(5200);
  const prices = await page.run('test.queue.length');
  await go(prices - 1); await sleep(1300);
  const last = () => page.run(`document.querySelector('[data-last]').textContent`);
  check('the newest price is shown', (await last()) === 'last 333.00', await last());
  await go(0); await sleep(1300);
  check('an older price that comes later is dropped', (await last()) === 'last 333.00', await last());
  await held();

  await page.run(`test.fail = { message: 'no connection to Binance', lost: true }; 0`);
  await held('ticket_contract'); await set('symbol', 'NVDAUSDT', 'change'); await go(0);
  check('a lost connection is said, and that it is tried again', (await out()).includes('no connection to Binance — retrying'), await out());
  await page.run('test.fail = null; 0'); await held();
  check('and it comes back by itself', await waitFor(async () => (await sleep(150), (await out()).includes('NVDAUSDT'))), await out());
  await page.run(`test.fail = { message: 'Binance refused the request (HTTP 403)', lost: false }; 0`);
  await held('ticket_contract'); await set('symbol', 'MUUSDT', 'change'); await go(0); await sleep(6000);
  check('after a refusal nothing more is asked', (await out()).includes('HTTP 403') && !(await out()).includes('retrying') && (await page.run('test.queue.length')) === 0, await out());
  await page.run('test.fail = null; 0'); await held();

  // ── Stock Watchdog ──
  await page.open('#/stockwatch/NVDA', 500);
  check('a session is shown', (await head()).includes('NVDA: made up'), await head());
  const choose = (ticker) => page.run(`(() => { const s = document.querySelector('[data-ticker]'); s.value = '${ticker}'; s.dispatchEvent(new Event('change', { bubbles: true })); })(); 0`);
  await held('stock_watch'); await choose('MU'); await choose('AMD');
  check('the old ticker is gone at once', !(await page.text()).includes('NVDA: made up'), await head());
  await go(1);
  check('the ticker that is selected is shown', (await head()).includes('AMD: made up'), await head());
  await go(0);
  check('the one asked for before it is dropped', (await head()).includes('AMD: made up'), await head());
  await choose('MU'); await page.run(`test.queue[0].swap({ ticker: 'NVDA', day: null, answer: null }); 0`); await sleep(150);
  check('an answer about another ticker is refused', (await head()).includes('MU: no data') && (await head()).includes('something other than MU'), await head());

  // ── Stock Recon ──
  const row = `{ ticker: 'NVDA', perp: 'NVDAUSDT', rank: 1, price: 123.45, size: null }`;
  await held('stock_recon');
  await page.open('#/stockrecon', 400);
  await page.run('test.queue.splice(0, test.queue.length - 1); 0');   // opening a screen mounts it twice here, and the first is closed
  await page.press('refresh'); await page.press('refresh');
  check('one question at a time', (await queue()).length === 1, await queue());
  await page.run(`test.queue.splice(0, 1)[0].swap({ at: Date.now() - 90000, rows: [${row}], tape: { NVDA: { last: 1 } }, perpsError: null, tapeError: null }); 0`); await sleep(150);
  check('its age is the moment it was read, not the moment it came', /1m|9\ds|2m/.test(await page.run(`document.querySelector('[data-age]').textContent`)), await page.run(`document.querySelector('[data-age]').textContent`));
  await page.press('refresh');
  check('the tape goes back with the next question', (await page.run('JSON.stringify(test.queue[0].args.tape)')) === '{"NVDA":{"last":1}}', await page.run('JSON.stringify(test.queue[0].args)'));
  await page.run(`test.fail = { message: 'made up', lost: false }; 0`); await go(0);
  check('after a failure the old rows stay, and the screen says so', (await page.text()).includes('123.45') && (await page.text()).includes('Binance not read: the perp prices'), await page.text());
  const thrown = page.events.filter(e => e.method === 'Runtime.exceptionThrown');
  check('the page threw nothing', thrown.length === 0, JSON.stringify(thrown[0]));
} finally { await app.stop(); }
console.log(`${count} checked, ${problems} problems`);
process.exit(problems ? 1 : 0);
