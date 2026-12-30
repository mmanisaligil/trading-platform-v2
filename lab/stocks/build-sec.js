// ══════════════════════════════════════════════════════════════════
// LAB · SEC RECORDS → EVENTS       node lab/stocks/build-sec.js
//
// Turns what fetch-sec.js saved into three small files. No price is read here.
//
//   data/sec/names.json    { cik: [[day, [tickers], filings], …] }   the ticker a company wrote on its insider forms, by day
//   data/sec/results.json  { cik: [accepted, …] }   UTC ms of each results announcement (8-K item 2.02, amendments left out)
//   data/sec/buys.json     [{ cik, filed, owners: [cik], role, from, to, dollars, prices: [[day, price]], plan }]
//                          one row per Form 4 with purchases on the open market (code P); amendments left out
//
// `role` is true when an owner is an officer or director. `plan` is true when a footnote or remark speaks of an
// offering, a private placement, a reinvestment or an automatic plan: nobody chose that moment to buy.
// Quarters are read side by side, four at a time.
// The SEC's `acceptanceDateTime` is UTC: Sprouts, 0001575515-24-000170, 20:03:43Z was 16:03:43 in New York.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { isoDate, openZip, symbols, table } from './sec.js';

const DIR = 'data/sec', UNTIL = '2025-01-01';
export const ARRANGED = /private placement|underwrit|public offering|directed share|subscription|dividend reinvest|reinvestment|rights offering|10b5-1|employee stock purchase|ESPP|automatic|conversion|backstop|in connection with the (merger|offering|closing)/i;
const save = (name, value) => { fs.writeFileSync(`${DIR}/${name}.part`, JSON.stringify(value)); fs.renameSync(`${DIR}/${name}.part`, `${DIR}/${name}`); };
const group = (rows) => { const m = new Map(); for (const r of rows) { const a = m.get(r.ACCESSION_NUMBER); if (a) a.push(r); else m.set(r.ACCESSION_NUMBER, [r]); } return m; };

function quarter(f) {
  const names = {}, buys = [];
  const read = openZip(fs.readFileSync(`${DIR}/insiders/${f}`));
  const subs = table(read('SUBMISSION.tsv'), ['ACCESSION_NUMBER', 'FILING_DATE', 'DOCUMENT_TYPE', 'ISSUERCIK', 'ISSUERTRADINGSYMBOL', 'REMARKS']);
  const trades = group(table(read('NONDERIV_TRANS.tsv'), ['ACCESSION_NUMBER', 'TRANS_DATE', 'TRANS_CODE', 'TRANS_SHARES', 'TRANS_PRICEPERSHARE', 'TRANS_ACQUIRED_DISP_CD', 'EQUITY_SWAP_INVOLVED'])
    .filter(r => r.TRANS_CODE === 'P' && r.TRANS_ACQUIRED_DISP_CD === 'A' && !['1', 'true'].includes(r.EQUITY_SWAP_INVOLVED) && Number(r.TRANS_PRICEPERSHARE) > 0 && Number(r.TRANS_SHARES) > 0));
  const owners = group(table(read('REPORTINGOWNER.tsv'), ['ACCESSION_NUMBER', 'RPTOWNERCIK', 'RPTOWNER_RELATIONSHIP']).filter(r => trades.has(r.ACCESSION_NUMBER)));
  const notes = group(table(read('FOOTNOTES.tsv'), ['ACCESSION_NUMBER', 'FOOTNOTE_TXT']).filter(r => trades.has(r.ACCESSION_NUMBER)));
  for (const s of subs) {
    const cik = String(Number(s.ISSUERCIK)), filed = isoDate(s.FILING_DATE), tickers = symbols(s.ISSUERTRADINGSYMBOL);
    if (!filed || filed >= UNTIL) continue;
    if (tickers.length) { const days = names[cik] ??= {}, k = `${filed}|${tickers.join(' ')}`; days[k] = (days[k] ?? 0) + 1; }
    const t = s.DOCUMENT_TYPE === '4' && trades.get(s.ACCESSION_NUMBER);
    if (!t) continue;
    const who = owners.get(s.ACCESSION_NUMBER) ?? [], when = t.map(r => isoDate(r.TRANS_DATE)).filter(Boolean).sort();
    buys.push({
      cik, filed, owners: [...new Set(who.map(o => o.RPTOWNERCIK))], role: who.some(o => /Officer|Director/i.test(o.RPTOWNER_RELATIONSHIP)), from: when[0] ?? null, to: when.at(-1) ?? null,
      dollars: Math.round(t.reduce((a, r) => a + Number(r.TRANS_SHARES) * Number(r.TRANS_PRICEPERSHARE), 0)), prices: t.map(r => [isoDate(r.TRANS_DATE), Number(r.TRANS_PRICEPERSHARE)]),
      plan: ARRANGED.test([s.REMARKS, ...(notes.get(s.ACCESSION_NUMBER) ?? []).map(n => n.FOOTNOTE_TXT)].join(' ')),
    });
  }
  return { names, buys };
}

async function main() {
  const files = fs.readdirSync(`${DIR}/insiders`).filter(f => f.endsWith('.zip')).sort(), parts = [];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: 'quarters' }), give = () => (next < files.length ? w.postMessage(next++) : w.terminate().then(done));
    w.on('message', ({ i, part }) => { parts[i] = part; give(); }).on('error', fail);
    give();
  })));
  const names = {}, buys = parts.flatMap(p => p.buys);
  for (const p of parts) for (const [cik, days] of Object.entries(p.names)) for (const [k, n] of Object.entries(days)) (names[cik] ??= {})[k] = (names[cik][k] ?? 0) + n;
  finish(names, buys);
}

function finish(names, buys) {
  save('names.json', Object.fromEntries(Object.entries(names).map(([cik, days]) => [cik, Object.entries(days).map(([k, n]) => { const [d, t] = k.split('|'); return [d, t.split(' '), n]; }).sort((a, b) => (a[0] < b[0] ? -1 : 1))])));
  save('buys.json', buys.sort((a, b) => (a.filed < b.filed ? -1 : a.filed > b.filed ? 1 : a.cik - b.cik)));

  const results = {};
  for (const f of fs.readdirSync(`${DIR}/companies`).filter(f => f.endsWith('.json'))) {
    const { cik, rows } = JSON.parse(fs.readFileSync(`${DIR}/companies/${f}`, 'utf8'));
    const at = [...new Set(rows.filter(r => r.form === '8-K' && r.accepted >= '2015-10').map(r => Date.parse(r.accepted)))].sort((a, b) => a - b);
    if (at.length) results[cik] = at;
  }
  save('results.json', results);
  console.log(Object.keys(names).length, 'companies with a ticker,', buys.length, 'purchase forms,', buys.filter(b => b.role && !b.plan).length, 'by officers or directors at a moment of their own choice,', Object.keys(results).length, 'companies with results,', Object.values(results).reduce((a, r) => a + r.length, 0), 'announcements');
}

if (isMainThread) await main();
else if (workerData === 'quarters') {
  const files = fs.readdirSync(`${DIR}/insiders`).filter(f => f.endsWith('.zip')).sort();
  parentPort.on('message', i => parentPort.postMessage({ i, part: quarter(files[i]) }));
}
