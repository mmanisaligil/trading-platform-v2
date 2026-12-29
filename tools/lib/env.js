// ══════════════════════════════════════════════════════════════════
// ENV · .env loader   (node-only — not bundled)
//
// No dependency: KEY=VALUE lines, # comments, optional surrounding quotes.
// Never overwrites a variable already set in the environment, so a shell
// export wins over the file. Secrets live in .env (git-ignored); the
// committed template is .env.example. The folder above the repo may hold a
// second .env (the FRED key lives there); the repo's own file wins.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';

export function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    out[key] = val;
  }
  return out;
}

let loaded = false;
export function loadEnv() {
  if (loaded) return;
  loaded = true;
  readEnvFiles([path.resolve('.env'), path.resolve('..', '.env')], process.env);
}

/** Fills `env` from each file in turn. A name that already has a value keeps it. */
export function readEnvFiles(files, env) {
  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    for (const [k, v] of Object.entries(parseEnv(fs.readFileSync(file, 'utf8')))) env[k] ??= v;
  }
}
