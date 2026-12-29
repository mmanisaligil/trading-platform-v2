// ══════════════════════════════════════════════════════════════════
// LAB · MACRO DATA FETCH          node lab/macro/fetch.js
//
// Free daily series and release dates from FRED, stored raw in data/macro/
// (git-ignored, regenerable). Needs FRED_KEY (see .env.example). The Fed's
// meeting dates are in ./fomc.js, taken from federalreserve.gov.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { loadEnv } from '../../tools/lib/env.js';

const SERIES = ['DGS2', 'DGS10', 'DGS3MO', 'DTB3', 'DFII10', 'T10YIE', 'DTWEXBGS', 'NASDAQCOM', 'VIXCLS', 'BAA10Y'];
const RELEASES = { cpi: 'CPIAUCNS', jobs: 'PAYEMS' };         // a release day is the day a month's figure first appeared
const DIR = 'data/macro';

async function fred(path, params) {
  const q = new URLSearchParams({ ...params, api_key: process.env.FRED_KEY, file_type: 'json' });
  for (let i = 0; ; i++) {
    const res = await fetch(`https://api.stlouisfed.org/fred/${path}?${q}`);
    if (res.ok) return res.json();
    if (i === 4 || res.status === 400) throw new Error(`FRED ${path} ${params.series_id}: HTTP ${res.status}`);
    await new Promise(r => setTimeout(r, 1500 * 2 ** i));
  }
}

loadEnv();
if (!process.env.FRED_KEY) throw new Error('FRED_KEY is not set');
fs.mkdirSync(DIR, { recursive: true });
for (const id of SERIES) {
  const { observations } = await fred('series/observations', { series_id: id, observation_start: '1960-01-01' });
  const rows = observations.filter(o => o.value !== '.').map(o => [o.date, Number(o.value)]);
  fs.writeFileSync(`${DIR}/${id}.json`, JSON.stringify(rows));
  console.log(id, rows.length, rows[0][0], rows.at(-1)[0]);
}
for (const [name, id] of Object.entries(RELEASES)) {
  const { observations } = await fred('series/observations', { series_id: id, output_type: 4, realtime_start: '1776-07-04', realtime_end: '9999-12-31', observation_start: '1995-01-01' });
  const dates = [...new Set(observations.map(o => o.realtime_start))].sort();
  fs.writeFileSync(`${DIR}/release-${name}.json`, JSON.stringify(dates));
  console.log(name, dates.length, dates[0], dates.at(-1));
}
// First published value and the day it appeared, for the figures that decide a bet. One year a call: FRED limits how
// many publication days a call may span. [date, value, published]
const today = new Date().toISOString().slice(0, 10);
for (const id of ['DGS2', 'DGS10', 'DTWEXBGS']) {
  const rows = [];
  for (let y = id === 'DTWEXBGS' ? 2019 : 2015; y <= 2026; y++) {        // the dollar index has no publication record before 2019
    const { observations } = await fred('series/observations', { series_id: id, output_type: 4, realtime_start: `${y}-01-01`, realtime_end: [`${y + 1}-03-31`, today].sort()[0], observation_start: `${y}-01-01`, observation_end: `${y}-12-31` });
    rows.push(...observations.filter(o => o.value !== '.').map(o => [o.date, Number(o.value), o.realtime_start]));
  }
  fs.writeFileSync(`${DIR}/first-${id}.json`, JSON.stringify(rows));
  console.log('first published', id, rows.length, rows[0]?.join(' '));
}
