// ══════════════════════════════════════════════════════════════════
// ORACLE · THE STOCK HUB ON THOUSANDS OF MADE-UP QUESTIONS
//
//   node rust/oracle/stocks-many.mjs [how many of each kind] [first seed]
//
// Asks JavaScript and Rust the same and stops with an error if one number, word or missing value differs. The few
// questions that `cargo test` compares are in ./stocks.mjs; this is the wide net, and it saves nothing.
// ══════════════════════════════════════════════════════════════════

import process from 'node:process';
import { say } from './compare.mjs';
import { KINDS, dice } from './made-up-stocks.mjs';
import { answerInJavaScript, answersInRust, differences, plain } from './stock-answers.mjs';

const count = Number(process.argv[2] ?? 400), first = Number(process.argv[3] ?? 1);
const PART = { watch: 100, recon: 50, contract: 100, plan: 2000, levels: 2000 }, TIMES = { plan: 10, levels: 10 };
let different = 0;
for (const [kind, make] of Object.entries(KINDS)) {
  const seen = new Map(), note = (what) => seen.set(what, (seen.get(what) ?? 0) + 1), all = count * (TIMES[kind] ?? 1);
  let same = 0;
  for (let from = 0; from < all; from += PART[kind]) {
    const seeds = Array.from({ length: Math.min(PART[kind], all - from) }, (_, i) => first + from + i), asks = seeds.map(s => make(dice(s))), js = [];
    for (const ask of asks) js.push(await answerInJavaScript(ask));
    answersInRust(asks).forEach((rust, i) => {
      const off = differences(plain(js[i]), plain(rust)), ok = js[i].ok;
      if (off.length) { different++; if (different <= 12) say(`${kind} seed ${seeds[i]}: ${off.length} differ, first ${off.slice(0, 3).join(' | ')}`); } else same++;
      if (js[i].failed) note('failed');
      if (kind === 'watch') { if (ok && !ok.day) note('no day'); for (const s of ok?.setups ?? []) note(`${s.code} ${s.state} ${[s.sig?.dir, ...s.sig?.vetoes ?? []].filter(Boolean).join('+')}`.trim()); }
      if (kind === 'plan') for (const x of [ok.t?.ok ? 'ticket' : ok.t ? 'refused' : 'missing', ...ok.stops.map(s => s[0]), ...ok.notes.map(n => n.split(' ').slice(0, 3).join(' '))]) note(x);
      if (kind === 'recon') for (const x of [ok.rows ? 'rows' : 'no rows', ok.tapeError ? 'old tape' : 'new tape']) note(x);
      if (kind === 'contract' && js[i].ok === null) note('unknown contract');
    });
  }
  say(`${kind}: ${same} of ${all} the same. ${[...seen].sort().map(([what, n]) => `${what} ${n}`).join(', ')}`);
}
if (different) { say(`${different} answers differ`); process.exitCode = 1; }
