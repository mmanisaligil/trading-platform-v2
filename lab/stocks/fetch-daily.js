// ══════════════════════════════════════════════════════════════════
// LAB · US STOCK HISTORY          node lab/stocks/fetch-daily.js
//
//   data/equity/ext/<T>.bin      SPY and QQQ, 5-minute bars with extended hours
//   data/equity/daily/<T>.bin    daily bars of every US stock Alpaca lists, and of every other ticker that
//                                find-tickers.js found (companies that were bought or went bankrupt)
//   data/equity/dollars/<T>.bin  Float64 [t, close × volume], split-adjusted only, which is the true dollar volume
//   data/equity/all-assets.json  their names and status
//
// Rows are Float64 [t, o, h, l, c, v]. Everything is requested up to 2024-12-31
// only, so the sealed period never reaches the disk. Daily prices are adjusted
// for splits and dividends: only their ratios may be used. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, fetchBars, DATA_HOST, TRADING_HOST } from '../../tools/lib/alpaca.js';

const START = Date.UTC(2016, 0, 1), END = Date.UTC(2025, 0, 1) - 1000;
const save = (file, rows) => fs.writeFileSync(file, Buffer.from(Float64Array.from(rows.flat()).buffer));

fs.mkdirSync('data/equity/ext', { recursive: true });
fs.mkdirSync('data/equity/daily', { recursive: true });
fs.mkdirSync('data/equity/dollars', { recursive: true });
for (const t of ['SPY', 'QQQ']) {
  if (fs.existsSync(`data/equity/ext/${t}.bin`)) continue;
  const rows = await fetchBars({ symbol: t, timeframe: '5Min', startMs: START, endMs: END });
  save(`data/equity/ext/${t}.bin`, rows.map(r => r.slice(0, 6)));
  console.log(t, rows.length, 'bars with extended hours');
}

if (!fs.existsSync('data/equity/all-assets.json')) {
  const rows = [];
  for (const status of ['active', 'inactive']) rows.push(...await getJSON(`${TRADING_HOST}/v2/assets?status=${status}&asset_class=us_equity`));
  fs.writeFileSync('data/equity/all-assets.json', JSON.stringify(rows.map(a => ({ symbol: a.symbol, name: a.name, exchange: a.exchange, status: a.status }))));
}
const assets = JSON.parse(fs.readFileSync('data/equity/all-assets.json', 'utf8'));
// Plain tickers on the listed exchanges: no over-the-counter names, units, warrants or preferred shares. A and B classes stay.
const symbols = [...new Set(assets.filter(a => a.exchange !== 'OTC' && /^[A-Z]{1,5}(\.[AB])?$/.test(a.symbol)).map(a => a.symbol))].sort();
const more = fs.existsSync('data/equity/tickers.json') ? JSON.parse(fs.readFileSync('data/equity/tickers.json', 'utf8')) : [];
for (const t of more) if (t.dollars > 3e6 && !symbols.includes(t.sym)) symbols.push(t.sym);
const SIZE = 150;
async function fetchAll(symbols, dir, adjustment, shape) {
 const todo = symbols.filter(s => !fs.existsSync(`${dir}/${s}.bin`));
 console.log(dir, symbols.length, 'tickers,', todo.length, 'to fetch');
 for (let i = 0; i < todo.length; i += SIZE) {
  const group = todo.slice(i, i + SIZE), rows = new Map(group.map(s => [s, []]));
  let token = null;
  do {
    const q = new URLSearchParams({ symbols: group.join(','), timeframe: '1Day', start: new Date(START).toISOString(), end: new Date(END).toISOString(), limit: '10000', feed: 'sip', adjustment, sort: 'asc' });
    if (token) q.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
    for (const [s, bars] of Object.entries(j.bars ?? {})) for (const b of bars) rows.get(s).push(shape(b));
    token = j.next_page_token;
  } while (token);
  for (const [s, r] of rows) save(`${dir}/${s}.bin`, r);
  if ((i / SIZE) % 5 === 0) console.log(i + group.length, 'of', todo.length);
 }
}
await fetchAll(symbols, 'data/equity/daily', 'all', b => [Date.parse(b.t), b.o, b.h, b.l, b.c, b.v]);
// Dividend-adjusted prices would put later dividends into earlier rankings, so dollar volume comes from its own request,
// for every stock that ever averaged more than $5 million a day over a quarter (the thousandth stock trades several times that).
const busy = symbols.filter(s => {
  const b = fs.readFileSync(`data/equity/daily/${s}.bin`), a = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), n = a.length / 6;
  let sum = 0;
  for (let i = 0; i < n; i++) { sum += a[i * 6 + 4] * a[i * 6 + 5]; if (i >= 60) sum -= a[(i - 60) * 6 + 4] * a[(i - 60) * 6 + 5]; if (i >= 59 && sum / 60 > 5e6) return true; }
  return false;
});
await fetchAll(busy, 'data/equity/dollars', 'split', b => [Date.parse(b.t), b.c * b.v]);
console.log('finished');
