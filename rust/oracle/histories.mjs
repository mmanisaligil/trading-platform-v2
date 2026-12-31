// ══════════════════════════════════════════════════════════════════
// ORACLE · MADE-UP TEST HISTORIES     node rust/oracle/histories.mjs [--check]
//
// The JavaScript test list and runner go through made-up histories on a copy of the real list: a pass, a fail, a
// withdrawal, a changed file, a repeated result, an interrupted run and more. Saved is what each step did: the line
// it added, or that it was refused. Rust takes the same steps (rust/crates/lab-core/tests/histories.rs) and must
// accept and refuse the same ones, and add the same lines apart from the time.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import { World } from '../../lab/core/clock.js';
import { TestList } from '../../lab/core/register.js';
import { runConfirm, runFind } from '../../lab/core/run.js';
import { seeded } from '../../tools/lib/significance.js';
import { NODE, hash, save, sources } from './compare.mjs';

/** The copy begins with this many lines of the real list. They never change, so a new lock asks for no new answers. */
const LINES = 84;
const DAY = 864e5, AHEAD = DAY, MIDDLE = 400, DAYS = 700, LIST = fileURLToPath(new URL('../../lab/tests.jsonl', import.meta.url));

/**
 * Made-up theories. Each day shows a side; the next day's return is noise plus `find` or `confirm` times that side.
 * peek: decides with the side of the next day. rival: must beat always being long. close: its first period lies so near the
 * mark that all resamples can't tell, which is a tie and no pass.
 */
const THEORIES = {
  strong: { seed: 1, find: 0.004, confirm: 0.004 },
  other: { seed: 2, find: 0.004, confirm: 0.004 },
  fades: { seed: 3, find: 0.004, confirm: 0 },
  nothing: { seed: 4, find: 0, confirm: 0 },
  reversed: { seed: 5, find: -0.004, confirm: -0.004, sided: 2 },
  peeks: { seed: 6, find: 0.004, confirm: 0.004, peek: true },
  versus: { seed: 7, find: 0.004, confirm: 0.004, rival: true },
  close: { seed: 8, find: 0.001295, confirm: 0.004 },
};

function theory(id, crash) {
  const { seed, find, confirm, sided, peek, rival } = THEORIES[id];
  const load = () => {
    const g = seeded(seed), rows = [];
    for (let i = 0, before = 0; i < DAYS; i++) {
      const r = (g() + g() - 1) * 0.02 + before * (i < MIDDLE ? find : confirm), side = g() < 0.5 ? -1 : 1;
      rows.push({ known: (i + 1) * DAY, r, side });
      before = side;
    }
    const world = new World({ sealedFrom: (DAYS + 1) * DAY }).add('day', rows), times = rows.slice(0, -1).map(r => r.known);
    const make = (w) => {
      if (crash) throw new Error('the power went off');
      return (view) => [{ key: 'X', side: (peek ? w.at(Math.min(view.now + AHEAD, DAYS * DAY)) : view).last('day').side }];
    };
    const outcome = (t) => ({ ret: rows[t / DAY].r, cost: 0.0002, end: t + DAY });
    return { world, times, make, outcome, datesKnown: 'every day', ...(rival ? { rival: () => () => [{ key: 'X', side: 1 }] } : {}) };
  };
  return {
    id, round: 99, title: `Made up: ${id}`, market: 'stocks', files: ['shared.txt', `${id}.txt`], block: 5, sided,
    periods: { find: [0, MIDDLE * DAY], confirm: [MIDDLE * DAY, (DAYS + 1) * DAY] }, load,
  };
}

const HISTORIES = {
  'a pass': ['find strong', 'confirm strong', 'lock strong', 'lock strong', 'confirm strong', 'find strong', 'confirm strong'],
  'a fail': ['lock nothing', 'find nothing', 'confirm nothing', 'find nothing', 'void nothing'],
  'a pass that fails later': ['lock fades', 'find fades', 'confirm fades', 'confirm fades'],
  'a withdrawal': ['void strong', 'lock strong', 'void strong', 'lock strong', 'lock other', 'find other', 'confirm other', 'void other', 'note other'],
  'a withdrawn test that is run after all': ['lock strong', 'void strong', 'void strong', 'find strong', 'confirm strong'],
  'a changed file': ['lock strong', 'edit strong.txt', 'find strong', 'restore strong.txt', 'endings strong.txt', 'find strong', 'edit shared.txt', 'confirm strong', 'restore shared.txt', 'confirm strong'],
  'a file that is gone': ['lock strong', 'remove strong.txt', 'find strong', 'lock other', 'restore strong.txt', 'find strong'],
  'a repeated result': ['lock strong', 'find strong', 'find strong', 'confirm strong', 'confirm strong', 'find strong', 'void strong'],
  'a run that was interrupted': ['lock strong', 'lock other', 'crash strong', 'find other', 'confirm other', 'find strong', 'confirm other', 'crash strong', 'confirm strong'],
  'interrupted while writing a line': ['lock strong', 'find strong', 'half', 'lock other', 'find strong', 'confirm strong', 'void strong', 'mend', 'lock other', 'find other', 'confirm strong', 'confirm other'],
  'a rule that sees the future': ['lock peeks', 'find peeks', 'confirm peeks', 'void peeks'],
  'a direction chosen by the first period': ['lock reversed', 'find reversed', 'confirm reversed'],
  'a simpler rule to beat': ['lock versus', 'find versus', 'confirm versus'],
  'too close to call': ['lock close', 'find close', 'confirm close'],
};

const start = fs.readFileSync(LIST, 'utf8').split(/(?<=\n)/).slice(0, LINES).join(''), done = {};
for (const [name, steps] of Object.entries(HISTORIES)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'histories-')), file = path.join(dir, 'tests.jsonl');
  const rule = (f) => path.join(dir, f), text = (f) => `the rules of ${f}\nand more of them\n`;
  fs.writeFileSync(file, start);
  for (const f of ['shared.txt', ...Object.keys(THEORIES).map(id => `${id}.txt`)]) fs.writeFileSync(rule(f), text(f));
  const list = new TestList(file, dir), act = {
    lock: (id) => list.lock(theory(id)),
    find: (id) => runFind(theory(id), list),
    confirm: (id) => runConfirm(theory(id), list),
    crash: (id) => runFind(theory(id, true), list),
    void: (id) => list.void(id, 'made up'),
    note: (id) => list.note(id, 'made up'),
    edit: (f) => fs.writeFileSync(rule(f), `${text(f)}changed\n`),
    endings: (f) => fs.writeFileSync(rule(f), text(f).replaceAll('\n', '\r\n')),
    restore: (f) => fs.writeFileSync(rule(f), text(f)),
    remove: (f) => fs.rmSync(rule(f)),
    half: () => fs.appendFileSync(file, '{"event":"find","id":"strong","ha'),
    mend: () => fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/[^\n]*$/, '')),
  };
  done[name] = steps.map(step => {
    const [what, on] = step.split(' '), before = fs.readFileSync(file, 'utf8');
    let refused = false;
    try { act[what](on); } catch { refused = true; }
    const after = fs.readFileSync(file, 'utf8');
    if (!after.startsWith(start) || (refused && after !== before)) throw new Error(`${name}: ${step} changed the list`);
    const added = after.length > before.length && what !== 'half' ? JSON.parse(after.slice(before.length)) : null;
    if (added) delete added.at;
    return { step, refused, added: added && JSON.stringify(added) };
  });
  fs.rmSync(dir, { recursive: true });
}
save(new URL('../crates/lab-core/tests/histories.json', import.meta.url), {
  node: NODE, sources: sources(['lab/core/clock.js', 'lab/core/judge.js', 'lab/core/register.js', 'lab/core/run.js']),
  lines: LINES, list: hash(start.replace(/\r\n/g, '\n')), theories: THEORIES, histories: done,
});
