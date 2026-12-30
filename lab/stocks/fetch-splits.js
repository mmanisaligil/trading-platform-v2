// ══════════════════════════════════════════════════════════════════
// LAB · REVERSE SPLITS AND THEIR FRACTIONS          node lab/stocks/fetch-splits.js
//
// Some companies round a holder's fraction up to a whole share, others pay cash. The filing says which.
//
//   data/equity/reverse-splits.json   Alpaca's list, 2016 to 2024: [{ symbol, ex_date, old_rate, new_rate }]
//   data/sec/splits.json              { "<symbol> <ex date>": { cik, filings: [{ id, form, filed, accepted, up, cash, text }] } }
//        up / cash   the filing speaks of rounding up / of cash for fractions; text holds the sentences
//
// Looks at every 8-K and 6-K from 75 days before the split to 3 days after it. Resumable. SEC requests go through sec-web.js.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { getJSON, DATA_HOST } from '../../tools/lib/alpaca.js';
import { sec } from './sec-web.js';

const DAY = 864e5, LIST = 'data/equity/reverse-splits.json', OUT = 'data/sec/splits.json';
if (!fs.existsSync(LIST)) {
  const all = [];
  for (let y = 2016; y <= 2024; y++) {
    let token = null;
    do {
      const q = new URLSearchParams({ types: 'reverse_split', start: `${y}-01-01`, end: `${y}-12-31`, limit: '1000' });
      if (token) q.set('page_token', token);
      const j = await getJSON(`${DATA_HOST}/v1/corporate-actions?${q}`);
      all.push(...(j.corporate_actions?.reverse_splits ?? []).map(({ symbol, ex_date, old_rate, new_rate }) => ({ symbol, ex_date, old_rate, new_rate })));
      token = j.next_page_token;
    } while (token);
  }
  fs.writeFileSync(LIST, JSON.stringify(all));
}
const names = JSON.parse(fs.readFileSync('data/sec/names.json', 'utf8')), have = new Set(fs.readdirSync('data/equity/daily').map(f => f.slice(0, -4))), owners = new Map();
for (const [cik, list] of Object.entries(names)) for (const [from, tickers] of list) for (const t of tickers) owners.set(t, [...(owners.get(t) ?? []), [from, cik]]);
/** Who used the ticker on that day: the last company that had started to by then, or the first that did later. */
const owner = (t, date) => { const o = [...(owners.get(t) ?? [])].sort((a, b) => (a[0] < b[0] ? -1 : 1)); return (o.filter(x => x[0] <= date).at(-1) ?? o[0])?.[1]; };

const lists = new Map();
async function filings(cik, from) {
  if (!lists.has(cik)) {
    const id = String(cik).padStart(10, '0'), read = async (n) => JSON.parse((await sec(`https://data.sec.gov/submissions/${n}`)) ?? 'null'), j = await read(`CIK${id}.json`), rows = [];
    const add = (r) => r.form.forEach((form, i) => rows.push({ id: r.accessionNumber[i], form, filed: r.filingDate[i], accepted: r.acceptanceDateTime[i], items: r.items[i] }));
    if (j) { add(j.filings.recent); for (const f of j.filings.files ?? []) if (f.filingTo >= '2015-10-01') { const more = await read(f.name); if (more) add(more); } }
    lists.clear();                                         // splits of one company follow each other below
    lists.set(cik, rows);
  }
  return lists.get(cik).filter(r => r.filed >= from);
}
const plain = (b) => b.toString('latin1').split('<DOCUMENT>').slice(1).filter(d => !/^\s*<TYPE>(GRAPHIC|ZIP|PDF|EXCEL|XML|JSON|EX-101)/i.test(d.slice(0, 300))).join(' ')
  .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&#\d+;|&#x[0-9a-f]+;|&[a-z]+;/gi, ' ').replace(/\s+/g, ' ');
const around = (text, re) => [...text.matchAll(re)].slice(0, 3).map(m => text.slice(Math.max(0, m.index - 160), m.index + 200));

const done = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const jobs = JSON.parse(fs.readFileSync(LIST, 'utf8')).filter(s => have.has(s.symbol)).map(s => ({ ...s, cik: owner(s.symbol, s.ex_date) })).filter(s => s.cik && !done[`${s.symbol} ${s.ex_date}`]).sort((a, b) => a.cik - b.cik);
console.log(jobs.length, 'splits to read');
let n = 0;
for (const s of jobs) {
  const ex = Date.parse(s.ex_date), from = new Date(ex - 75 * DAY).toISOString().slice(0, 10), to = new Date(ex + 3 * DAY).toISOString().slice(0, 10), found = [];
  const near = (await filings(s.cik, from)).filter(r => r.filed <= to && ((r.form === '8-K' && /3\.03|5\.03|5\.07|7\.01|8\.01/.test(r.items)) || r.form === '6-K')).sort((a, b) => (a.filed < b.filed ? 1 : -1)).slice(0, 8);
  for (const r of near) {
    let b = null;
    try { b = await sec(`https://www.sec.gov/Archives/edgar/data/${s.cik}/${r.id.replaceAll('-', '')}/${r.id}.txt`); } catch (e) {
      if (!/HTTP 50[234]$/.test(e.message)) throw e;       // a refusal stops the run; a file the server can't deliver is noted as unread
      found.push({ id: r.id, form: r.form, filed: r.filed, unread: true });
      continue;
    }
    const text = b ? plain(b) : '';
    if (!/reverse (stock |share )?split|share consolidation|consolidation of (its|the) (ordinary|common)/i.test(text)) continue;
    const up = around(text, /round(ed|ing)?\s+up/gi), cash = around(text, /cash (payment |amount )?(in lieu|equal to)|paid in cash|receive (a )?cash/gi);
    found.push({ id: r.id, form: r.form, filed: r.filed, accepted: r.accepted, up: up.length > 0, cash: cash.length > 0, text: [...up, ...cash.slice(0, 1)] });
  }
  done[`${s.symbol} ${s.ex_date}`] = { cik: s.cik, filings: found };
  if (++n % 50 === 0) { fs.writeFileSync(OUT, JSON.stringify(done)); console.log(n, 'of', jobs.length); }
}
fs.writeFileSync(OUT, JSON.stringify(done));
console.log('read', Object.keys(done).length);
