// What a round trip really costs on a venue without trading fees (Variational Omni, quotes for $1,000 from its documented public page, no key) against Binance (best bid and ask).
//   node docs/research/2026-12-31-lab/venue-spreads.mjs sample <minutes>   one sample every five minutes into data/venues/spreads.jsonl
//   node docs/research/2026-12-31-lab/venue-spreads.mjs report
// These minutes lie in the sealed months. The file is for costs only: when sampling is over, `strip` removes prices and the direction of every move.
//   node docs/research/2026-12-31-lab/venue-spreads.mjs strip
import fs from 'node:fs';
import { NOT_COINS } from '../../../lab/crypto/not-coins.js';
const FILE = 'data/venues/spreads.jsonl', OMNI = 'https://omni-client-api.prod.ap-northeast-1.variational.io/metadata/v2/stats', BIN = 'https://fapi.binance.com/fapi/v1/';
const json = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
const mid = (v) => [...v].sort((a, b) => a - b)[v.length >> 1], at = (v, q) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(q * v.length))];

async function sample(before) {
  const [omni, book, day] = await Promise.all([json(OMNI), json(BIN + 'ticker/bookTicker'), json(BIN + 'ticker/24hr')]), b = new Map(book.map(x => [x.symbol, x])), d = new Map(day.map(x => [x.symbol, x])), rows = [], now = Date.now();
  if (!sample.shown) { sample.shown = true; console.log('one listing as sent:', JSON.stringify(omni.listings.find(x => x.ticker?.startsWith('DOGE')) ?? omni.listings[0]).slice(0, 900)); }
  for (const x of omni.listings) {
    if (x.contract_type && x.contract_type !== 'perpetual') continue;
    const s = `${x.ticker.replace(/-PERP$/, '')}USDT`, q = b.get(s), v = d.get(s), k = x.quotes?.size_1k, big = x.quotes?.size_100k; if (!q || !v || !k) continue;
    const bid = +k.bid, ask = +k.ask, m = (+q.bidPrice + +q.askPrice) / 2; if (!(bid > 0 && ask > 0 && m > 0) || Math.abs((bid + ask) / 2 / m - 1) > 0.2) continue;       // another coin of the same name
    rows.push({ s, vol: +v.quoteVolume, day: +v.priceChangePercent / 100, m, five: before?.get(s) ? m / before.get(s) - 1 : null, omni: 1e4 * (ask - bid) / ((ask + bid) / 2), omni100k: big ? 1e4 * (big.ask - big.bid) / ((+big.ask + +big.bid) / 2) : null, binance: 1e4 * (q.askPrice - q.bidPrice) / m, off: 1e4 * ((bid + ask) / 2 / m - 1), age: x.quotes.updated_at ? (now - Date.parse(x.quotes.updated_at)) / 1000 : null });
  }
  fs.mkdirSync('data/venues', { recursive: true }); fs.appendFileSync(FILE, JSON.stringify({ t: now, rows }) + '\n');
  console.log(new Date(now).toISOString().slice(11, 16), rows.length, 'coins, middle round trip on Omni', mid(rows.map(r => r.omni)).toFixed(1), 'bp');
  return new Map(rows.map(r => [r.s, r.m]));
}

if (process.argv[2] === 'sample') {
  const end = Date.now() + Number(process.argv[3]) * 6e4; let before = null, wrong = 0;
  while (true) { try { before = await sample(before); wrong = 0; } catch (e) { console.log('failed', e.message); if (++wrong >= 3) break; } if (Date.now() + 3e5 > end) break; await new Promise(r => setTimeout(r, 3e5)); }
} else if (process.argv[2] === 'strip') {
  const lines = fs.readFileSync(FILE, 'utf8').trim().split('\n').map(JSON.parse), abs = (x) => (x === null || x === undefined ? null : Math.abs(x)), kept = [];
  for (const s of lines) { const rows = s.rows.map(({ s: name, vol, day, five, omni, omni100k, binance, off, age }) => ({ s: name, vol, day: abs(day), five: abs(five), omni, omni100k, binance, off: abs(off), age })); const last = kept.at(-1); if (!last || rows.some((r, i) => r.omni !== last.rows[i]?.omni)) kept.push({ t: s.t, rows }); }
  fs.writeFileSync(FILE, kept.map(x => JSON.stringify(x)).join('\n') + '\n'); console.log(lines.length, 'samples,', kept.length, 'kept (repeats of the same quotes dropped), no price and no direction left');
} else {
  const all = fs.readFileSync(FILE, 'utf8').trim().split('\n').map(JSON.parse), rows = all.flatMap(x => x.rows).filter(r => !NOT_COINS.has(r.s));                       // stocks, metals and oil are left out
  console.log(all.length, 'samples from', new Date(all[0].t).toISOString().slice(0, 16), 'to', new Date(all.at(-1).t).toISOString().slice(0, 16));
  const line = (n, r) => r.length && console.log(n.padEnd(58), `${String(r.length).padStart(6)} quotes of ${String(new Set(r.map(x => x.s)).size).padStart(3)} coins | Omni middle ${mid(r.map(x => x.omni)).toFixed(1).padStart(5)}, average ${(r.reduce((a, x) => a + x.omni, 0) / r.length).toFixed(1).padStart(5)}, 90% below ${at(r.map(x => x.omni), 0.9).toFixed(1).padStart(5)} | 8 bp or less ${(100 * r.filter(x => x.omni <= 8).length / r.length).toFixed(0).padStart(3)}% | Binance spread ${mid(r.map(x => x.binance)).toFixed(1)} + 10 fee | distance from Binance ${mid(r.map(x => Math.abs(x.off))).toFixed(1)}`);
  line('all', rows);
  for (const [a, b] of [[5e8, 1e15], [1e8, 5e8], [5e7, 1e8], [1e7, 5e7], [0, 1e7]]) line(`$${a / 1e6} to ${b > 1e14 ? '' : b / 1e6} million a day on Binance`, rows.filter(r => r.vol >= a && r.vol < b));
  const busy = rows.filter(r => r.vol >= 1e7);
  for (const [n, f] of [['moved 10% or more in 24 hours', r => Math.abs(r.day) >= 0.1], ['moved 5% to 10% in 24 hours', r => Math.abs(r.day) >= 0.05 && Math.abs(r.day) < 0.1], ['moved less than 5%', r => Math.abs(r.day) < 0.05], ['moved 1% or more in five minutes', r => r.five !== null && Math.abs(r.five) >= 0.01]])
    for (const [a, b] of [[2.4e8, 1e15], [1e8, 2.4e8], [1e7, 1e8]]) line(`$${a / 1e6} to ${b > 1e14 ? '' : b / 1e6} million a day, ${n}`, rows.filter(r => r.vol >= a && r.vol < b && f(r)));
  line('$10 million or more, moved 10% or more in 24 hours', busy.filter(r => Math.abs(r.day) >= 0.1)); line('$10 million or more, moved 5% to 10% in 24 hours', busy.filter(r => Math.abs(r.day) >= 0.05 && Math.abs(r.day) < 0.1)); line('$10 million or more, moved 1% or more in five minutes', busy.filter(r => r.five !== null && Math.abs(r.five) >= 0.01));
}
