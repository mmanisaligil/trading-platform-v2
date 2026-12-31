// ══════════════════════════════════════════════════════════════════
// CHECK · WHO USES WHICH JAVASCRIPT          node rust/checks/uses.mjs [part of a path]
//
// docs/NODE-LEFT.md was written from this list; run it again before archiving anything. For every JavaScript file in git it prints
// who imports it, who names it in a string (a test that reads it, a comparison file that holds its hash), and which programs reach
// it over any number of imports. Comments don't count. A file name that is put together while running isn't seen.
// ══════════════════════════════════════════════════════════════════

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8', windowsHide: true }).trim().split('\n');
const scripts = tracked.filter(f => /\.m?js$/.test(f) && !f.startsWith('archive/')), known = new Set(scripts), scriptsOf = JSON.parse(read('package.json')).scripts;

/** The text without comments, and its strings. Good enough for this repository: `//` inside a string stays. */
function strings(text) {
  const found = [], pattern = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  const code = text.replace(pattern, (all, a, b, c) => { const s = a ?? b ?? c; if (s === undefined) return ' '; found.push(s); return all; });
  return { found, code };
}
const imports = new Map(), names = new Map(scripts.map(f => [f, new Set()])), importers = new Map(scripts.map(f => [f, new Set()]));
for (const f of [...scripts, ...tracked.filter(f => /\.(html|rs|json|toml)$/.test(f) && !f.startsWith('paper/'))]) {
  const js = known.has(f), { found, code } = js ? strings(read(f)) : { found: [...read(f).matchAll(/["'(]([^"'()\s]+\.m?js)\b/g)].map(m => m[1]), code: '' };
  const near = (s) => path.posix.normalize(path.posix.join(path.posix.dirname(f), s.replace(/[?#].*$/, ''))), used = new Set();
  for (const m of code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"`]([^'"`]+)['"`]/g)) if (m[1].startsWith('.') && known.has(near(m[1]))) used.add(near(m[1]));
  imports.set(f, used);
  for (const u of used) importers.get(u).add(f);
  for (const s of found) for (const piece of s.split(/[\s,]+/)) for (const at of [piece.replace(/^\/|^(\.\.\/)+/, ''), near(piece)]) if (known.has(at) && at !== f && !used.has(at)) names.get(at).add(f);
}
const reach = (from) => { const seen = new Set([from]); for (const f of seen) for (const u of imports.get(f) ?? []) seen.add(u); return seen; };

/** Programs: what npm runs, the page, the lab's command line, every test and comparison script, and files nobody imports. */
const programs = new Map();
for (const [name, line] of Object.entries(scriptsOf)) for (const f of line.match(/[\w/.-]+\.js\b/g) ?? []) if (known.has(f)) programs.set(f, `npm run ${name}`);
for (const f of scripts) if (!programs.has(f) && !importers.get(f).size) programs.set(f, f);
const reached = new Map(scripts.map(f => [f, []]));
for (const [f, name] of programs) for (const u of reach(f)) reached.get(u).push(name);

const short = (list) => [...list].sort().join(', ') || 'nobody';
for (const f of scripts.filter(f => f.includes(process.argv[2] ?? ''))) {
  process.stdout.write(`${f}\n    imported by ${short(importers.get(f))}\n    named by    ${short(names.get(f))}\n    reached by  ${short(reached.get(f))}\n`);
}
