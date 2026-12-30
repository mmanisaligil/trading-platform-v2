// ══════════════════════════════════════════════════════════════════
// LAB · SEC RECORDS, SHARED PARTS   (pure)
//
// Reads the SEC's two free sources: the quarterly insider-transaction files (one zip of
// tab-separated tables, from Forms 3, 4 and 5) and each company's list of filings.
// Columns are found by name, and a missing one stops the read.
// ══════════════════════════════════════════════════════════════════

import zlib from 'node:zlib';

/** zip buffer → (name) → that file's text; throws when it isn't there or is damaged. */
export function openZip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), files = new Map();
  if (end < 0) throw new Error('not a complete zip');
  let at = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    const len = buf.readUInt16LE(at + 28);
    files.set(buf.toString('utf8', at + 46, at + 46 + len).split('/').pop(), { method: buf.readUInt16LE(at + 10), crc: buf.readUInt32LE(at + 16), size: buf.readUInt32LE(at + 20), start: buf.readUInt32LE(at + 42) });
    at += 46 + len + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return (name) => {
    const f = files.get(name);
    if (!f) throw new Error(`${name} is not in the zip`);
    const from = f.start + 30 + buf.readUInt16LE(f.start + 26) + buf.readUInt16LE(f.start + 28), raw = buf.subarray(from, from + f.size);
    const text = f.method === 8 ? zlib.inflateRawSync(raw) : raw;
    if (zlib.crc32(text) !== f.crc) throw new Error(`${name}: bad checksum`);
    return text.toString('utf8');
  };
}

/** Tab-separated text with a header → one object per row, holding only the columns asked for. */
export function table(text, columns) {
  const lines = text.split(/\r?\n/), head = lines[0].replace(/^\uFEFF/, '').split('\t'), at = columns.map(c => head.indexOf(c)), out = [];
  columns.forEach((c, i) => { if (at[i] < 0) throw new Error(`no column ${c}`); });
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const cells = lines[i].split('\t');
    out.push(Object.fromEntries(columns.map((c, j) => [c, cells[at[j]] ?? ''])));
  }
  return out;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** '04-JAN-2016' → '2016-01-04'; null when it isn't a date. */
export function isoDate(s) {
  const m = /^(\d{1,2})-([A-Z]{3})-(\d{4})$/i.exec(s ?? ''), k = m ? MONTHS.indexOf(m[2].toUpperCase()) : -1;
  return k < 0 ? null : `${m[3]}-${String(k + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** 'brk-b ' → 'BRK.B': the way our price files spell a ticker; null for "NONE", "N/A" and an exchange's name. */
export function ticker(s) {
  const t = String(s ?? '').toUpperCase().replace(/^.*:/, '').replace(/[()"'\s]/g, '').replace(/[-/]([AB])$/, '.$1');
  return /^[A-Z]{1,5}(\.[AB])?$/.test(t) && !['NONE', 'N.A', 'NASD', 'NYSE', 'AMEX', 'OTC', 'OTCBB', 'OTCQB', 'OTCQX'].includes(t) ? t : null;
}

/** Every ticker in the field: 'LEN, LEN.B' → both, 'Z AND ZG' → both, 'BIO BIOB' → both; a name like '3M CO' gives none. */
export function symbols(s) {
  const text = String(s ?? '').toUpperCase().trim(), pair = /^([A-Z]{1,4}) (\1[A-Z.]{1,2})$/.exec(text);
  return [...new Set((pair ? pair.slice(1) : text.split(/[,;&]| AND /)).map(ticker).filter(Boolean))];
}

/** The columns-of-arrays block of a company's filing list → rows of the wanted kinds, filed before `until` ('YYYY-MM-DD'). */
export function filings(block, wanted, until) {
  const out = [];
  for (let i = 0; i < block.accessionNumber.length; i++) {
    const row = { id: block.accessionNumber[i], form: block.form[i], filed: block.filingDate[i], accepted: block.acceptanceDateTime[i], items: block.items[i] ?? '', doc: block.primaryDocument[i] ?? '' };
    if (row.filed < until && wanted(row)) out.push(row);
  }
  return out;
}
