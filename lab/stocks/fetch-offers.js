// ══════════════════════════════════════════════════════════════════
// LAB · OFFERS WITH PRIORITY FOR SMALL HOLDERS      node lab/stocks/fetch-offers.js
//
//   data/sec/offers/list.json   every offer of a company with a price series to buy its own securities (SC TO-I)
//                               from 2016 to 2024: { cik, name, tickers, filed, id, odd, files }
//   data/sec/offers/<id>.txt    the text of the offer and of its amendments, kept only when it speaks of odd lots
//
// Resumable. Requests go through sec-web.js.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { sec } from './sec-web.js';

const DIR = 'data/sec/offers', DAY = 864e5, ODD = /odd[\s-]+lots?/i;
const LEAVE_OUT = /^\s*<TYPE>(GRAPHIC|ZIP|PDF|EXCEL|XML|JSON|EX-101|EX-FILING)|<FILENAME>[^\n]*\.(jpg|gif|png|pdf|zip|xlsx?|xsd|xml)/i;

/** The readable text of a complete submission: its documents without tags, pictures left out. */
function plain(body) {
  return body.split('<DOCUMENT>').slice(1).filter(d => !LEAVE_OUT.test(d.slice(0, 600))).map(d => `${/<TYPE>([^\n<]*)/.exec(d)?.[1] ?? ''}\n${d
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&#8217;|&rsquo;|&#146;/g, '\'').replace(/&#822[01];|&[lr]dquo;|&#14[78];/g, '"').replace(/&amp;/g, '&').replace(/&#\d+;/g, ' ')
    .replace(/[ \t\r]+/g, ' ').replace(/\s*\n\s*/g, '\n')}`).join('\n=====\n');
}
const read = async (cik, id) => { const b = await sec(`https://www.sec.gov/Archives/edgar/data/${cik}/${id.replaceAll('-', '')}/${id}.txt`); return b ? plain(b.toString('latin1')) : ''; };

fs.mkdirSync(DIR, { recursive: true });
const names = JSON.parse(fs.readFileSync('data/sec/names.json', 'utf8')), have = new Set(fs.readdirSync('data/equity/daily').map(f => f.slice(0, -4)));
const file = `${DIR}/list.json`, list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [], seen = new Set(list.map(o => o.id));
let n = 0;
for (const f of fs.readdirSync('data/sec/companies')) {
  const { cik, name, rows } = JSON.parse(fs.readFileSync(`data/sec/companies/${f}`, 'utf8')), mine = names[cik] ?? [];
  const offers = rows.filter(r => r.form === 'SC TO-I' && r.filed >= '2016-01-01');
  for (const [k, o] of offers.entries()) {
    const tickers = (mine.filter(x => x[0] <= o.filed).at(-1) ?? mine[0])?.[1] ?? [];
    if (seen.has(o.id) || !tickers.some(t => have.has(t))) continue;
    const text = await read(cik, o.id), odd = ODD.test(text), files = [[o.id, o.filed]], until = offers[k + 1]?.filed ?? '9999';
    if (odd) {
      const parts = [`##### ${o.id} ${o.filed}\n${text}`];
      for (const a of rows.filter(r => r.form === 'SC TO-I/A' && r.filed >= o.filed && r.filed < until && Date.parse(r.filed) - Date.parse(o.filed) < 200 * DAY)) {
        parts.push(`##### ${a.id} ${a.filed}\n${await read(cik, a.id)}`);
        files.push([a.id, a.filed]);
      }
      fs.writeFileSync(`${DIR}/${o.id}.txt`, parts.join('\n\n'));
    }
    list.push({ cik, name, tickers, filed: o.filed, id: o.id, odd, files });
    fs.writeFileSync(file, JSON.stringify(list));
    if (++n % 25 === 0) console.log(n, 'offers read,', list.filter(x => x.odd).length, 'speak of odd lots');
  }
}
console.log('finished;', list.length, 'offers,', list.filter(x => x.odd).length, 'speak of odd lots');
