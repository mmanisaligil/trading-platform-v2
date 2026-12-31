// ══════════════════════════════════════════════════════════════════
// ORACLE · MADE-UP SERVERS FOR THE DOWNLOADERS
//
// node --import ./rust/oracle/servers.mjs <a downloader>. Nothing reaches the internet: every request gets a made-up
// answer, the clock stands still and waiting takes no time. The answers hold what the real servers were seen to do:
// lines of names in some files only, Windows line ends, empty and missing fields, repeated moments, answers in pages,
// a server that is busy at first. ASKED names the file that gets every request with its answers.
// ══════════════════════════════════════════════════════════════════

import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import zlib from 'node:zlib';
import { seeded } from '../../tools/lib/significance.js';

export const NOW = Date.UTC(2026, 11, 30, 12, 0, 0, 123);
const HOUR = 36e5, DAY = 864e5, utc = (text) => Date.parse(`${text}Z`), json = (x) => ({ body: JSON.stringify(x) });
/** Prices with a few digits, and now and then one with all of them. */
const prices = (seed, size = 100) => { const g = seeded(seed); return () => { const x = g() * size; return g() < 0.05 ? x : Number(x.toFixed(4)); }; };

/** A zip with one file. As in the archive, the header before the file doesn't know its size. */
export function zip(text, { stored = false, damaged = false } = {}) {
  const raw = Buffer.from(text, 'latin1'), packed = stored ? raw : zlib.deflateRawSync(raw), name = Buffer.from('file.csv');
  const head = Buffer.alloc(30), entry = Buffer.alloc(46), end = Buffer.alloc(22), at = 30 + name.length + 4 + packed.length;
  head.write('PK\x03\x04', 'latin1'); head.writeUInt16LE(8, 6); head.writeUInt16LE(stored ? 0 : 8, 8); head.writeUInt16LE(name.length, 26); head.writeUInt16LE(4, 28);
  entry.write('PK\x01\x02', 'latin1'); entry.writeUInt16LE(stored ? 0 : 8, 10); entry.writeUInt32LE(damaged ? 1 : zlib.crc32(raw), 16);
  entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(name.length, 28);
  end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([head, name, Buffer.alloc(4), packed, entry, name, end]);
}

// ── Binance's archive ─────────────────────────────────────────────

const KLINES = 'data/futures/um/monthly/klines/', SPOT = 'data/spot/monthly/klines/', PREMIUM = 'data/futures/um/monthly/premiumIndexKlines/', FUNDING = 'data/futures/um/monthly/fundingRate/';
const NAMES = 'open_time,open,high,low,close,volume,close_time,quote_volume,count,taker_buy_volume,taker_buy_quote_volume,ignore\n';
const hours = (from, n, skip = []) => Array.from({ length: n }, (_, i) => utc(from) + i * HOUR).filter((_, i) => !skip.includes(i));
function bars(seed, times, unit = 1) {
  const p = prices(seed);
  return times.map(t => [t * unit, p(), p(), p(), p(), p(), t * unit + HOUR - 1, p() * 1000, Math.round(p() * 50), p(), p() * 500, 0]);
}
const csv = (rows, end = '\n') => rows.map(r => r.join(',') + end).join('');
const JULY = '2026-07-30T00:00:00', AUGUST = '2026-08-01T00:00:00';

/** What each contract's folder holds: file name to its content, or a status. */
const ARCHIVE = {
  [`${KLINES}BTCUSDT/1h/`]: {
    'BTCUSDT-1h-2026-07.zip': zip(NAMES + csv(bars(1, hours(JULY, 48, [10, 11, 12, 40])))),
    // It begins with the last hour of July again, under other prices, and holds one hour twice.
    'BTCUSDT-1h-2026-08.zip': zip(csv(bars(2, [utc(AUGUST) - HOUR, ...hours(AUGUST, 30, [5]), utc(AUGUST) + 29 * HOUR]), '\r\n'), { stored: true }),
    'BTCUSDT-1h-2026-08.zip.CHECKSUM': 'never asked for', 'BTCUSDT-1h-2026-09.zip': 'never asked for', 'BTCUSDT-1h-older.zip': 'never asked for',
  },
  // Most of a year is missing, which takes several requests to fill. The months aren't in order.
  [`${KLINES}1000PEPEUSDT/1h/`]: { '1000PEPEUSDT-1h-2026-08.zip': zip(csv(bars(3, hours(AUGUST, 5)))), '1000PEPEUSDT-1h-2025-12.zip': zip(csv(bars(4, hours('2025-12-01T00:00:00', 4)))) },
  [`${KLINES}LUNA2USDT/1h/`]: { 'LUNA2USDT-1h-2026-08.zip': zip(`1785542400000,1.5,,"3",4e-3,5,6,7.5E+2, 8 ,9\n1785546000000,.5,-1,+2\nx,1\n\n${csv(bars(5, hours('2026-08-01T04:00:00', 3)))}`) },
  [`${KLINES}DODOXUSDT/1h/`]: { 'DODOXUSDT-1h-2026-08.zip': zip(csv(bars(6, hours(AUGUST, 9, [4])))) },
  [`${KLINES}1000000MOGUSDT/1h/`]: { '1000000MOGUSDT-1h-2026-08.zip': zip(csv(bars(7, hours(AUGUST, 2)))) },
  [`${KLINES}TSLAUSDT/1h/`]: { 'TSLAUSDT-1h-2026-08.zip': zip(csv(bars(8, hours(AUGUST, 9, [4])))) },     // a stock: its holes stay
  [`${KLINES}NEWUSDT/1h/`]: { 'NEWUSDT-1h-2026-09.zip': 'never asked for' },
  [`${KLINES}HAVEUSDT/1h/`]: { 'HAVEUSDT-1h-2026-08.zip': 'never asked for' },
  [`${KLINES}BADUSDT/1h/`]: { 'BADUSDT-1h-2026-07.zip': zip(csv(bars(9, hours(JULY, 3)))), 'BADUSDT-1h-2026-08.zip': zip(csv(bars(9, hours(AUGUST, 3))), { damaged: true }) },
  [`${KLINES}GONEUSDT/1h/`]: { 'GONEUSDT-1h-2026-07.zip': zip(csv(bars(10, hours(JULY, 3)))), 'GONEUSDT-1h-2026-08.zip': 404 },
  [`${KLINES}BTCUSDT_260925/1h/`]: {}, [`${KLINES}ETHBUSD/1h/`]: {},
  [`${SPOT}BTCUSDT/1h/`]: { 'BTCUSDT-1h-2026-08.zip': zip(csv(bars(11, hours(AUGUST, 4), 1000))) },              // microseconds
  [`${SPOT}PEPEUSDT/1h/`]: { 'PEPEUSDT-1h-2024-12.zip': zip(csv(bars(12, hours('2024-12-31T20:00:00', 4)))), 'PEPEUSDT-1h-2025-01.zip': zip(csv(bars(13, hours('2025-01-01T00:00:00', 4), 1000))) },
  [`${SPOT}LUNAUSDT/1h/`]: { 'LUNAUSDT-1h-2026-08.zip': zip(csv(bars(14, hours(AUGUST, 4)))) },
  [`${SPOT}DODOUSDT/1h/`]: { 'DODOUSDT-1h-2026-08.zip': zip(csv(bars(15, hours(AUGUST, 4)))) },
  [`${SPOT}MOGUSDT/1h/`]: { 'MOGUSDT-1h-2026-08.zip': zip(csv(bars(16, hours(AUGUST, 4)))) },
  [`${SPOT}LTCUSDT/1h/`]: { 'LTCUSDT-1h-2026-08.zip': 'never asked for' },                                       // no futures contract
  [`${PREMIUM}BTCUSDT/1h/`]: { 'BTCUSDT-1h-2026-08.zip': zip(csv(bars(17, hours(AUGUST, 6)).map(b => b.map((x, i) => (i % 6 ? (x - 50) / 1e5 : x))))) },
  [`${FUNDING}BTCUSDT/`]: { 'BTCUSDT-fundingRate-2026-07.zip': zip('calc_time,funding_interval_hours,last_funding_rate\r\n1785456000005,8,0.00010000\r\n1785484800000,8,-0.00004321\r\n'), 'BTCUSDT-fundingRate-2026-08.zip': zip('1785542400001,4,1e-7\n1785556800000,4,0.01\n') },
};

function list(q) {
  const prefix = q.get('prefix'), marker = q.get('marker'), folder = ARCHIVE[prefix], names = Object.keys(folder ?? {});
  const page = (all, tag, size, next) => {
    const from = all.indexOf(marker) + 1, some = all.slice(from, from + size), more = from + size < all.length;
    return { body: `<?xml version="1.0" encoding="UTF-8"?>\n<ListBucketResult><Name>data.binance.vision</Name><Prefix>${prefix}</Prefix><Marker>${marker}</Marker>${more && next ? `<NextMarker>${some.at(-1)}</NextMarker>` : ''}<MaxKeys>1000</MaxKeys><Delimiter>/</Delimiter><IsTruncated>${more}</IsTruncated>${some.map(n => (tag === 'Key' ? `<Contents><Key>${n}</Key><Size>1</Size></Contents>` : `<CommonPrefixes><Prefix>${n}</Prefix></CommonPrefixes>`)).join('')}</ListBucketResult>` };
  };
  if (folder) return page(names.map(n => prefix + n), 'Key', 2, false);          // a page of files doesn't name the next one
  const folders = [...new Set(Object.keys(ARCHIVE).filter(k => k.startsWith(prefix)).map(k => `${prefix}${k.slice(prefix.length).split('/')[0]}/`))];
  return page(folders, 'Prefix', 5, true);
}

function archived(path) {
  const cut = path.lastIndexOf('/') + 1, file = ARCHIVE[path.slice(1, cut)]?.[path.slice(cut)];
  if (typeof file === 'string' || file === undefined) throw new Error(`nobody should ask for ${path}`);
  return typeof file === 'number' ? { status: file, body: '' } : { body: file };
}

/** The hours the archive lacks, with one bar on each side of what was asked for. Two hours were a real halt. */
function live(q) {
  const from = Number(q.get('startTime')), to = Number(q.get('endTime')), times = [];
  if (q.get('symbol') === 'DODOXUSDT') return { status: 400, body: '{"code":-1121,"msg":"Invalid symbol."}' };
  for (let t = from - HOUR; t <= to + HOUR; t += HOUR) if (t % (50 * HOUR) === 0 || to - from < 10 * HOUR) times.push(t);
  return json(bars(18, times.filter(t => t !== utc(JULY) + 11 * HOUR)).map(b => b.map((x, i) => (i % 6 && i !== 8 ? String(x) : x))));
}

// ── Alpaca ────────────────────────────────────────────────────────

const SESSIONS = ['2016-01-04', '2016-01-05', '2016-03-14', '2024-11-27', '2024-11-29', '2024-12-31', '2025-01-02', '2026-12-29', '2026-12-30', '2026-12-31'];
/** Tickers with daily bars: how many days, and the dollars traded on one. */
const STOCKS = { AAA: [80, 5.1e6], AAB: [80, 4.9e6], AAC: [59, 9e9], AAD: [60, 5e6 + 40], 'BRK.A': [75, 6e6], CCC: [0, 0], ZZZZZ: [90, 1e6], OLD: [70, 7e6], 'OLD.B': [70, 8e6], GONEQ: [65, 9e6] };
/** Tickers that are on no list. */
const HIDDEN = { OLD: 4e6, 'OLD.B': 9e6, TINY: 1000, Q: 2e6, LVNTA: 1e9, GONEQ: 3.5e6 };
const iso = (t) => new Date(t).toISOString().replace('.000Z', 'Z');

function alpacaBars(symbol, q) {
  const frame = q.get('timeframe'), from = Date.parse(q.get('start')), to = Date.parse(q.get('end')), split = q.get('adjustment') === 'split', out = [];
  const seed = [...symbol].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 1e6 + 1, p = prices(seed), g = seeded(seed);
  const add = (t, o = {}) => { const bar = { c: p(), h: p(), l: p(), n: Math.round(p()), o: p(), t: iso(t), v: Math.round(p() * 1e4), vw: p(), ...o }; if (t >= from && t <= to) out.push(bar); };
  if (frame === '1Month') {
    if (!HIDDEN[symbol]) return [];
    for (let m = 0; m < 5; m++) add(Date.UTC(2017, m, 1, 5), { c: (m + 1) / 7, v: Math.round(HIDDEN[symbol] * 21 * (m === 3 ? 1.75 : 1)) });
  } else if (frame === '1Day') {
    const [days, dollars] = STOCKS[symbol] ?? [0, 0];
    for (let i = 0; i < days; i++) { const c = 10 + p(); add(Date.UTC(2016, 0, 4 + i, 5), { c: split ? c : c * 0.9, v: Math.round(dollars / c / (split ? 1 : 0.9)) }); }
  } else {
    // Quiet minutes have no bar. The hours around the session have some.
    const step = frame === '1Min' ? 60_000 : 300_000;
    for (const day of SESSIONS) {
      const start = utc(`${day}T14:00:00`), end = utc(`${day}T21:20:00`);
      for (let t = start; t < end; t += step) if (g() < (step === 60_000 ? 0.2 : 0.7)) add(t, g() < 0.02 ? { v: null } : g() < 0.02 ? { vw: undefined } : {});
      if (day === '2016-01-05' && symbol === 'NVDA') add(utc('2016-01-05T20:55:00'));                           // twice, or out of order
    }
  }
  return out;
}

/** Answers in pages. A page may end in the middle of a ticker. */
function pages(q, all, size, wrap) {
  const from = Number(q.get('page_token')?.slice(1) ?? 0), more = from + size < all.length;
  return json(wrap(all.slice(from, from + size), more ? `p${from + size}` : null));
}

function alpaca(path, q) {
  if (path === '/v2/calendar') return json(SESSIONS.map(date => ({ close: date === '2024-11-29' ? '13:00' : '16:00', date, open: '09:30', session_close: '2000', session_open: '0400', settlement_date: date })));
  if (path === '/v2/assets') {
    const row = (symbol, more) => ({ id: `id of ${symbol}`, class: 'us_equity', exchange: 'NASDAQ', symbol, name: `${symbol} Inc.`, status: q.get('status'), tradable: true, ...more });
    return json(q.get('status') === 'active'
      ? [row('ZZZZZ'), row('AAA', { name: 'Société "A" <\u2028>' }), row('AAC'), row('AAB', { exchange: 'NYSE' }), row('BRK.A'), row('BRK.C'), row('AAA.U'), row('OTCQ', { exchange: 'OTC' }), row('TOOLONG'), row('aaa')]
      : [row('AAA'), row('CCC', { name: null }), row('AAD', { name: undefined })]);
  }
  if (path === '/v1/corporate-actions') {
    const year = q.get('start').slice(0, 4), split = (symbol, day, more) => ({ id: symbol, symbol, ex_date: `${year}-${day}`, process_date: `${year}-${day}`, old_rate: 10, new_rate: 1, ...more });
    if (year === '2019') return json({ corporate_actions: {}, next_page_token: null });
    const all = [split('AAA', '03-01'), split('OLD', '03-02', { old_rate: 1.5 }), split('NOPE', '12-31', { new_rate: undefined })];
    return pages(q, all, 2, (reverse_splits, next_page_token) => ({ corporate_actions: { reverse_splits }, next_page_token }));
  }
  const one = /^\/v2\/stocks\/([A-Z.]+)\/bars$/.exec(path)?.[1];
  if (one) return pages(q, alpacaBars(one, q), 150, (bars, next_page_token) => ({ bars, next_page_token, symbol: one }));
  const all = q.get('symbols').split(',').sort().flatMap(s => alpacaBars(s, q).map(b => [s, b]));
  return pages(q, all, 130, (some, next_page_token) => { const bars = {}; for (const [s, b] of some) (bars[s] ??= []).push(b); return { bars, next_page_token }; });
}

/** FINRA's lists exist from August 2018, and only for trading days. */
function shortSales(path) {
  const day = /(\d{8})\.txt$/.exec(path)[1], names = { 20180801: ['AAA', 'GONEQ', 'ZZZZZ', 'ABCD', 'ABCDEF', 'AbCDE'], 20181102: ['WXYZA'], 20241104: ['AAA'] }[day];
  if (!names) return { status: 403, body: '' };
  return { body: `Date|Symbol|ShortVolume|ShortExemptVolume|TotalVolume|Market\r\n${names.map(n => `${day}|${n}|1|0|2|B,Q,N\r\n`).join('')}${names.length}\r\n` };
}

// ── Cboe, Kenneth French, FRED ────────────────────────────────────

const future = (rows, end = '\n') => `Trade Date,Futures,Open,High,Low,Close,Settle,Change,Total Volume,EFP,Open Interest${end}${rows.map(r => r + end).join('')}`;
const CBOE = {
  '/api/global/us_indices/daily_prices/SPX_History.csv': '\ufeffDATE,SPX\r\n01/02/1975,70.23\r\n\r\n1/3/1975,70.71\r\n01/06/1975,0.000000\r\n01/07/1975,\r\n12/31/2024,5881.6299\r\n01/02/2025,5868.55\r\n',
  '/api/global/us_indices/daily_prices/VIX_History.csv': 'DATE,OPEN,HIGH,LOW,CLOSE\n01/02/1990,17.240000,17.240000,17.240000,17.240000\n1/3/1990,18,18,18,18\n12/31/2024,17.4,18,16,17.35\n01/02/2025,1,1,1,1\n',
  '/api/global/us_indices/daily_prices/PUT_History.csv': 'DATE,PUT\r\n06/30/1986,100.0000\r\n07/01/1986,0\r\n07/02/1986,-1\r\n07/03/1986,x\r\n07/07/1986,100.12345678901234\r\n',
  '/api/global/us_indices/daily_prices/SKEW_History.csv': 'nothing here yet\n',
  '/resources/futures/archive/volume-and-price/CFE_K04_VX.csv': future(['3/26/2004,K (May 04),209.90,213.40,209.90,213.40,213.10,213.10,195,0,177', '05/19/2004,K (May 04),180,185,175,0,182.5,0,10,0,0'], '\r\n'),
  '/resources/futures/archive/volume-and-price/CFE_J07_VX.csv': `CFE data is compiled for the convenience of site visitors.\n${future(['3/23/2007,J (Apr 07),130,131,129,130.5,130.7,0,1,0,1', '3/26/2007,J (Apr 07),13,13.1,12.9,13.05,13.07,0,1,0,1'])}`,
  '/resources/futures/archive/volume-and-price/CFE_F13_VX.csv': future(['12/31/2012,F (Jan 13),18,18,18,18.05,18.1,0,1,0,1', '1/2/2013,F (Jan 13),15,15,15,15,15,0,1,0,1']),
  '/data/us/futures/market_statistics/historical_data/VX/VX_2013-01-16.csv': future(['2013-01-02,F (Jan 2013),15.2,15.2,15.2,15.25,,0,1,0,1', '2013-01-16,F (Jan 2013),13.5,13.5,13.5,0,0,0,1,0,1']),
  // The Wednesday of June 2024 was a holiday: this one settled a day earlier.
  '/data/us/futures/market_statistics/historical_data/VX/VX_2024-06-18.csv': `\ufeff${future(['2024-01-02,M (Jun 2024),17.5,17.6,17.4,17.55,17.575,0,1,0,1', '2024-06-18,M (Jun 2024),12.5,12.6,12.4,12.55,12.7,0,1,0,1'])}\n\n`,
  '/data/us/futures/market_statistics/historical_data/VX/VX_2025-01-22.csv': future(['2024-12-31,F (Jan 2025),17.5,17.6,17.4,17.55,17.9,0,1,0,1', '2025-01-02,F (Jan 2025),1,1,1,1,1,0,1,0,1', '2025-01-22,F (Jan 2025),1,1,1,1,1,0,1,0,1']),
  '/data/us/futures/market_statistics/historical_data/VX/VX_2025-09-17.csv': future(['2025-01-02,U (Sep 2025),1,1,1,1,1,0,1,0,1']),
};

const FRENCH = {
  'F-F_Research_Data_Factors_daily': zip('This file was created using the 202411 CRSP database.\r\nThe Tbill return is the simple daily rate that, over the number of trading days\r\n\r\n,Mkt-RF,SMB,HML,RF\r\n19260701,    0.09,   -0.25,   -0.27,    0.01\r\n19260702,    0.45,  -99.99,   -0.06,   0.01\r\n20241231,   -0.46,    0.00,  -999,   0.017\r\n20250102,   1,1,1,1\r\n\r\n  Annual Factors\r\n,Mkt-RF\r\n19270101, 5\r\n'),
  '12_Industry_Portfolios_daily': zip('Durée\xe9 \xa0\n\n  Average Value Weighted Returns -- Daily\n,NoDur ,Durbl , Manuf,\n19260701, 0.08, -99.98,-99.97,\n19260702,1e-7,,2\n\n  Average Equal Weighted Returns -- Daily\n,NoDur ,Durbl\n19260701, 5,5\n', { stored: true }),
  Portfolios_Formed_on_BETA: zip('Monthly only\n\n,Lo 20,Qnt 2\n196307, 1.13,-0.08\n'),
  'F-F_Momentum_Factor_daily': zip(',Mom\n19261103,   0.56\n19261104'),
};

function fred(q) {
  const id = q.get('series_id'), seed = [...id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 1e6 + 1, g = seeded(seed), first = q.get('realtime_start');
  if (id === 'DEXGEUS') return { status: 400, body: '{"error_code":400,"error_message":"Bad Request.  The series does not exist."}' };
  const start = q.get('observation_start') ?? '1971-01-04', last = q.get('observation_end') ?? '2026-12-29', odd = ['.', '5', '-0.10', '1234567.8901234567', '0.0000001', '120.00'];
  const days = [Date.parse(start), Date.parse(start) + 3 * DAY, Date.UTC(2024, 11, 30), Date.UTC(2024, 11, 31), Date.UTC(2025, 0, 2), Date.UTC(2026, 11, 29)].filter(t => t >= Date.parse(start));
  const observations = [...new Set(days)].map(t => new Date(t).toISOString().slice(0, 10)).filter(d => d <= last || id === 'DGS30').flatMap((date, i) => {
    const one = (k) => ({ realtime_start: first ? new Date(Date.parse(date) + (30 + k) * DAY).toISOString().slice(0, 10) : '2026-12-30', realtime_end: '2026-12-30', date, value: g() < 0.4 ? odd[Math.floor(g() * odd.length)] : (g() * 10 - 1).toFixed(2) });
    return first && i === 0 ? [one(0), one(1), one(0)] : [one(0)];
  });
  if (!observations.some(o => o.value !== '.')) observations[0].value = '4.06';
  return json({ realtime_start: first ?? '2026-12-30', units: 'lin', count: observations.length, offset: 0, limit: 100000, observations: observations.reverse().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) });
}

// ── The switch ────────────────────────────────────────────────────

function answer(url) {
  const q = url.searchParams, path = url.pathname;
  switch (url.host) {
    case 's3-ap-northeast-1.amazonaws.com': return list(q);
    case 'data.binance.vision': return archived(path);
    case 'fapi.binance.com': return live(q);
    case 'data.alpaca.markets': case 'paper-api.alpaca.markets': return alpaca(path, q);
    case 'cdn.finra.org': return shortSales(path);
    case 'cdn-api.cboe.com': case 'cdn.cboe.com': return path in CBOE ? { body: CBOE[path] } : { status: 403, body: 'no such file' };
    case 'mba.tuck.dartmouth.edu': { const file = FRENCH[/([^/]+)_CSV\.zip$/.exec(path)[1]]; return file ? { body: file } : { status: 404, body: '' }; }
    case 'api.stlouisfed.org': return fred(q);
    default: throw new Error(`nobody should ask ${url.host}`);
  }
}

/** Servers that are busy or silent at first, by the first words of what is asked. The next try is answered. */
const TROUBLE = {
  'data.binance.vision/data/futures/um/monthly/klines/BTCUSDT/1h/BTCUSDT-1h-2026-07': [{ status: 500, body: 'busy' }, 'no connection'],
  's3-ap-northeast-1.amazonaws.com/data.binance.vision?delimiter=/&marker=&max-keys=1000&prefix=data/futures/um/monthly/klines/': ['no connection'],
  'data.alpaca.markets/v2/stocks/bars?adjustment=all': [{ status: 429, body: '{"message":"too many requests."}', reset: NOW / 1000 + 20 }, 'no connection'],
  'cdn-api.cboe.com/api/global/us_indices/daily_prices/SPX': [{ status: 502, body: '' }],
  'api.stlouisfed.org/fred/series/observations?file_type=json&observation_start=1960-01-01&series_id=DGS10': [{ status: 429, body: '' }, { status: 500, body: '' }],
};

/** A request without its key, in one spelling whatever the order of its values. */
export const spell = (url) => {
  const pairs = [...url.searchParams].filter(([k]) => k !== 'api_key').map(p => p.join('=')).sort().join('&');
  return url.host + url.pathname + (pairs && `?${pairs}`);
};

if (process.env.ASKED) {
  const asked = {}, wait = globalThis.setTimeout, RealDate = Date;
  globalThis.setTimeout = (job, _, ...rest) => wait(job, 0, ...rest);
  globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
  globalThis.fetch = async (address) => {
    const url = new URL(address);
    if (url.host === 'cdn.cboe.com' && url.pathname.startsWith('/api/')) url.host = 'cdn-api.cboe.com'; // Cboe sends it on, and fetch goes there
    const name = spell(url), before = asked[name] ??= [];
    const trouble = Object.entries(TROUBLE).find(([k]) => name.startsWith(k))?.[1][before.length];
    if (trouble === 'no connection') { before.push({ status: 0 }); throw new Error('no connection'); }
    const { status = 200, body, reset } = trouble ?? answer(url), bytes = Buffer.from(body);
    const same = before.at(-1), text = bytes.toString('utf8'), saved = Buffer.from(text).equals(bytes) ? { status, body: text } : { status, zip: bytes.toString('base64') };
    if (!same || trouble || same.status !== status || (same.body ?? same.zip) !== (saved.body ?? saved.zip)) before.push(saved);
    return new globalThis.Response(bytes, { status, headers: reset ? { 'x-ratelimit-reset': String(reset) } : {} });
  };
  process.on('exit', () => fs.writeFileSync(process.env.ASKED, JSON.stringify(asked)));
}
