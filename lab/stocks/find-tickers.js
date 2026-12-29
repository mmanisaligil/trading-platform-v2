// ══════════════════════════════════════════════════════════════════
// LAB · EVERY TICKER THAT EVER TRADED          node lab/stocks/find-tickers.js
//
//   data/equity/tickers.json     [{ sym, months, dollars }] of every ticker with a bar in 2016–2024 that
//                                is not in data/equity/daily yet,
//                                dollars = its best month's price × volume ÷ 21
//
// Alpaca's asset list leaves out hundreds of companies that were bought or went
// bankrupt (Twitter, Activision, Silicon Valley Bank), although their prices are
// still served. A list made today would therefore miss them. So every possible
// ticker is asked for: one to four letters, the five-letter ones on FINRA's
// dated lists, and the .A and .B forms of what was found.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';

const L = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], longer = (a) => a.flatMap(s => L.map(x => s + x)), SIZE = 400, FILE = 'data/equity/tickers.json', PART = 'data/equity/tickers.part.json';
const saved = fs.existsSync(PART) ? JSON.parse(fs.readFileSync(PART, 'utf8')) : { asked: {}, found: {} };

const have = new Set(fs.readdirSync('data/equity/daily').map(f => f.slice(0, -4)));
async function ask(label, all) {
  const groups = [], symbols = all.filter(s => !have.has(s));
  for (let i = 0; i < symbols.length; i += SIZE) groups.push(symbols.slice(i, i + SIZE));
  let next = saved.asked[label] ?? 0;
  console.log(label, groups.length, 'requests, from', next);
  while (next < groups.length) {
    await Promise.all(groups.slice(next, next + 8).map(async (g) => {
      let token = null;
      do {
        const q = new URLSearchParams({ symbols: g.join(','), timeframe: '1Month', start: '2016-01-01T00:00:00Z', end: '2024-12-31T00:00:00Z', limit: '10000', feed: 'sip', adjustment: 'raw', sort: 'asc' });
        if (token) q.set('page_token', token);
        const j = await getJSON(`${DATA_HOST}/v2/stocks/bars?${q}`);
        for (const [s, bars] of Object.entries(j.bars ?? {})) { const f = saved.found[s] ??= { months: 0, dollars: 0 }; for (const b of bars) { f.months++; f.dollars = Math.max(f.dollars, Math.round(b.c * b.v / 21)); } }
        token = j.next_page_token;
      } while (token);
    }));
    next += 8;
    saved.asked[label] = next;
    fs.writeFileSync(PART, JSON.stringify(saved));
    if (next % 40 === 0) console.log(label, next, 'of', groups.length, '·', Object.keys(saved.found).length, 'found');
  }
}

const three = longer(longer(L));
await ask('one to three letters', [...L, ...longer(L), ...three]);
await ask('four letters', longer(three));
const base = [...have, ...Object.keys(saved.found)].filter(s => /^[A-Z]{1,4}$/.test(s)).sort();
await ask('share classes', base.flatMap(s => [`${s}.A`, `${s}.B`]));
// Five letters: those in FINRA's daily files (from August 2018, one a quarter) and the liquid ones that had gone by then.
const five = new Set(['LMCA', 'LMCK', 'LVNTA', 'LVNTB', 'QVCA', 'QVCB', 'STRZA', 'LBTYA', 'LBTYB', 'LBTYK', 'CMCSA', 'CMCSK', 'GOOGL', 'DISCA', 'DISCK', 'LILAK', 'LSXMK', 'LSXMA', 'LMCAD', 'NWSLA', 'TFCFA']);
for (let y = 2018; y <= 2024; y++) for (const m of ['02', '05', '08', '11']) for (const d of ['01', '02', '03', '04', '05']) {
  const res = await fetch(`https://cdn.finra.org/equity/regsho/daily/CNMSshvol${y}${m}${d}.txt`);
  if (!res.ok) continue;
  for (const l of (await res.text()).split(/\r?\n/)) { const t = l.split('|')[1]; if (/^[A-Z]{5}$/.test(t ?? '')) five.add(t); }
  break;
}
await ask('five letters', [...five].sort());
fs.writeFileSync(FILE, JSON.stringify(Object.entries(saved.found).map(([sym, x]) => ({ sym, ...x })).sort((a, b) => (a.sym < b.sym ? -1 : 1))));
console.log('finished,', Object.keys(saved.found).length, 'tickers');
