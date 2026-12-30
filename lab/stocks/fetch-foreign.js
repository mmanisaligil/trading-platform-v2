// ══════════════════════════════════════════════════════════════════
// STOCKS · TEN-YEAR GOVERNMENT BOND YIELDS OUTSIDE THE US      (node-only)
//
//   node lab/stocks/fetch-foreign.js     → data/yields/<name>.json  [[date, percent]] ascending, nothing from 2025 on
//
// All open, no account: Sveriges Riksbank (SWEA interface, at most five calls a minute), Japan's Ministry of Finance, Deutsche Bundesbank, Norges Bank.
// For private research; each bank asks to be named as the source.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';

const TO = '2024-12-31', RIKSBANK = { SE: 'SEGVB10YC', DE: 'DEGVB10Y', GB: 'GBGVB10Y', FR: 'FRGVB10Y', NL: 'NLGVB10Y', JP: 'JPGVB10Y', NO: 'NOGVB10Y', FI: 'FIGVB10Y', US: 'USGVB10Y' };
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.text(); };
const save = (name, rows) => { const x = rows.filter(([d, v]) => d <= TO && Number.isFinite(v)).sort((a, b) => (a[0] < b[0] ? -1 : 1)); fs.writeFileSync(`data/yields/${name}.json`, JSON.stringify(x)); console.log(name, x.length, x[0]?.[0], x.at(-1)?.[0]); };

fs.mkdirSync('data/yields', { recursive: true });
for (const [name, id] of Object.entries(RIKSBANK)) {
  save(`riksbank-${name}`, JSON.parse(await get(`https://api.riksbank.se/swea/v1/Observations/${id}/1985-01-01/${TO}`)).map(r => [r.date, r.value]));
  await new Promise(f => setTimeout(f, 13_000));
}
save('mof-JP', (await get('https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/historical/jgbcme_all.csv')).split(/\r?\n/).slice(2).map(l => l.split(',')).filter(c => c.length > 10).map(c => [c[0].split('/').map((x, i) => (i ? x.padStart(2, '0') : x)).join('-'), parseFloat(c[10])]));
save('bundesbank-DE', (await get(`https://api.statistiken.bundesbank.de/rest/data/BBSIS/D.I.ZST.ZI.EUR.S1311.B.A604.R10XX.R.A.A._Z._Z.A?format=csv&endPeriod=${TO}`)).split(/\r?\n/).map(l => l.split(';')).filter(c => /^\d{4}-\d\d-\d\d$/.test(c[0])).map(c => [c[0], parseFloat(c[1].replace(',', '.'))]));
