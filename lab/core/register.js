// ══════════════════════════════════════════════════════════════════
// LAB · TEST LIST   (node-only)
//
// lab/tests.jsonl holds every test ever tried, one JSON line per event, and is
// only ever appended to. A test is locked (its rule files are hashed) before it
// runs. A result is refused when a rule file changed afterwards, or when the
// second period is opened for a theory that failed the first.
//
//   { event: 'lock',    id, round, title, files, hash, at }
//   { event: 'find' | 'confirm', id, hash, pass, result, at }
//   { event: 'void',    id, text, at }        withdrawn before any result; still counted
//   { event: 'note',    id, text, at }        e.g. a fault found later
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export class TestList {
  constructor(file, root = '.') { this.file = file; this.root = root; }

  read() {
    if (!fs.existsSync(this.file)) return [];
    return fs.readFileSync(this.file, 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l));
  }

  #append(row) {
    const r = { ...row, at: new Date().toISOString() };
    fs.appendFileSync(this.file, JSON.stringify(r) + '\n');
    return r;
  }

  hash(files) {
    const h = crypto.createHash('sha256');
    for (const f of files) h.update(f + '\n' + fs.readFileSync(path.join(this.root, f), 'utf8').replace(/\r\n/g, '\n') + '\n');
    return h.digest('hex').slice(0, 16);
  }

  /** Every locked test counts, whether or not it was run. */
  get tests() { return this.read().filter(r => r.event === 'lock').length; }
  get confirms() { return this.read().filter(r => r.event === 'find' && r.pass).length; }

  lock({ id, round, title, files }) {
    if (this.read().some(r => r.event === 'lock' && r.id === id)) throw new Error(`${id} is already locked`);
    return this.#append({ event: 'lock', id, round, title, files, hash: this.hash(files) });
  }

  check(id) {
    const l = this.read().find(r => r.event === 'lock' && r.id === id);
    if (!l) throw new Error(`${id} was never locked`);
    if (this.hash(l.files) !== l.hash) throw new Error(`${id}: a rule file changed after the lock`);
    return l;
  }

  record(id, stage, { pass, result }) {
    if (stage !== 'find' && stage !== 'confirm') throw new Error(`unknown stage ${stage}`);
    const l = this.check(id), rows = this.read().filter(r => r.id === id);
    if (rows.some(r => r.event === stage)) throw new Error(`${id} already has a ${stage} result`);
    if (stage === 'confirm' && !rows.some(r => r.event === 'find' && r.pass)) throw new Error(`${id} did not pass the first period`);
    return this.#append({ event: stage, id, hash: l.hash, pass, result });
  }

  note(id, text) { return this.#append({ event: 'note', id, text }); }

  /** Withdraws a locked test that never gave a result, e.g. because of a data fault. It keeps counting. */
  void(id, text) {
    const rows = this.read().filter(r => r.id === id);
    if (!rows.some(r => r.event === 'lock') || rows.some(r => r.event === 'find')) throw new Error(`${id} can't be withdrawn`);
    return this.#append({ event: 'void', id, text });
  }

  /** Locked tests that still owe their first period. */
  get waiting() { const rows = this.read(), done = new Set(rows.filter(r => r.event === 'find' || r.event === 'void').map(r => r.id)); return rows.filter(r => r.event === 'lock' && !done.has(r.id)).map(r => r.id); }
}
