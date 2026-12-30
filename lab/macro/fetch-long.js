// ══════════════════════════════════════════════════════════════════
// LAB · LONG FREE HISTORIES         node lab/macro/fetch-long.js
//
// Daily series that reach back decades, from three free sources without an account, into data/long/ (git-ignored).
// Rows from 2025 on are dropped before anything is written: those years are sealed.
//
//   french/<name>.json   { names, rows: [[date, …percent returns]] }   Kenneth French's data library (Dartmouth)
//   cboe/<name>.json     [[date, close]]                               Cboe's index histories
//   fred/<name>.json     [[date, value]]                               FRED: currencies, oil, foreign short rates
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadEnv } from '../../tools/lib/env.js';

loadEnv();
if (!process.env.FRED_KEY) throw new Error('FRED_KEY is not set');

const LAST = '2024-12-31', DIR = 'data/long';
const FRENCH = {
  factors: 'F-F_Research_Data_Factors_daily', momentum: 'F-F_Momentum_Factor_daily', reversal: 'F-F_ST_Reversal_Factor_daily', industries12: '12_Industry_Portfolios_daily',
  industries49: '49_Industry_Portfolios_daily', developed: 'Developed_ex_US_3_Factors_Daily', europe: 'Europe_3_Factors_Daily', japan: 'Japan_3_Factors_Daily',
  asia: 'Asia_Pacific_ex_Japan_3_Factors_Daily', america: 'North_America_3_Factors_Daily', beta: 'Portfolios_Formed_on_BETA',
};
const CBOE = ['SPX', 'PUT', 'BXM', 'BXMD', 'CNDR', 'BFLY', 'CLL', 'VIX', 'VIX3M', 'VIX9D', 'VVIX', 'SKEW', 'RUT', 'NDX', 'OVX', 'GVZ'];
const FRED = ['DEXJPUS', 'DEXUSUK', 'DEXSZUS', 'DEXCAUS', 'DEXUSAL', 'DEXUSEU', 'DEXGEUS', 'DEXSDUS', 'DEXNOUS', 'DEXUSNZ', 'DCOILWTICO', 'DCOILBRENTEU', 'DGS1', 'DGS2', 'DGS5', 'DGS7', 'DGS10', 'DGS20', 'DGS30', 'DTB3', 'DBAA', 'DAAA',
  'IR3TIB01JPM156N', 'IR3TIB01GBM156N', 'IR3TIB01CHM156N', 'IR3TIB01CAM156N', 'IR3TIB01AUM156N', 'IR3TIB01DEM156N', 'IR3TIB01SEM156N', 'IR3TIB01NOM156N', 'IR3TIB01NZM156N', 'IR3TIB01USM156N'];

async function get(url) {
  for (let i = 0; ; i++) {
    const res = await fetch(url).catch(e => ({ ok: false, status: e.message }));
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (i === 2 || [400, 403, 404].includes(res.status)) { console.log(`skipped (${res.status})`, url.split('?')[0]); return null; }
    await new Promise(r => setTimeout(r, 2000 * 2 ** i));
  }
}
const save = (kind, name, data, n, from, to) => { fs.mkdirSync(`${DIR}/${kind}`, { recursive: true }); fs.writeFileSync(`${DIR}/${kind}/${name}.json`, JSON.stringify(data)); console.log(kind.padEnd(7), name.padEnd(18), String(n).padStart(6), from, to); };
const iso = (d) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d);

/** The only file in a zip. */
function unzip(b) {
  const end = b.lastIndexOf('PK\x05\x06', undefined, 'latin1'), at = b.readUInt32LE(end + 16), size = b.readUInt32LE(at + 20), local = b.readUInt32LE(at + 42);
  const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), body = b.subarray(from, from + size);
  return (b.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(body) : body).toString('latin1');
}

/** The first table of a file: value-weighted daily returns in percent. −99.99 and −999 mean missing. */
function firstTable(text) {
  const lines = text.split(/\r?\n/).map(l => l.split(',').map(s => s.trim())), start = lines.findIndex(l => /^\d{8}$/.test(l[0]));
  if (start < 0) return null;
  const rows = [];
  for (let i = start; /^\d{8}$/.test(lines[i]?.[0]); i++) if (iso(lines[i][0]) <= LAST) rows.push([iso(lines[i][0]), ...lines[i].slice(1).filter(s => s !== '').map(Number).map(v => (v <= -99.98 ? null : v))]);
  return { names: lines[start - 1].slice(1).filter(Boolean), rows };
}

for (const [name, file] of Object.entries(FRENCH)) {
  const b = await get(`https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/${file}_CSV.zip`), t = b && firstTable(unzip(b));
  if (t) save('french', name, t, t.rows.length, t.rows[0][0], t.rows.at(-1)[0]); else if (b) console.log('no daily table in', file);
}
for (const name of CBOE) {
  const b = await get(`https://cdn.cboe.com/api/global/us_indices/daily_prices/${name}_History.csv`);
  if (!b) continue;
  const rows = b.toString().split(/\r?\n/).map(l => l.split(',')).filter(l => /^\d\d\/\d\d\/\d{4}$/.test(l[0])).map(l => { const [m, d, y] = l[0].split('/'); return [`${y}-${m}-${d}`, Number(l.at(-1))]; }).filter(r => r[0] <= LAST && r[1] > 0);
  save('cboe', name, rows, rows.length, rows[0]?.[0], rows.at(-1)?.[0]);
}
for (const id of FRED) {
  // The official interface with the project's key: FRED's terms don't want its web pages read by scripts.
  const b = await get(`https://api.stlouisfed.org/fred/series/observations?${new URLSearchParams({ series_id: id, observation_end: LAST, file_type: 'json', api_key: process.env.FRED_KEY })}`);
  if (!b) continue;
  const rows = JSON.parse(b).observations.filter(o => o.value !== '.' && o.date <= LAST).map(o => [o.date, Number(o.value)]);
  save('fred', id, rows, rows.length, rows[0]?.[0], rows.at(-1)?.[0]);
}
