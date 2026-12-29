// ══════════════════════════════════════════════════════════════════
// LAB · US STOCK HISTORY          node lab/stocks/fetch-daily.js
//
//   data/equity/ext/<T>.bin      SPY and QQQ, 5-minute bars with extended hours
//   data/equity/daily/<T>.bin    daily bars of every US stock Alpaca knows, delisted ones included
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
// Plain tickers on the listed exchanges: no over-the-counter names, units, warrants or preferred shares.
const symbols = [...new Set(assets.filter(a => a.exchange !== 'OTC' && /^[A-Z]{1,5}$/.test(a.symbol)).map(a => a.symbol))].sort();
const todo = symbols.filter(s => !fs.existsSync(`data/equity/daily/${s}.bin`));
console.log(symbols.length, 'tickers,', todo.length, 'to fetch');
const SIZE = 150;
for (let i = 0; i < todo.length; i += SIZE) {
  const group = todo.slice(i, i + SIZE), rows = new Map(group.map(s => [s, []]));
  let token = null;
  do {
    const q = new URLSearchParams({ symbols: group.join(','), timeframe: '1Day', start: new Date(START).toISOString(), end: new Date(END).toISOString(), limit: '10000', feed: 'sip', adjustment: 'all', sort: 'asc' });
    if (token) q.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
    for (const [s, bars] of Object.entries(j.bars ?? {})) for (const b of bars) rows.get(s).push([Date.parse(b.t), b.o, b.h, b.l, b.c, b.v]);
    token = j.next_page_token;
  } while (token);
  for (const [s, r] of rows) save(`data/equity/daily/${s}.bin`, r);
  if ((i / SIZE) % 5 === 0) console.log(i + group.length, 'of', todo.length);
}
console.log('finished');
