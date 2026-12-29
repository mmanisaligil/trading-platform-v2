// ══════════════════════════════════════════════════════════════════
// LAB · CBOE HISTORY              node lab/stocks/fetch-cboe.js
//
//   data/cboe/spx.json           [[date, close]] of the S&P 500 from 1975, without dividends
//   data/cboe/vix-futures.json   [{ expiry, days: [[date, settle]] }] of every monthly VIX future from 2004
//
// Cboe's public files. Everything after 2024-12-31 is dropped before it is saved.
// Futures were quoted at ten times the index until 2007-03-23; those prices are divided by ten.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';

const LAST = '2024-12-31', DIR = 'data/cboe', CODES = 'FGHJKMNQUVXZ';
const iso = (s) => (s.includes('/') ? (([m, d, y]) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`)(s.split('/')) : s);
async function text(url) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (res?.ok) return res.text();
    if (res && (res.status === 403 || res.status === 404)) return null;
    if (i === 4) throw new Error(`${url}: ${res?.status ?? 'no answer'}`);
    await new Promise(r => setTimeout(r, 1000 * 2 ** i));
  }
}
/** A VIX future settles on the Wednesday 30 days before the third Friday of the next month; a day earlier when a holiday is in the way. */
function settlement(year, month) {
  const first = new Date(Date.UTC(year, month, 1)), friday = 1 + ((5 - first.getUTCDay() + 7) % 7) + 14;
  return Date.UTC(year, month, friday) - 30 * 864e5;
}

fs.mkdirSync(DIR, { recursive: true });
const spx = (await text('https://cdn.cboe.com/api/global/us_indices/daily_prices/SPX_History.csv')).split(/\r?\n/).slice(1).filter(Boolean).map(l => l.split(',')).map(([d, c]) => [iso(d), Number(c)]).filter(r => r[0] <= LAST && r[1] > 0);
fs.writeFileSync(`${DIR}/spx.json`, JSON.stringify(spx));
const out = [], missing = [];
const months = Array.from({ length: 21 * 12 + 9 }, (_, k) => [2004 + Math.floor(k / 12), (k % 12) + 1]);
async function one([y, m]) {
  let csv = null, old = null;
  if (y >= 2013) for (const shift of [0, -1, -2]) csv ??= await text(`https://cdn.cboe.com/data/us/futures/market_statistics/historical_data/VX/VX_${new Date(settlement(y, m) + shift * 864e5).toISOString().slice(0, 10)}.csv`);
  if (y <= 2014) old = await text(`https://cdn.cboe.com/resources/futures/archive/volume-and-price/CFE_${CODES[m - 1]}${String(y).slice(2)}_VX.csv`);
  if (!csv && !old) { missing.push(`${y}-${m}`); return; }
  // the newer files of contracts that ended in 2013 begin in January 2013; the archive has the weeks before
  const lines = (s) => (s ?? '').split(/\r?\n/), first = iso(lines(csv).find(l => /^\d/.test(l))?.split(',')[0] ?? '9999'), joined = [...lines(old).filter(l => /^\d/.test(l) && iso(l.split(',')[0]) < first), ...lines(csv)];
  const days = joined.filter(l => /^\d/.test(l)).map(l => l.split(',')).map(f => { const d = iso(f[0]); return [d, Number(f[6]) / (d <= '2007-03-23' ? 10 : 1), Number(f[5]) / (d <= '2007-03-23' ? 10 : 1)]; });
  // Cboe left the settlement empty for months at a time in 2013; the last trade stands in for it
  const clean = days.map(([d, s, c]) => [d, s > 0 ? s : c]).filter(r => r[1] > 0 && r[0] <= LAST);
  if (clean.length) out.push({ expiry: iso((csv ?? old).trim().split(/\r?\n/).at(-1).split(',')[0]), days: clean });
}
for (let i = 0; i < months.length; i += 8) await Promise.all(months.slice(i, i + 8).map(one));
out.sort((a, b) => (a.expiry < b.expiry ? -1 : 1));
fs.writeFileSync(`${DIR}/vix-futures.json`, JSON.stringify(out));
console.log(spx.length, 'index days,', out.length, 'futures, missing', missing.join(' ') || 'none');
