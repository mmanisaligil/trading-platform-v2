// ══════════════════════════════════════════════════════════════════
// LAB · THE SAME COINS ON BYBIT                       node lab/crypto/fetch-bybit.js
//
//   data/bybit/funding/<SYMBOL>.bin   Float64 [t, rate], every settled funding rate
//   data/bybit/1h/<SYMBOL>.bin        Float64 [t, open, high, low, close, dollars], hourly candles
//
// Every USDT contract that Bybit's public list (public.bybit.com/trading) and our Binance archive share by name, ended ones included.
// Names that differ only in where the multiple stands (SHIB1000USDT and 1000SHIBUSDT) are paired in BINANCE_NAME. That both are the
// same coin is checked by price in the loader, not here.
//
// Source: api.bybit.com, public market data, no account and no key; Bybit offers its history for backtesting and research and forbids
// commercial use of the interface. For private research only, never passed on. At most 20 requests a second (Bybit allows 120); stops on a refusal.
// Nothing from 2026-09-04 on is ever asked for: that is sealed. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';

const HOST = 'https://api.bybit.com/v5/market', DIR = 'data/bybit', START = Date.UTC(2020, 0, 1), END = SEALED.crypto - 1, HOUR = 36e5;
const BINANCE_NAME = { SHIB1000USDT: '1000SHIBUSDT' };
let next = 0;
async function ask(path) {
  for (let k = 0; ; k++) {
    const wait = Math.max(0, next - Date.now());
    next = Math.max(Date.now(), next) + 50;
    await new Promise(r => setTimeout(r, wait));
    let res, j;
    try { res = await fetch(`${HOST}/${path}`, { signal: AbortSignal.timeout(20_000) }); j = await res.json(); } catch (e) { if (k < 4) { await new Promise(r => setTimeout(r, 2000 * (k + 1))); continue; } throw e; }
    if (res.status === 200 && j.retCode === 0) return j.result.list ?? [];
    if (j.retCode === 10006 && k < 4) { await new Promise(r => setTimeout(r, 5000)); continue; }       // told to slow down
    if (j.retCode === 10001) return null;                  // no such contract
    throw new Error(`Bybit refused ${path}: ${res.status} ${j.retCode} ${j.retMsg}`);
  }
}
/** Every settled rate, page by page from the end; a page is newest first. */
async function funding(sym) {
  const rows = new Map();
  for (let end = END; ;) {
    const list = await ask(`funding/history?category=linear&symbol=${sym}&limit=200&endTime=${end}`);
    for (const r of list ?? []) rows.set(+r.fundingRateTimestamp, +r.fundingRate);
    const oldest = Math.min(...rows.keys());
    if (!list?.length || list.length < 200 || oldest <= START || oldest - 1 >= end) break;
    end = oldest - 1;
  }
  return [...rows].filter(([t]) => t >= START && t <= END).sort((a, b) => a[0] - b[0]);
}
/** Hourly candles in windows of 1,000 hours. A window after the end of a contract is empty, so the windows follow its funding record. */
async function candles(sym, from, to) {
  const rows = new Map();
  for (let a = Math.floor(from / HOUR) * HOUR; a <= to; a += 1000 * HOUR) {
    const list = await ask(`kline?category=linear&symbol=${sym}&interval=60&limit=1000&start=${a}&end=${Math.min(to, a + 1000 * HOUR - 1)}`);
    for (const r of list ?? []) rows.set(+r[0], [+r[0], +r[1], +r[2], +r[3], +r[4], +r[6]]);
  }
  return [...rows.values()].sort((a, b) => a[0] - b[0]);
}
const read = (kind, sym) => { const b = fs.readFileSync(`${DIR}/${kind}/${sym}.bin`); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const has = (kind, sym) => fs.existsSync(`${DIR}/${kind}/${sym}.bin`);
/** The candles cover at least nine tenths of the time in which funding was paid. */
const whole = (sym) => { if (!has('funding', sym) || !has('1h', sym)) return false; const f = read('funding', sym); return !f.length || read('1h', sym).length / 6 >= 0.9 * ((f.at(-2) - f[0]) / HOUR); };
const save = (kind, sym, rows) => fs.writeFileSync(`${DIR}/${kind}/${sym}.bin`, Buffer.from(Float64Array.from(rows.flat()).buffer));

for (const d of ['funding', '1h']) fs.mkdirSync(`${DIR}/${d}`, { recursive: true });
const page = await (await fetch('https://public.bybit.com/trading/')).text(), ours = new Set(fs.readdirSync('data/vision/1h').map(f => f.slice(0, -4)));
const symbols = [...page.matchAll(/href="([A-Z0-9]+USDT)\//g)].map(m => m[1]).filter(s => ours.has(BINANCE_NAME[s] ?? s));
const todo = symbols.filter(s => !whole(s));
console.log(symbols.length, 'contracts on both,', todo.length, 'to fetch');
let done = 0;
await Promise.all(Array.from({ length: 12 }, async () => {
  while (todo.length) {
    const s = todo.shift();
    if (!has('funding', s)) save('funding', s, await funding(s));
    const f = read('funding', s), k = f.length ? await candles(s, Math.max(START, f[0] - 48 * HOUR), Math.min(END, f.at(-2) + 12 * HOUR)) : [];
    save('1h', s, k);
    if (++done % 50 === 0) console.log(done, 'done,', todo.length, 'left', s, f.length / 2, 'rates', k.length, 'hours');
  }
}));
console.log('still short of candles:', symbols.filter(s => !whole(s)).join(' ') || 'none');
console.log('finished');
