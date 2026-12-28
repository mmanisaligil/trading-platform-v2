// ══════════════════════════════════════════════════════════════════
// ENV · .env loader   (node-only — not bundled)
//
// No dependency: KEY=VALUE lines, # comments, optional surrounding quotes.
// Never overwrites a variable already set in the environment, so a shell
// export wins over the file. Secrets live in .env (git-ignored); the
// committed template is .env.example.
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
export function loadEnv(file = path.resolve(process.cwd(), '.env')) {
  if (loaded) return;
  loaded = true;
  if (!fs.existsSync(file)) return;
  for (const [k, v] of Object.entries(parseEnv(fs.readFileSync(file, 'utf8')))) {
    if (process.env[k] === undefined) process.env[k] = v;
  }
}
