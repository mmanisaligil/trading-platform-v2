// ══════════════════════════════════════════════════════════════════
// LAB · ASKING THE SEC            (node-only)
//
// Needs SEC_CONTACT (see .env.example): the SEC refuses automated requests without a contact address. The address
// goes to sec.gov and nowhere else: other hosts and redirects are refused, and it is never printed.
// At most five requests a second, half of what the SEC allows. Run one downloader at a time.
// ══════════════════════════════════════════════════════════════════

import { loadEnv } from '../../tools/lib/env.js';

const GAP = 200, HOSTS = new Set(['www.sec.gov', 'data.sec.gov']);

loadEnv();
if (!/^\S+@\S+\.\S+$/.test(process.env.SEC_CONTACT ?? '')) throw new Error('SEC_CONTACT is not set in .env');

const wait = (ms) => new Promise(r => setTimeout(r, ms));
let next = 0;
/** The body as a Buffer; null when the file doesn't exist. A refusal stops the run instead of trying harder. */
export async function sec(url) {
  if (!HOSTS.has(new URL(url).host)) throw new Error('not an SEC address');
  for (let i = 0; ; i++) {
    const at = Math.max(Date.now(), next);
    next = at + GAP;
    await wait(at - Date.now());
    let res = null;
    try { res = await fetch(url, { headers: { 'User-Agent': `personal research ${process.env.SEC_CONTACT}` }, redirect: 'error' }); if (res.ok) return Buffer.from(await res.arrayBuffer()); } catch { /* a dropped connection is tried again */ }
    if (res?.status === 404) return null;
    if (res?.status === 403 || i === 5) throw new Error(`${url}: HTTP ${res?.status ?? 'failed'}`);
    await wait((res?.status === 429 ? 60_000 : 1000) * 2 ** i);
  }
}
