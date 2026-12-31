// ══════════════════════════════════════════════════════════════════
// ORACLE · COMPARISON FILES
//
// Node is the reference for the Rust code (docs/RUST-TAURI-PLAN.md, section 5). Each script here runs
// existing JavaScript and saves its answers in a file that the Rust tests read. A saved answer is never
// adjusted to make a test pass.
// ══════════════════════════════════════════════════════════════════

import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';

/** Math.log, Math.exp and powers can change in the last digit with Node's version, so there is one reference. */
export const NODE = 'v22.14.0';
if (process.version !== NODE) throw new Error(`the comparison files come from Node ${NODE}, this is ${process.version}`);

export const say = (text) => process.stdout.write(`${text}\n`);
export const hash = (data) => crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);

/** The JavaScript a comparison file was made from, so that a later change to it is noticed (rust/checks/tests/oracle.rs). */
export const sources = (files, text = today) => Object.fromEntries(files.map(f => [f, hash(text(f))]));
export const today = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const view = new DataView(new ArrayBuffer(8));
export const fromBits = (high, low) => { view.setUint32(0, high); view.setUint32(4, low); return view.getFloat64(0); };
/** A number as 16 hex digits. Every NaN counts as the same one. */
export const bits = (x) => {
  if (Number.isNaN(x)) return '7ff8000000000000';
  view.setFloat64(0, x);
  return view.getBigUint64(0).toString(16).padStart(16, '0');
};

/** Hash of a list of answers: numbers by their bits, texts by their lines. */
export function hashAnswers(answers) {
  if (typeof answers[0] === 'string') return hash(answers.join('\n'));
  const buf = Buffer.alloc(answers.length * 8);
  answers.forEach((x, i) => { if (Number.isNaN(x)) buf.writeBigUInt64LE(0x7ff8000000000000n, i * 8); else buf.writeDoubleLE(x, i * 8); });
  return hash(buf);
}

/** Writes the file. With --check it compares the file with what Node says now, and changes nothing. */
export function save(url, content) {
  const text = `${JSON.stringify(content, null, 1)}\n`;
  if (!process.argv.includes('--check')) { fs.mkdirSync(new URL('.', url), { recursive: true }); fs.writeFileSync(url, text); say('saved'); return; }
  if (fs.readFileSync(url, 'utf8') !== text) throw new Error(`${url.pathname} is not what Node says now`);
  say('the saved file is what Node says now');
}
