// Who answers the stock hub: Rust, or JavaScript when the program is started with --stocks-in-javascript.
//     node rust/app/check/switch.mjs
// Opens the three stock screens in both positions, on live data, and looks at what the page asked for.
import { ready, sleep, start } from './page.mjs';

const OURS = ['last_price', 'stock_recon', 'stock_watch', 'ticket_contract', 'ticket_levels', 'ticket_plan', 'trading_days'], BEFORE = ['bars', 'calendar', 'snapshots'];
let problems = 0;
const check = (name, ok, detail = '') => { if (!ok) problems++; console.log(ok ? 'ok' : 'PROBLEM', '|', name, ok ? '' : `| ${String(detail).slice(0, 400)}`); };

for (const [where, flags] of [['Rust', []], ['JavaScript', ['--stocks-in-javascript']]]) {
  const app = await start({ port: 9365, flags });
  const { page } = app, asked = new Set(), fetched = new Set();
  try {
    // Commands and fetches are both requests of the page: http://ipc.localhost/<command> and Binance's address.
    const note = (e) => {
      if (e.method !== 'Network.requestWillBeSent') return;
      const { url } = e.params.request;
      if (url.startsWith('http://ipc.localhost/')) asked.add(url.slice(21)); else if (url.startsWith('https://fapi.')) fetched.add(new URL(url).pathname.replace('/fapi/v1/', ''));
    };
    page.on(note);
    await page.send('Page.reload'); await sleep(500); await ready(page);   // the first questions are asked while the page loads
    const screens = {};
    for (const [hash, wanted] of [['#/stockrecon', 'NVDA'], ['#/stockwatch/NVDA', 'LEVELS\nATR'], ['#/ticket/NVDAUSDT', 'SIZE AND LIMITS']]) {
      await page.open(hash, 1000);
      for (let i = 0; i < 40 && !(screens[hash] ?? '').includes(wanted); i++) { await sleep(250); screens[hash] = await page.text(); }
      check(`${where}: ${hash} shows data`, screens[hash].includes(wanted), screens[hash]);
    }
    await sleep(5500);                                    // the ticket asks for the last price
    const names = [...asked].filter(n => n !== 'paper_ledger').sort(), hub = [...fetched].filter(f => f !== 'time' && f !== 'ping').sort();
    if (where === 'Rust') {
      check('Rust: every question of the stock hub is one of its commands', names.join() === OURS.join(), names);
      check('Rust: the page itself reads no price', hub.length === 0, hub);
      check('Rust: the page knows no mark', (await page.run('typeof window.__STOCKS_IN_JAVASCRIPT__')) === 'undefined');
    } else {
      check('JavaScript: only the commands from before', names.join() === BEFORE.join(), names);
      check('JavaScript: the page reads the prices', hub.join() === 'exchangeInfo,premiumIndex,ticker/24hr,ticker/bookTicker,ticker/price', hub);
    }
    check(`${where}: the page threw nothing`, !page.events.some(e => e.method === 'Runtime.exceptionThrown'));
  } finally { await app.stop(); }
}
console.log(`${problems} problems`);
process.exit(problems ? 1 : 0);
