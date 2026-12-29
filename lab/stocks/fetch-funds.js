// ══════════════════════════════════════════════════════════════════
// LAB · FUNDS, MINUTE BY MINUTE            node lab/stocks/fetch-funds.js SPY,QQQ,…
//
//   data/equity/funds/<SYM>.bin    Float32, one block per session from 2016-01-01 to the
//     sealed date (lab/macro/sessions.js): 390 minutes × [open, high, low, close, volume,
//     average price]. NaN when nothing traded or the session was shorter.
//
// Regular hours only, all exchanges, adjusted for splits but not for dividends.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { DATA_HOST, getJSON } from '../../tools/lib/alpaca.js';
import { SEALED } from '../core/sealed.js';
import { usCalendar } from '../macro/sessions.js';

const DIR = 'data/equity/funds', MINUTES = 390, FIELDS = 6, START = Date.UTC(2016, 0, 1);
const days = usCalendar().filter(d => d.open >= START && d.close <= SEALED.stocks);
fs.mkdirSync(DIR, { recursive: true });
for (const sym of (process.argv[2] ?? 'SPY,QQQ').split(',')) {
  if (fs.existsSync(`${DIR}/${sym}.bin`)) continue;
  const out = new Float32Array(days.length * MINUTES * FIELDS).fill(NaN);
  let token = null, d = 0, pages = 0, kept = 0;
  do {
    const q = new URLSearchParams({ timeframe: '1Min', start: new Date(START).toISOString(), end: new Date(SEALED.stocks - 1).toISOString(), limit: '10000', feed: 'sip', adjustment: 'split', sort: 'asc' });
    if (token) q.set('page_token', token);
    const j = await getJSON(`${DATA_HOST}/v2/stocks/${sym}/bars?${q}`);
    for (const b of j.bars ?? []) {
      const t = Date.parse(b.t);
      while (d < days.length && t >= days[d].close) d++;
      if (d === days.length) break;
      if (t < days[d].open) continue;
      out.set([b.o, b.h, b.l, b.c, b.v, b.vw], (d * MINUTES + (t - days[d].open) / 60_000) * FIELDS);
      kept++;
    }
    token = j.next_page_token;
    if (++pages % 50 === 0) console.log(sym, pages, 'pages, at', days[Math.min(d, days.length - 1)].date);
  } while (token && d < days.length);
  fs.writeFileSync(`${DIR}/${sym}.bin`, Buffer.from(out.buffer));
  console.log(sym, 'done,', kept, 'minutes in', days.length, 'sessions');
}
