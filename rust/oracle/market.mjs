// ══════════════════════════════════════════════════════════════════
// ORACLE · MARKET DATA       import this before anything from lab/
//
// The lab's JavaScript reads data/… below the folder it runs in. The market data exists only in the main
// checkout, so reads of data/… and results/… go there. Nothing can be written there, or to the test list.
//
// Prices are cut at the sealed date by the lab's own loaders. Macro files are not: lab/macro/fetch.js
// stores everything up to today. Here they are cut before the lab's code sees them, at the stock date.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url)), SEAL = '2025-01-01';
process.chdir(ROOT);

/** VIVIENNE_DATA_DIR, or the nearest folder above this one that holds data/equity/calendar.json. */
function find() {
  if (process.env.VIVIENNE_DATA_DIR) return path.resolve(process.env.VIVIENNE_DATA_DIR);
  for (let dir = ROOT; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'data/equity/calendar.json'))) return path.join(dir, 'data');
    if (dir === path.dirname(dir)) throw new Error('no market data: set VIVIENNE_DATA_DIR');
  }
}
export const DATA = find(), HOME = path.dirname(DATA);
process.env.VIVIENNE_DATA_DIR = DATA;

const real = { ...fs }, there = (p) => (typeof p === 'string' && /^(data|results)(\/|$)/.test(p) ? path.join(HOME, p) : p);

/**
 * T27 finds the last trading day of a month from the first yield of the next one. For December 2024 that
 * one is sealed, so it gets a stand-in: the same yield again, on 2 January. No bet uses its value.
 */
const STAND_IN = { DGS10: '2025-01-02' };

function cut(id, rows) {
  if (typeof rows[0] === 'string') return rows.filter(date => date < SEAL);
  const kept = rows.filter(([date, , published]) => date < SEAL && !(published >= SEAL));
  return STAND_IN[id] ? [...kept, [STAND_IN[id], kept.at(-1)[1]]] : kept;
}

fs.readFileSync = (p, how) => {
  const macro = typeof p === 'string' && /^data\/macro\/(.+)\.json$/.exec(p);
  if (macro) return JSON.stringify(cut(macro[1], JSON.parse(real.readFileSync(there(p), 'utf8'))));
  return real.readFileSync(there(p), how);
};
fs.readdirSync = (p, how) => real.readdirSync(there(p), how);
fs.existsSync = (p) => real.existsSync(there(p));
for (const name of ['writeFileSync', 'appendFileSync', 'mkdirSync', 'rmSync', 'renameSync', 'copyFileSync']) {
  fs[name] = (p, ...rest) => {
    const to = path.resolve(p instanceof URL ? fileURLToPath(p) : there(p)), home = path.resolve(HOME);
    const ours = to.startsWith(path.join(ROOT, 'rust') + path.sep) || (!to.startsWith(home + path.sep) && !to.startsWith(path.resolve(ROOT)));
    if (!ours) throw new Error(`the comparison scripts may not write ${to}`);
    return real[name](p, ...rest);
  };
}
