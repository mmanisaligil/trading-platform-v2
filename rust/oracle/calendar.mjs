// ══════════════════════════════════════════════════════════════════
// ORACLE · T27 WITH THE CALENDAR THAT WAS KNOWN      node rust/oracle/calendar.mjs [--check]
//
// T27 is reproduced as it was locked, fault included. This saves what the researchers' check of that fault
// (docs/research/2026-12-30-lab/t27-calendar.mjs) says, so that the corrected calendar in Rust can be compared.
// ══════════════════════════════════════════════════════════════════

import './market.mjs';
import console from 'node:console';
import { URL } from 'node:url';
import { NODE, save, sources } from './compare.mjs';

const lines = [];
console.log = (...parts) => lines.push(parts.join(' '));
await import('../../docs/research/2026-12-30-lab/t27-calendar.mjs');
save(new URL('../crates/lab-stocks/tests/T27-planned.json', import.meta.url), {
  node: NODE, sources: sources(['docs/research/2026-12-30-lab/t27-calendar.mjs', 'lab/core/judge.js', 'lab/macro/data.js', 'lab/stocks/bonds.js']), lines,
});
