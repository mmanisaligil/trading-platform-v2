// ══════════════════════════════════════════════════════════════════
// LAB · BLANK-CHECK COMPANIES AND THEIR TRUSTS       node lab/stocks/fetch-spacs.js
//
//   data/sec/spacs.json   { cik: { name, tickers, facts: { tag: [[end, value, filed]] }, filings: [[form, filed, accepted, document]] } }
//
// Every company that ever reported money held in a trust, quarter by quarter from the SEC's own tables ("frames"), so a company that
// merged since is in the list as it was then. The industry code can't be used: it changes with the merger. facts holds what was
// reported about the trust and the shares that may be handed back, with the day each figure was filed. Only filings and figures filed
// before 2025 are stored. `tickers` are guesses from the names of the company's own documents (ipoe-20201231.htm) and today's ticker.
// Resumable; requests go through sec-web.js, five a second.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { sec } from './sec-web.js';

const OUT = 'data/sec/spacs.json', SEAL = '2025-01-01';
const TRUST = ['AssetsHeldInTrustNoncurrent', 'AssetsHeldInTrust', 'AssetsHeldInTrustCurrent'];
const TAGS = [...TRUST, 'TemporaryEquityRedemptionPricePerShare', 'TemporaryEquitySharesOutstanding', 'TemporaryEquityCarryingAmountAttributableToParent', 'TemporaryEquityCarryingAmount', 'SharesOutstanding', 'CommonStockSharesOutstanding'];
const FORMS = /^(10-K|10-Q|8-K|DEFM14A|PREM14A|DEF 14A|PRE 14A|424B3|S-4|F-4|SC TO|15-12|25|25-NSE|424B4|S-1|20-F|6-K)/;
const json = async (url) => { const b = await sec(url); return b ? JSON.parse(b) : null; };

const all = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
if (!Object.keys(all).length) {
  for (let y = 2015; y <= 2024; y++) for (let q = 1; q <= 4; q++) for (const tag of TRUST) {
    const j = await json(`https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}/USD/CY${y}Q${q}I.json`);
    for (const r of j?.data ?? []) if (r.val > 5e6) all[r.cik] ??= { name: r.entityName };
  }
  fs.writeFileSync(OUT, JSON.stringify(all));
}
const todo = Object.keys(all).filter(c => !all[c].facts);
console.log(Object.keys(all).length, 'companies with a trust,', todo.length, 'to read');
let n = 0;
for (const cik of todo) {
  const id = cik.padStart(10, '0'), s = await json(`https://data.sec.gov/submissions/CIK${id}.json`), f = await json(`https://data.sec.gov/api/xbrl/companyfacts/CIK${id}.json`), filings = [], tickers = new Set(s?.tickers ?? []);
  const take = (r) => r.form.forEach((form, i) => {
    if (r.filingDate[i] >= SEAL || !FORMS.test(form)) return;
    const doc = r.primaryDocument[i] ?? '', guess = /^([a-z]{2,5})-?\d{8}/.exec(doc)?.[1] ?? /^(?:form)?\d*[a-z]*[_-]?([a-z]{2,5})-\d{8}/.exec(doc)?.[1];
    if (guess) tickers.add(guess.toUpperCase());
    filings.push([form, r.filingDate[i], r.acceptanceDateTime[i], doc]);
  });
  if (s) { take(s.filings.recent); for (const old of s.filings.files ?? []) if (old.filingFrom < SEAL) take(await json(`https://data.sec.gov/submissions/${old.name}`)); }
  const facts = {};
  for (const tag of TAGS) {
    const units = f?.facts?.['us-gaap']?.[tag]?.units ?? {}, rows = Object.values(units).flat().filter(r => r.filed < SEAL).map(r => [r.end, r.val, r.filed]);
    if (rows.length) facts[tag] = rows;
  }
  Object.assign(all[cik], { tickers: [...tickers], facts, filings: filings.sort((a, b) => (a[2] < b[2] ? -1 : 1)) });
  if (++n % 50 === 0) { fs.writeFileSync(OUT, JSON.stringify(all)); console.log(n, 'of', todo.length, all[cik].name); }
}
fs.writeFileSync(OUT, JSON.stringify(all));
console.log('finished', n);
