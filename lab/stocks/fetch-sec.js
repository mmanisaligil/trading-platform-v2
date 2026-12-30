// ══════════════════════════════════════════════════════════════════
// LAB · SEC RECORDS               node lab/stocks/fetch-sec.js
//
//   data/sec/insiders/<year>q<n>.zip   the SEC's quarterly insider-transaction files, as published
//   data/sec/tickers.json              { ticker: { cik: [first filing date, last] } } from those files: which
//                                      company stood behind a ticker, and when; dead companies included
//   data/sec/companies/<cik>.json      { cik, name, rows } with that company's results announcements
//                                      (8-K item 2.02) and its offers to buy its own shares (SC TO-I)
//
// Requests go through sec-web.js. Filings from 2025-01-01 on are cut before anything is saved. Resumable.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { filings, isoDate, openZip, symbols, table } from './sec.js';
import { sec } from './sec-web.js';

const DIR = 'data/sec', UNTIL = '2025-01-01';
const SETS = 'https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/';
const save = (file, body) => { fs.writeFileSync(`${file}.part`, body); fs.renameSync(`${file}.part`, file); };

fs.mkdirSync(`${DIR}/insiders`, { recursive: true });
fs.mkdirSync(`${DIR}/companies`, { recursive: true });

const quarters = [];
for (let y = 2016; y <= 2024; y++) for (let q = 1; q <= 4; q++) quarters.push(`${y}q${q}`);
for (const q of quarters) {
  const file = `${DIR}/insiders/${q}.zip`;
  if (fs.existsSync(file)) continue;
  const body = await sec(`${SETS}${q}_form345.zip`);
  if (!body) throw new Error(`no insider file for ${q}`);
  openZip(body)('SUBMISSION.tsv');                         // complete and readable before it is kept
  save(file, body);
  console.log(q, (body.length / 1e6).toFixed(1), 'MB');
}

const traded = new Set(fs.readdirSync('data/equity/dollars').map(f => f.slice(0, -4))), owners = {};
for (const q of quarters) {
  for (const r of table(openZip(fs.readFileSync(`${DIR}/insiders/${q}.zip`))('SUBMISSION.tsv'), ['FILING_DATE', 'ISSUERCIK', 'ISSUERTRADINGSYMBOL'])) {
    const date = isoDate(r.FILING_DATE), cik = String(Number(r.ISSUERCIK));
    if (!date || date >= UNTIL) continue;
    for (const sym of symbols(r.ISSUERTRADINGSYMBOL)) {
      if (!traded.has(sym)) continue;
      const span = (owners[sym] ??= {})[cik] ??= [date, date];
      if (date < span[0]) span[0] = date;
      if (date > span[1]) span[1] = date;
    }
  }
}
save(`${DIR}/tickers.json`, JSON.stringify(owners));
const ciks = [...new Set(Object.values(owners).flatMap(o => Object.keys(o)))].sort((a, b) => a - b);
console.log(Object.keys(owners).length, 'of', traded.size, 'tickers have a company,', ciks.length, 'companies');

const wanted = (r) => (r.form === '8-K' && r.items.split(',').includes('2.02')) || /^SC TO-I(\/A)?$/.test(r.form);
let done = 0, missing = 0;
for (const cik of ciks) {
  done++;
  const file = `${DIR}/companies/${cik}.json`;
  if (fs.existsSync(file)) continue;
  const body = await sec(`https://data.sec.gov/submissions/CIK${cik.padStart(10, '0')}.json`);
  if (!body) { missing++; continue; }
  const j = JSON.parse(body), rows = filings(j.filings.recent, wanted, UNTIL);
  for (const older of j.filings.files ?? []) {             // long histories continue in further files
    if (older.filingTo < '2016-01-01') continue;
    const more = await sec(`https://data.sec.gov/submissions/${older.name}`);
    if (!more) throw new Error(`${older.name} is missing`);
    rows.push(...filings(JSON.parse(more), wanted, UNTIL));
  }
  save(file, JSON.stringify({ cik, name: j.name, rows: rows.sort((a, b) => (a.accepted < b.accepted ? -1 : 1)) }));
  if (done % 250 === 0) console.log(done, 'of', ciks.length);
}
console.log('finished;', missing, 'companies without a list');
