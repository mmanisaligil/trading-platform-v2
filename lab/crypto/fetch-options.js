// ══════════════════════════════════════════════════════════════════
// LAB · WEEKLY COIN OPTIONS         node lab/crypto/fetch-options.js [BTC|ETH]
//
// Hourly trade history of the options around the money in the last nine days before every Friday expiry, from Deribit's
// public archive (history.deribit.com, no account; its terms allow personal use and forbid passing the data on).
//
//   data/deribit/<coin>/<expiry>.json   { expiry, index, options: [{ name, strike, call, step, rows: [[t, o, h, l, c, volume]] }] }
//
// Eight contracts a week: calls at 0, 5, 10 and 15% above and puts at 0, 5, 10 and 15% below the price at the start of the
// week, each the nearest strike that was already listed. Volume is in coins; an hour without trades has volume 0.
// Nothing that expires after the sealed date is asked for. At most four requests a second.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';

const API = 'https://history.deribit.com/api/v2/public', DAY = 864e5, HOUR = 36e5, COINS = process.argv[2] ? [process.argv[2]] : ['BTC', 'ETH'];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let last = 0;
async function ask(method, params) {
  for (let i = 0; ; i++) {
    await wait(Math.max(0, last + 250 - Date.now()));
    last = Date.now();
    const res = await fetch(`${API}/${method}?${new URLSearchParams(params)}`).catch(e => ({ ok: false, status: e.message }));
    if (res.ok) return (await res.json()).result;
    if (i === 4 || res.status === 403) throw new Error(`${method}: ${res.status}`);
    await wait(2000 * 2 ** i);
  }
}
const price = (coin) => { const b = fs.readFileSync(`data/vision/1h/${coin}USDT.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), m = new Map(); for (let r = 0; r < a.length; r += 8) m.set(a[r], a[r + 1]); return m; };

for (const coin of COINS) {
  const dir = `data/deribit/${coin}`, open = price(coin), by = new Map();
  fs.mkdirSync(dir, { recursive: true });
  for (const i of await ask('get_instruments', { currency: coin, kind: 'option', expired: true, include_old: true })) {
    const d = new Date(i.expiration_timestamp);
    if (d.getUTCDay() !== 5 || d.getUTCHours() !== 8 || +d >= SEALED.crypto || i.settlement_currency !== coin) continue;
    by.set(+d, [...(by.get(+d) ?? []), i]);
  }
  let done = 0;
  for (const [expiry, list] of [...by].sort((a, b) => a[0] - b[0])) {
    const start = expiry - 7 * DAY, index = open.get(start), file = `${dir}/${new Date(expiry).toISOString().slice(0, 10)}.json`;
    if (!index || fs.existsSync(file)) continue;
    const options = [];
    for (const call of [true, false]) for (const away of [0, 0.05, 0.1, 0.15]) {
      const want = index * (call ? 1 + away : 1 - away), type = call ? 'call' : 'put';
      const pick = list.filter(i => i.option_type === type && i.creation_timestamp <= start).sort((a, b) => Math.abs(a.strike - want) - Math.abs(b.strike - want))[0];
      if (!pick || options.some(o => o.name === pick.instrument_name)) continue;
      const c = await ask('get_tradingview_chart_data', { instrument_name: pick.instrument_name, start_timestamp: start - 2 * DAY, end_timestamp: expiry - HOUR, resolution: 60 });
      options.push({ name: pick.instrument_name, strike: pick.strike, call, step: away, rows: (c.ticks ?? []).map((t, k) => [t, c.open[k], c.high[k], c.low[k], c.close[k], c.volume[k]]) });
    }
    fs.writeFileSync(file, JSON.stringify({ expiry, index, options }));
    if (++done % 50 === 0) console.log(coin, done, new Date(expiry).toISOString().slice(0, 10));
  }
  console.log(coin, 'weeks', fs.readdirSync(dir).length);
}
