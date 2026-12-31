// Round 24, direction 3: how often and how deep do things that must be worth the same come apart on Binance's spot market? Hourly bars from data.binance.vision, up to 2026-08.
// Counted: hours whose low lies d or more under the middle closing price of the 24 hours before, that is where a resting buy order would have been reached. No gain is computed from 2023 on.
import fs from 'node:fs';
import { FILES, get, pool, unzip } from '../../../lab/crypto/archive.js';

const DIR = 'data/vision/same-1h', HOUR = 36e5, pairs = 'WBTCBTC BETHETH WBETHETH BNSOLSOL BTCBBTC RENBTCBTC USDCUSDT TUSDUSDT FDUSDUSDT PAXUSDT USDPUSDT DAIUSDT BUSDUSDT USDEUSDT USD1USDT RLUSDUSDT XUSDUSDT USTUSDT FRAXUSDT USDCBUSD TUSDBUSD USDPBUSD FDUSDUSDC'.split(' ');
fs.mkdirSync(DIR, { recursive: true });
const months = []; for (let y = 2018; y <= 2026; y++) for (let m = 1; m <= 12; m++) if (y < 2026 || m <= 8) months.push(`${y}-${String(m).padStart(2, '0')}`);
await pool(pairs.filter(s => !fs.existsSync(`${DIR}/${s}.json`)), 3, async (s) => {
  const rows = [];
  for (const m of months) { const b = await get(`${FILES}data/spot/monthly/klines/${s}/1h/${s}-1h-${m}.zip`); if (b) for (const l of unzip(b).split('\n')) if (/^\d/.test(l)) { const f = l.split(','), t = Number(f[0]); rows.push([t > 1e14 ? t / 1000 : t, +f[1], +f[2], +f[3], +f[4], +f[7]]); } }
  fs.writeFileSync(`${DIR}/${s}.json`, JSON.stringify(rows));
});
const depth = [0.003, 0.005, 0.01, 0.02, 0.05], days = Object.fromEntries(depth.map(d => [d, new Map()]));
for (const s of pairs) {
  const a = JSON.parse(fs.readFileSync(`${DIR}/${s}.json`, 'utf8')); if (a.length < 100) { console.log(s, 'too short'); continue; }
  const hit = Object.fromEntries(depth.map(d => [d, new Set()]));
  for (let i = 24; i < a.length; i++) {
    const c = a.slice(i - 24, i).map(r => r[4]).sort((x, y) => x - y)[12], low = a[i][3] / c - 1, day = new Date(a[i][0]).toISOString().slice(0, 10);
    for (const d of depth) if (low <= -d) { hit[d].add(day); (days[d].get(day) ?? days[d].set(day, new Set()).get(day)).add(s); }
  }
  const vol = a.map(r => r[5]).sort((x, y) => x - y)[a.length >> 1];
  console.log(s.padEnd(10), new Date(a[0][0]).toISOString().slice(0, 7), 'to', new Date(a.at(-1)[0]).toISOString().slice(0, 7), '| middle hour trades', Math.round(vol), 'of the quote coin | days with a low', depth.map(d => `${100 * d}%: ${hit[d].size}`).join('  '));
}
for (const d of depth) { const y = {}; let last = '', groups = 0; for (const k of [...days[d].keys()].sort()) { y[k.slice(0, 4)] = (y[k.slice(0, 4)] ?? 0) + 1; if (Date.parse(k) - Date.parse(last || '2000-01-01') > 2 * 24 * HOUR) groups++; last = k; } console.log(`any pair ${100 * d}% under: ${days[d].size} days, ${groups} separate episodes, by year`, JSON.stringify(y)); }
